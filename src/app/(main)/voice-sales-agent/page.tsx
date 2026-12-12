
"use client";

import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import dynamic from 'next/dynamic';
import { PageHeader } from '@/components/layout/page-header';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { ScrollArea } from "@/components/ui/scroll-area";
import { LoadingSpinner } from '@/components/common/loading-spinner';
import { ConversationTurn as ConversationTurnComponent } from '@/components/features/voice-agents/conversation-turn';
import { Badge } from "@/components/ui/badge";

import { useToast } from '@/hooks/use-toast';
import { useActivityLogger } from '@/hooks/use-activity-logger';
import { useKnowledgeBase } from '@/hooks/use-knowledge-base';
import { useWhisper } from '@/hooks/useWhisper';
import { useProductContext } from '@/hooks/useProductContext';
import { GOOGLE_PRESET_VOICES, SAMPLE_TEXT } from '@/hooks/use-voice-samples';
import { synthesizeSpeechOnClient, cancelCurrentSynthesis } from '@/lib/tts-client';
import { synthesizeOrSpeak, cancelDeviceSpeech, warmUpDeviceSpeech, isCloudTtsAvailable } from '@/lib/device-speech';
import { assessTranscriptForScoring } from '@/lib/transcript/scoring-eligibility';
import { formatTranscriptSegments } from '@/lib/transcript-utils';
import { buildProductKnowledgeBaseContext } from '@/lib/knowledge-base-context';
import { downloadDataUriFile } from '@/lib/export';
import { buildVoiceSalesOpening, getVoiceSalesLanguage } from '@/lib/voice-sales-opening';
import { useAppVersion } from '@/context/app-version-context';

import {
    Product, SalesPlan, CustomerCohort,
<<<<<<< Updated upstream
    ConversationTurn,
    ScoreCallOutput,
    VoiceSalesAgentFlowInput, VoiceSalesAgentFlowOutput, VoiceSalesAgentActivityDetails, TranscriptionOutput
=======
    ConversationTurn, GeneratePitchOutput,
    VoiceSalesAgentFlowInput, VoiceSalesAgentActivityDetails, TranscriptionOutput
>>>>>>> Stashed changes
} from '@/types';

import { PhoneCall, AlertTriangle, Bot, Mic, Radio, PhoneOff, Redo, Settings, Loader2, SquareTerminal, PlayCircle, FileAudio } from 'lucide-react';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { PostCallReviewProps, type PostCallArtifacts } from '@/components/features/voice-sales-agent/post-call-review';

const getErrorMessage = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

type ExtendedWindow = Window & { webkitAudioContext?: typeof AudioContext };

const shouldIgnorePlaybackError = (error: unknown): boolean => {
  const rawName = typeof error === 'object' && error !== null && 'name' in error ? (error as { name?: unknown }).name : '';
  const name = typeof rawName === 'string' ? rawName : '';
  const rawMsg = typeof error === 'object' && error !== null && 'message' in error ? (error as { message?: unknown }).message : '';
  const message = error instanceof Error ? error.message : typeof rawMsg === 'string' ? rawMsg : '';
  return name === 'AbortError' || message.includes('The play() request was interrupted');
};

// Dynamically import the PostCallReview component to reduce initial page load size
const PostCallReview = dynamic<PostCallReviewProps>(
  () => import('@/components/features/voice-sales-agent/post-call-review').then((mod) => mod.PostCallReview),
  {
    loading: () => (
        <div className="flex items-center justify-center p-8 text-muted-foreground">
            <Loader2 className="mr-2 h-4 w-4 animate-spin"/> Loading call review...
        </div>
    ),
    ssr: false
  }
);

<<<<<<< Updated upstream
=======



>>>>>>> Stashed changes
const mapSpeakerToRole = (speaker: ConversationTurn['speaker']): 'AGENT' | 'USER' =>
  speaker === 'AI' ? 'AGENT' : 'USER';

const SILENCE_TIMEOUT_MS = 750; // Fast turn hand-off after speech ends
const MAX_SILENCE_DURATION_MS = 1200;
const MIN_VOICE_DURATION_MS = 220;
const VOICE_SALES_MODULE = 'AI Voice Sales Agent';

type CallState = "IDLE" | "CONFIGURING" | "LISTENING" | "PROCESSING" | "AI_SPEAKING" | "ENDED";

export default function VoiceSalesAgentPage() {
  const [callState, setCallState] = useState<CallState>("CONFIGURING");
  const callStateRef = useRef(callState);
  useEffect(() => { callStateRef.current = callState; }, [callState]);

  const [currentTranscription, setCurrentTranscription] = useState("");
  const [isClient, setIsClient] = useState(false);

  const [agentName, setAgentName] = useState<string>("");
  const [userName, setUserName] = useState<string>("");

  const { availableProducts, getProductByName } = useProductContext();
  const [selectedProduct, setSelectedProduct] = useState<Product | undefined>("ET");
  const productInfo = getProductByName(selectedProduct || "");
  const [selectedSalesPlan, setSelectedSalesPlan] = useState<SalesPlan | undefined>();
  const [selectedSpecialConfig, setSelectedSpecialConfig] = useState<string | undefined>();
  const [offerDetails, setOfferDetails] = useState<string>("");
  const [selectedCohort, setSelectedCohort] = useState<CustomerCohort | undefined>("Payment Dropoff");

  const [conversation, setConversation] = useState<ConversationTurn[]>([]);
  const [error, setError] = useState<string | null>(null);
  const conversationRef = useRef(conversation);
  useEffect(() => { conversationRef.current = conversation; }, [conversation]);
  const interactionRef = useRef<AbortController | null>(null);
  const [audioPlayerVersion, setAudioPlayerVersion] = useState(0);
  const [finalCallArtifacts, setFinalCallArtifacts] = useState<PostCallArtifacts | null>(null);
  const [recordingScope, setRecordingScope] = useState<'full' | 'customer_mic_only'>('full');
  const recordingScopeRef = useRef<'full' | 'customer_mic_only'>('full');
  const [isLiveRecordingActive, setIsLiveRecordingActive] = useState(false);

  // Store last call config for redial functionality
  const [lastCallConfig, setLastCallConfig] = useState<{
    product: Product | undefined;
    cohort: CustomerCohort | undefined;
    agentName: string;
    userName: string;
    salesPlan: SalesPlan | undefined;
    specialConfig: string | undefined;
    offerDetails: string;
    voiceId: string;
  } | null>(null);

  const [currentRecordingDataUri, setCurrentRecordingDataUri] = useState<string | null>(null);
  const [isRecordingBuffering, setIsRecordingBuffering] = useState(false);
  const recordingAudioRef = useRef<HTMLAudioElement | null>(null);
  const supportsMediaRecorder = typeof window !== 'undefined' && typeof MediaRecorder !== 'undefined';

  const audioPlayerRef = useRef<HTMLAudioElement | null>(null);
  const audioQueueRef = useRef<string[]>([]);
  const [currentlyPlayingId, setCurrentlyPlayingId] = useState<string | null>(null);
  const [currentWordIndex, setCurrentWordIndex] = useState(-1);
  const [isAutoEnding, setIsAutoEnding] = useState(false);
  const isAutoEndingRef = useRef(false);

  const { toast } = useToast();
  const { activities, logActivity, updateActivity } = useActivityLogger();
  const { files: allKbFiles } = useKnowledgeBase();
  const conversationEndRef = useRef<null | HTMLDivElement>(null);
  const currentActivityId = useRef<string | null>(null);
  const liveUserTurnIdRef = useRef<string | null>(null);
  const { appVersion } = useAppVersion();
  const isOpenSourceVersion = appVersion === 'open-source';

  const [selectedVoiceId, setSelectedVoiceId] = useState<string>(GOOGLE_PRESET_VOICES[0].id);
  const isCallInProgress = callState !== 'CONFIGURING' && callState !== 'IDLE' && callState !== 'ENDED';
  const canRecordCalls =
    supportsMediaRecorder &&
    typeof navigator !== 'undefined' &&
    !!navigator.mediaDevices &&
    typeof navigator.mediaDevices.getUserMedia === 'function';
  const [isVoicePreviewPlaying, setIsVoicePreviewPlaying] = useState(false);

  const productKbFiles = useMemo(() => {
      if (!selectedProduct || !allKbFiles) return [];
      return allKbFiles.filter(f => f.product === selectedProduct);
  }, [allKbFiles, selectedProduct]);

  // Clear KB context cache when product or files change
  useEffect(() => {
    kbContextCacheRef.current = null;
  }, [productKbFiles, selectedProduct, selectedCohort]);

  // Cache for knowledge base context to avoid reprocessing on every turn
  const kbContextCacheRef = useRef<{filesHash: string, productName: string, cohort: string, context: string} | null>(null);

  const getCachedKnowledgeContext = useCallback(() => {
    if (!productInfo) {
      return 'No product information available.';
    }

    const currentFilesHash = productKbFiles
      .map(f => `${f.id}-${f.name}-${f.product}-${f.category}`)
      .join('|');
    const cache = kbContextCacheRef.current;

    if (
      cache &&
      cache.filesHash === currentFilesHash &&
      cache.productName === productInfo.name &&
      cache.cohort === (selectedCohort || '')
    ) {
      return cache.context;
    }

    const newContext = buildProductKnowledgeBaseContext(productKbFiles, productInfo, {
      customerCohort: selectedCohort,
      maxLength: 10000,
    });

    kbContextCacheRef.current = {
      filesHash: currentFilesHash,
      productName: productInfo.name,
      cohort: selectedCohort || '',
      context: newContext,
    };

    return newContext;
  }, [productKbFiles, productInfo, selectedCohort]);

  const requestOpenSourceAgentResponse = useCallback(async (
    conversationSeed: ConversationTurn[],
    userInputText: string,
    isInitialTurn: boolean
  ) => {
    const kbContext = getCachedKnowledgeContext();
    const historyLines = conversationSeed.map(turn => `${turn.speaker}: ${turn.text}`).join('\n');
    const prompt = `You are an AI voice sales agent named ${agentName || 'Alex'} representing ${productInfo?.displayName || 'our product'} for customer ${userName || 'there'}.\n\nSales context:\n- Customer cohort: ${selectedCohort}\n- Offer: ${offerDetails || 'Standard plan'}\n- Sales plan: ${selectedSalesPlan || 'Default'}\n\nKnowledge Base:\n${kbContext}\n\nConversation so far:\n${historyLines || '(Call has not started yet)'}\n\nLatest user input: ${userInputText || '(The agent is opening the call)'}\n\nTask: ${isInitialTurn ? 'Open the call with a warm introduction, mention the core value, and ask a friendly question.' : 'Respond helpfully, move the sale forward, and ask for a micro-commitment.'}\n\nRules:\n- Keep the response under 80 words.\n- Use natural spoken language (no stage directions).\n- End with either a question or a suggested next action.`;

    const response = await fetch('/api/oss/llm', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt, temperature: 0.6 }),
    });

    if (!response.ok) {
      throw new Error(await response.text());
    }

    const data = (await response.json()) as { text?: string };
    const text = (data?.text || '').trim();
    if (!text) {
      throw new Error('Open source LLM returned an empty response');
    }
    return text;
  }, [agentName, getCachedKnowledgeContext, offerDetails, productInfo?.displayName, selectedCohort, selectedSalesPlan, userName]);

  const audioContextRef = useRef<AudioContext | null>(null);
  const recordingDestinationRef = useRef<MediaStreamAudioDestinationNode | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const lastChunkCleanupRef = useRef<number>(Date.now());
  const micStreamRef = useRef<MediaStream | null>(null);
  const micSourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const agentSourceRef = useRef<MediaElementAudioSourceNode | null>(null);

  const setupRecordingGraph = useCallback(async (signal: AbortSignal) => {
    signal.throwIfAborted();
    if (!supportsMediaRecorder || !audioPlayerRef.current) {
      throw new Error('Recording is unavailable in this browser');
    }
    if (!audioContextRef.current) {
      const extendedWindow = window as ExtendedWindow;
      const AudioContextCtor = window.AudioContext ?? extendedWindow.webkitAudioContext;
      if (!AudioContextCtor) {
        throw new Error('Web Audio is unavailable in this browser');
      }
      audioContextRef.current = new AudioContextCtor();
    }
    if (audioContextRef.current.state === 'suspended') {
      try {
        await audioContextRef.current.resume();
      } catch (err) {
        console.warn('VoiceAgent: failed to resume audio context', err);
      }
    }
    signal.throwIfAborted();
    if (!recordingDestinationRef.current) {
      recordingDestinationRef.current = audioContextRef.current.createMediaStreamDestination();
    }
    if (!micStreamRef.current) {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (signal.aborted) {
        stream.getTracks().forEach(track => track.stop());
        signal.throwIfAborted();
      }
      micStreamRef.current = stream;
    }
    if (micStreamRef.current && !micSourceRef.current && recordingDestinationRef.current) {
      micSourceRef.current = audioContextRef.current.createMediaStreamSource(micStreamRef.current);
      micSourceRef.current.connect(recordingDestinationRef.current);
    }
    // Only create MediaElementSource if it doesn't exist yet to prevent "already connected" error
    if (!agentSourceRef.current && recordingDestinationRef.current && audioPlayerRef.current) {
      agentSourceRef.current = audioContextRef.current.createMediaElementSource(audioPlayerRef.current);
      agentSourceRef.current.connect(audioContextRef.current.destination);
      agentSourceRef.current.connect(recordingDestinationRef.current);
    }
    if (recordingDestinationRef.current && !mediaRecorderRef.current) {
      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : 'audio/webm';
      mediaRecorderRef.current = new MediaRecorder(recordingDestinationRef.current.stream, { mimeType });
      mediaRecorderRef.current.ondataavailable = (event) => {
        if (event.data.size > 0) {
          recordedChunksRef.current.push(event.data);
          
          // Periodic cleanup to prevent memory bloat during long calls
          const now = Date.now();
          if (now - lastChunkCleanupRef.current > 30000) { // Clean up every 30 seconds
            // Keep only the last 10 minutes worth of chunks (assuming 1 second chunks)
            const maxChunks = 600; // 10 minutes * 60 seconds
            if (recordedChunksRef.current.length > maxChunks) {
              const excessChunks = recordedChunksRef.current.length - maxChunks;
              recordedChunksRef.current.splice(0, excessChunks);
              console.log(`VoiceAgent: Cleaned up ${excessChunks} old audio chunks to prevent memory bloat`);
            }
            lastChunkCleanupRef.current = now;
          }
          
          // Note: Avoid expensive base64 Data URI serialization every second during a live call.
          // The complete recording is encoded once when the call ends.
        }
      };
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'inactive') {
      recordedChunksRef.current = [];
      mediaRecorderRef.current.start(1000);
      setIsLiveRecordingActive(true);
    }
  }, [supportsMediaRecorder]);

  const stopRecordingGraph = useCallback(async () => {
    if (!supportsMediaRecorder) {
      return null;
    }
    let blob: Blob | null = null;
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      blob = await new Promise<Blob>((resolve) => {
        const recorder = mediaRecorderRef.current!;
        const handleStop = () => {
          recorder.removeEventListener('stop', handleStop);
          resolve(
            new Blob(recordedChunksRef.current, {
              type: recorder.mimeType || 'audio/webm',
            })
          );
        };
        recorder.addEventListener('stop', handleStop);
        recorder.stop();
      });
    } else if (recordedChunksRef.current.length > 0) {
      blob = new Blob(recordedChunksRef.current, {
        type: mediaRecorderRef.current?.mimeType || 'audio/webm',
      });
    }

    micStreamRef.current?.getTracks().forEach((track) => track.stop());
    micStreamRef.current = null;
    micSourceRef.current?.disconnect();
    micSourceRef.current = null;
    if (agentSourceRef.current) {
      agentSourceRef.current.disconnect();
      agentSourceRef.current = null;
      // Web Audio binds a media element to one source for the element's lifetime.
      setAudioPlayerVersion(version => version + 1);
    }
    recordingDestinationRef.current = null;
    mediaRecorderRef.current = null;
    recordedChunksRef.current = [];
    setIsLiveRecordingActive(false);
    if (audioContextRef.current) {
      try {
        await audioContextRef.current.close();
      } catch (err) {
        console.warn('VoiceAgent: failed to close audio context', err);
      }
      audioContextRef.current = null;
    }
    return blob;
  }, [supportsMediaRecorder]);

  const blobToDataUri = useCallback((blob: Blob): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        if (typeof reader.result === 'string') {
          resolve(reader.result);
        } else {
          reject(new Error('Failed to read audio recording.'));
        }
      };
      reader.onerror = () => reject(reader.error ?? new Error('Failed to read audio recording.'));
      reader.readAsDataURL(blob);
    });
  }, []);



  useEffect(() => {
    setIsClient(true);
    void isCloudTtsAvailable();
  }, []);

  const cancelAudio = useCallback(() => {
    cancelCurrentSynthesis();
    cancelDeviceSpeech();
    audioQueueRef.current = []; // Clear the queue
    if (audioPlayerRef.current) {
        audioPlayerRef.current.pause();
        audioPlayerRef.current.removeAttribute('src');
        audioPlayerRef.current.currentTime = 0;
    }
    setCurrentlyPlayingId(null);
    setCurrentWordIndex(-1);
    if (callStateRef.current === 'AI_SPEAKING') {
        setCallState('LISTENING');
    }
  }, []);

  useEffect(() => () => {
    const interaction = interactionRef.current;
    if (!interaction || interaction.signal.aborted) return;
    interaction.abort();
    interactionRef.current = null;
    cancelAudio();
    void stopRecordingGraph().catch(() => {});
  }, [cancelAudio, stopRecordingGraph]);

  const onTranscribe = useCallback((text: string) => {
    const trimmed = text.trim();
    if (callStateRef.current === 'AI_SPEAKING' && trimmed.length > 0) {
      cancelAudio();
    }
    setCurrentTranscription(text);

    setConversation(prev => {
      const withoutLiveTurns = prev.filter(turn => !turn.isLive);
      if (!trimmed) {
        liveUserTurnIdRef.current = null;
        return withoutLiveTurns;
      }
      const liveTurnId = liveUserTurnIdRef.current ?? `user-live-${Date.now()}`;
      liveUserTurnIdRef.current = liveTurnId;
      const liveTurn: ConversationTurn = {
        id: liveTurnId,
        speaker: 'User',
        text: trimmed,
        timestamp: new Date().toISOString(),
        isLive: true,
      };
      return [...withoutLiveTurns, liveTurn];
    });
  }, [cancelAudio]);

  const handleEndInteractionRef = useRef<((status?: 'Completed' | 'Completed (Page Unloaded)') => Promise<void>) | null>(null);
  const processAgentTurnRef = useRef<((conversation: ConversationTurn[], userInputText: string) => Promise<void>) | null>(null);

  const playAudioSafely = useCallback((audioEl: HTMLAudioElement, onError: (err: unknown) => void) => {
    void audioEl.play().catch((err: unknown) => {
      if (shouldIgnorePlaybackError(err)) {
        return;
      }
      onError(err);
    });
  }, []);

  const handleTurnAudioPlayback = useCallback((audioUri: string, turnId: string) => {
    if (!audioPlayerRef.current) return;
    audioQueueRef.current = [];
    audioPlayerRef.current.pause();
    audioPlayerRef.current.src = audioUri;
    audioPlayerRef.current.currentTime = 0;
    setCurrentWordIndex(-1);
    setCurrentlyPlayingId(turnId);
    setCallState('AI_SPEAKING');
    playAudioSafely(audioPlayerRef.current, (e) => {
      console.error('VoiceAgent: playback failed', e);
      setCallState('LISTENING');
    });
  }, [playAudioSafely]);

  const onTranscriptionComplete = useCallback((text: string) => {
      if (callStateRef.current !== 'LISTENING' && callStateRef.current !== 'AI_SPEAKING') {
        return;
      }

      const userInputText = text.trim();
      setCurrentTranscription("");

      const liveTurnId = liveUserTurnIdRef.current;
      liveUserTurnIdRef.current = null;
      const conversationSnapshot = conversationRef.current.filter(turn => turn.id !== liveTurnId);
      if (userInputText) {
        conversationSnapshot.push({
          id: `user-${Date.now()}`,
          speaker: 'User',
          text: userInputText,
          timestamp: new Date().toISOString(),
<<<<<<< Updated upstream
        });
=======
        };
        const merged = [...withoutLiveTurns, finalizedTurn];
        conversationSnapshot = merged;
        return merged;
      });

      if (processAgentTurnRef.current) {
        void processAgentTurnRef.current(conversationSnapshot, userInputText);
>>>>>>> Stashed changes
      }
      conversationRef.current = conversationSnapshot;
      setConversation(conversationSnapshot);
      void processAgentTurnRef.current?.(conversationSnapshot, userInputText);
    }, []);

  const { isRecording, startRecording, stopRecording } = useWhisper({
    onTranscriptionComplete: onTranscriptionComplete,
    onTranscribe: onTranscribe,
    silenceTimeout: SILENCE_TIMEOUT_MS,
    inactivityTimeout: 8000,
    enableVAD: true,
    vadConfig: {
      energyThreshold: 25,
      confidenceThreshold: 0.35,
      smoothingFrames: 3,
      minVoiceDuration: MIN_VOICE_DURATION_MS,
      maxSilenceDuration: MAX_SILENCE_DURATION_MS,
      useFrequencyAnalysis: true,
    },
  });

  const synthesizeAndPlay = useCallback(async (text: string, turnId: string) => {
    const signal = interactionRef.current?.signal;
    if (!signal || signal.aborted) return;
    const trimmed = text?.trim();
    if (!trimmed) {
      if (callStateRef.current === 'AI_SPEAKING' || callStateRef.current === 'PROCESSING') {
        setCallState('LISTENING');
      }
      return;
    }

    callStateRef.current = 'AI_SPEAKING';
    setCallState('AI_SPEAKING');

    try {
      if (supportsMediaRecorder && (!mediaRecorderRef.current || mediaRecorderRef.current.state === 'inactive')) {
        await setupRecordingGraph(signal);
      }

      const textToSynthesize = trimmed.replace(/\bET\b/g, 'E T');
      const ttsStartTime = performance.now();
      const synthesisResult = await synthesizeOrSpeak({ text: textToSynthesize, voice: selectedVoiceId }, synthesizeSpeechOnClient);
      if (signal.aborted) return;
      if (synthesisResult.mode === 'device') {
        recordingScopeRef.current = 'customer_mic_only';
        setRecordingScope('customer_mic_only');
        if (isAutoEndingRef.current && handleEndInteractionRef.current) {
          isAutoEndingRef.current = false;
          setIsAutoEnding(false);
          await handleEndInteractionRef.current();
          return;
        }
        if (callStateRef.current === 'AI_SPEAKING') {
          setCallState('LISTENING');
        }
        return;
      }

      const ttsEndTime = performance.now();
      console.log(`VoiceAgent: TTS synthesis completed in ${(ttsEndTime - ttsStartTime).toFixed(2)}ms for ${textToSynthesize.length} characters`);

      const audioUri = synthesisResult.audioDataUri;

      setConversation(prev =>
        prev.map(turn =>
          turn.id === turnId ? { ...turn, audioDataUri: audioUri } : turn
        )
      );

      if (audioPlayerRef.current) {
        audioQueueRef.current = [];
        setCurrentlyPlayingId(turnId);
        setCurrentWordIndex(-1);
        try {
          if (audioContextRef.current && audioContextRef.current.state === 'suspended') {
            await audioContextRef.current.resume();
          }
        } catch (err) {
          console.warn('VoiceAgent: failed to resume audio context before playback', err);
        }
        if (signal.aborted || !audioPlayerRef.current) return;
        audioPlayerRef.current.pause();
        audioPlayerRef.current.src = audioUri;
        audioPlayerRef.current.currentTime = 0;
        playAudioSafely(audioPlayerRef.current, (error) => {
          if (signal.aborted) return;
          console.error("Audio playback error:", error);
          setError('Audio playback failed. Check your output device. You can read the reply or replay it in the conversation log.');
          if (callStateRef.current === 'AI_SPEAKING') setCallState("LISTENING");
        });
      } else {
        if (callStateRef.current === 'AI_SPEAKING') setCallState('LISTENING');
      }
    } catch (error: unknown) {
      if (signal.aborted || shouldIgnorePlaybackError(error)) return;
      console.error('Voice sales speech synthesis failed', error);
      setError('The agent’s reply is in the conversation log. Audio is unavailable right now.');
      if (callStateRef.current === 'AI_SPEAKING' || callStateRef.current === 'PROCESSING') {
        setCallState('LISTENING');
      }
    }
  }, [selectedVoiceId, supportsMediaRecorder, setupRecordingGraph, playAudioSafely]);

  const inactivityCounter = useRef(0);

  const processAgentTurn = useCallback(async (
    currentConversation: ConversationTurn[],
    userInputText: string,
  ) => {
    const signal = interactionRef.current?.signal;
    if (!selectedProduct || !selectedCohort || !productInfo || !signal || signal.aborted) return;
    callStateRef.current = 'PROCESSING';
    setCallState('PROCESSING');
    setError(null);
<<<<<<< Updated upstream
=======
    
    const nextPitchSection = null as {text:string;isFinal:boolean}|null;

    if (nextPitchSection) {
      inactivityCounter.current = 0;
      const aiTurn: ConversationTurn = {
        id: `ai-${Date.now()}`,
        speaker: 'AI',
        text: nextPitchSection.text,
        timestamp: new Date().toISOString(),
      };
      setConversation(prev => [...prev, aiTurn]);
      if (nextPitchSection.isFinal) {
        setIsAutoEnding(true);
        setTimeout(() => {
          if (callStateRef.current !== 'ENDED' && handleEndInteractionRef.current) {
            void handleEndInteractionRef.current();
          }
        }, 500);
      }
      await synthesizeAndPlay(nextPitchSection.text, aiTurn.id);
      return;
    }

    setCallState("PROCESSING");
>>>>>>> Stashed changes

    if (isOpenSourceVersion) {
      try {
        const replyText = await requestOpenSourceAgentResponse(currentConversation, userInputText, false);
        if (signal.aborted) return;
        const aiTurn: ConversationTurn = {
          id: `ai-${Date.now()}`,
          speaker: 'AI',
          text: replyText,
          timestamp: new Date().toISOString(),
        };
        setConversation(prev => [...prev, aiTurn]);
        await synthesizeAndPlay(replyText, aiTurn.id);
      } catch (error) {
        console.error('Open source voice agent failed:', error);
        if (signal.aborted) return;
        setError('The voice agent could not respond. Please repeat your question.');
        setCallState('LISTENING');
      }
      return;
    }

    const kbContext = getCachedKnowledgeContext();

    try {
      const flowInput: VoiceSalesAgentFlowInput = {
        action: "PROCESS_USER_RESPONSE",
        product: selectedProduct, productDisplayName: productInfo.displayName, brandName: productInfo.brandName,
        salesPlan: selectedSalesPlan, specialPlanConfigurations: selectedSpecialConfig, offer: offerDetails,
        customerCohort: selectedCohort, agentName, userName,
        knowledgeBaseContext: kbContext,
        conversationHistory: currentConversation, currentPitchState: null,
        language: getVoiceSalesLanguage(selectedVoiceId),
        currentUserInputText: userInputText,
        inactivityCounter: inactivityCounter.current,
        brandUrl: productInfo.brandUrl,
      };

      const response = await fetch('/api/voice-sales-agent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(flowInput),
        signal: AbortSignal.any([signal, AbortSignal.timeout(20000)]),
      });
      if (!response.ok) {
        throw new Error(`Voice sales agent API failed: ${response.statusText}`);
      }
<<<<<<< Updated upstream
      const flowResult = await response.json() as VoiceSalesAgentFlowOutput;
      if (signal.aborted) return;
=======
      const flowResult = (await response.json()) as {
        generatedPitch?: GeneratePitchOutput;
        errorMessage?: string;
        currentAiResponseText?: string;
        nextExpectedAction?: string;
      };
      if (flowResult.generatedPitch) setCurrentPitch(flowResult.generatedPitch);
>>>>>>> Stashed changes

      if (flowResult.errorMessage) {
          throw new Error(flowResult.errorMessage);
      }

      if (!userInputText) {
        inactivityCounter.current += 1;
      } else {
        inactivityCounter.current = 0;
      }

      const aiResponseText = flowResult.currentAiResponseText;
      if (aiResponseText) {
          const aiTurn: ConversationTurn = { id: `ai-${Date.now()}`, speaker: 'AI' as const, text: aiResponseText, timestamp: new Date().toISOString() };
          const nextConversation = [...conversationRef.current, aiTurn];
          conversationRef.current = nextConversation;
          setConversation(nextConversation);
          if (flowResult.nextExpectedAction === 'INTERACTION_ENDED') {
            setIsAutoEnding(true);
            isAutoEndingRef.current = true;
            // End only after actual playback finishes.
          }
          await synthesizeAndPlay(aiResponseText, aiTurn.id);
      } else {
          setCallState('LISTENING');
      }

    } catch {
      if (signal.aborted) return;
      const message = 'The voice agent could not respond. Please repeat your question.';
      const spokenRecovery = getVoiceSalesLanguage(selectedVoiceId) === 'hi'
        ? 'मैं अभी जवाब नहीं दे पाया। क्या आप अपना सवाल दोहरा सकते हैं?'
        : 'I couldn’t answer just now. Could you repeat your question?';
      setError(message);
      const turn: ConversationTurn = {
        id: `ai-${Date.now()}`,
        speaker: 'AI',
        text: spokenRecovery,
        timestamp: new Date().toISOString(),
      };
      setConversation(prev => [...prev, turn]);
      await synthesizeAndPlay(spokenRecovery, turn.id);
    }
  }, [selectedProduct, productInfo, agentName, userName, selectedSalesPlan, selectedSpecialConfig, offerDetails, selectedCohort, selectedVoiceId, synthesizeAndPlay, isOpenSourceVersion, requestOpenSourceAgentResponse, getCachedKnowledgeContext]);

  processAgentTurnRef.current = processAgentTurn;

  const handleScorePostCall = useCallback(async ({ transcript, audioDataUri, transcriptAccuracy, turns }: { transcript: string; audioDataUri?: string; transcriptAccuracy?: string; turns?: ConversationTurn[]; }) => {
    const assessment = assessTranscriptForScoring(transcript, turns);
    if (!selectedProduct || !assessment.scoreable) {
      console.warn('VoiceAgent: Skipping scoring -', assessment.reason);
      setFinalCallArtifacts(prev => prev
        ? { ...prev, scoringStatus: 'incomplete', scoringMessage: assessment.reason }
        : { transcript: assessment.normalizedTranscript || transcript, transcriptAccuracy, audioUri: audioDataUri, recordingScope: recordingScopeRef.current, scoringStatus: 'incomplete', scoringMessage: assessment.reason }
      );
      toast({ title: "Interaction incomplete", description: assessment.reason });
      return;
    }

    try {
        const productData = getProductByName(selectedProduct);
        if(!productData) throw new Error("Product details not found for scoring.");

        const productContext = (() => {
          // Check if we have a valid cached context
          const cache = kbContextCacheRef.current;
          const currentFilesHash = productKbFiles.map(f => `${f.id}-${f.name}-${f.product}-${f.category}`).join('|');
          if (cache && 
              cache.filesHash === currentFilesHash && 
              cache.productName === productData.name && 
              cache.cohort === (selectedCohort || '')) {
            return cache.context;
          }
          
          // Generate new context and cache it
          const newContext = buildProductKnowledgeBaseContext(productKbFiles, productData, {
            customerCohort: selectedCohort,
            maxLength: 10000,
          });
          kbContextCacheRef.current = {
            filesHash: currentFilesHash,
            productName: productData.name,
            cohort: selectedCohort || '',
            context: newContext
          };
          return newContext;
        })();

        const response = await fetch('/api/call-scoring', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            product: selectedProduct,
            agentName,
            audioDataUri: recordingScopeRef.current === 'full' ? audioDataUri : undefined,
            transcriptOverride: assessment.normalizedTranscript,
            productContext,
            brandUrl: productData.brandUrl,
          }),
        });
        if (!response.ok) {
          const errBody = await response.json().catch(() => null) as { error?: string; code?: string } | null;
          if (response.status === 422 || errBody?.code === 'INCOMPLETE_INTERACTION') {
            const msg = errBody?.error || assessment.reason;
            setFinalCallArtifacts(prev => prev ? { ...prev, scoringStatus: 'incomplete', scoringMessage: msg } : null);
            toast({ title: 'Interaction incomplete', description: msg });
            return;
          }
          throw new Error(errBody?.error || `API request failed: ${response.statusText}`);
        }
        const scoreOutput = (await response.json()) as import('@/types').ScoreCallOutput;

        setFinalCallArtifacts(prev => prev
          ? { ...prev, transcript: assessment.normalizedTranscript, transcriptAccuracy, audioUri: audioDataUri, recordingScope: recordingScopeRef.current, score: scoreOutput, scoringStatus: 'complete' }
          : { transcript: assessment.normalizedTranscript, transcriptAccuracy, audioUri: audioDataUri, recordingScope: recordingScopeRef.current, score: scoreOutput, scoringStatus: 'complete' }
        );

        if (currentActivityId.current) {
          const existingActivity = activities.find(a => a.id === currentActivityId.current);
          if (existingActivity) {
            updateActivity(currentActivityId.current, { ...(typeof existingActivity.details === 'object' && existingActivity.details !== null ? existingActivity.details : {}), finalScore: scoreOutput });
          }
        }
        toast({ title: "Scoring Complete!", description: "The call has been scored successfully."});
    } catch (error: unknown) {
        const msg = getErrorMessage(error);
        setFinalCallArtifacts(prev => prev ? { ...prev, scoringStatus: 'error', scoringMessage: msg } : null);
        toast({ variant: 'destructive', title: "Scoring Failed", description: msg });
    }
  }, [selectedProduct, selectedCohort, getProductByName, productKbFiles, agentName, updateActivity, toast, activities]);

  const handleEndInteraction = useCallback(async (status: 'Completed' | 'Completed (Page Unloaded)' = 'Completed') => {
    const interaction = interactionRef.current;
    if (!interaction || interaction.signal.aborted) return;
    interaction.abort();

    stopRecording();
    cancelAudio();
    setCallState("PROCESSING");

    if (!currentActivityId.current) {
      await stopRecordingGraph().catch(() => {});
      interactionRef.current = null;
      setError(null);
      setCallState('CONFIGURING');
      return;
    }

    const finalConversation = conversationRef.current.filter(turn => !turn.isLive);
    let audioDataUri: string | undefined;
    let transcriptAccuracy: string | undefined;

    try {
      const recordingBlob = await stopRecordingGraph();
      if (recordingBlob && recordingBlob.size > 0) {
        audioDataUri = await blobToDataUri(recordingBlob);
      }
    } catch (err) {
      console.warn('VoiceAgent: failed to capture live recording', err);
    }

    if (audioDataUri) {
      setCurrentRecordingDataUri(audioDataUri);
    } else {
      toast({
        variant: 'destructive',
        title: "Recording Unavailable",
        description: "Live call recording could not be captured. Please ensure microphone access is granted and that you're using a supported browser.",
      });
    }

    const fallbackTranscript = finalConversation
      .map(turn => `${mapSpeakerToRole(turn.speaker)} (Profile: ${mapSpeakerToRole(turn.speaker)}): ${turn.text}`)
      .join('\n');

    let transcriptText = fallbackTranscript;

    if (audioDataUri && recordingScopeRef.current === 'full') {
      try {
        const response = await fetch('/api/transcription', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ audioDataUri }),
        });
        if (response.ok) {
          const transcription = (await response.json()) as TranscriptionOutput;
          // Use standard formatting utility
          const diarizedTranscript = formatTranscriptSegments(transcription);
          if (diarizedTranscript) {
            transcriptText = diarizedTranscript;
          }
          transcriptAccuracy = "Completed";
        }
      } catch (err) {
        console.warn('VoiceAgent: transcription failed, using fallback transcript', err);
      }
    }

    setFinalCallArtifacts({
      transcript: transcriptText,
      transcriptAccuracy,
      audioUri: audioDataUri,
      recordingScope: recordingScopeRef.current,
      scoringStatus: status === 'Completed' ? 'pending' : undefined,
    });

    if (currentActivityId.current) {
        const existingActivity = activities.find(a => a.id === currentActivityId.current);
        if(existingActivity) {
          updateActivity(currentActivityId.current, {
            ...(typeof existingActivity.details === 'object' && existingActivity.details !== null ? existingActivity.details : {}),
            status,
            fullTranscriptText: transcriptText,
            fullConversation: finalConversation,
            fullCallAudioDataUri: audioDataUri,
            recordingScope: recordingScopeRef.current,
            selectedKbIds: productKbFiles.map(f => f.id)
          });
        }
    }

    interactionRef.current = null;
    setCallState("ENDED");

    if (status === 'Completed') {
      // Small delay to ensure all state is settled before scoring
      setTimeout(() => {
        void handleScorePostCall({ transcript: transcriptText, audioDataUri, transcriptAccuracy, turns: finalConversation });
      }, 100);
    }
  }, [stopRecording, cancelAudio, stopRecordingGraph, blobToDataUri, toast, activities, updateActivity, productKbFiles, handleScorePostCall]);

  useEffect(() => {
    handleEndInteractionRef.current = handleEndInteraction;
  }, [handleEndInteraction]);


  handleEndInteractionRef.current = handleEndInteraction;

  const handleStartConversation = useCallback(async () => {
    if (interactionRef.current) return;
    if (!userName.trim() || !agentName.trim() || !selectedProduct || !selectedCohort || !productInfo) {
      toast({ variant: "destructive", title: "Missing Info", description: "Agent Name, Customer Name, Product, and Cohort are required." });
      return;
    }
    if (!canRecordCalls) {
      toast({
        variant: "destructive",
        title: "Recording Required",
        description: "Live call recordings need a browser that supports MediaRecorder (Chrome or Edge) with microphone permissions enabled.",
      });
      return;
    }

    const interaction = new AbortController();
    interactionRef.current = interaction;
    setError(null);

    setLastCallConfig({
      product: selectedProduct,
      cohort: selectedCohort,
      agentName,
      userName,
      salesPlan: selectedSalesPlan,
      specialConfig: selectedSpecialConfig,
      offerDetails,
      voiceId: selectedVoiceId,
    });

    inactivityCounter.current = 0;
    recordingScopeRef.current = 'full';
    setRecordingScope('full');
    isAutoEndingRef.current = false;
    setIsAutoEnding(false);
    setCurrentRecordingDataUri(null);
    currentActivityId.current = null;
    conversationRef.current = [];
    setConversation([]); setFinalCallArtifacts(null);
    setCallState("PROCESSING");
    warmUpDeviceSpeech();

    const activityDetails: Partial<VoiceSalesAgentActivityDetails> = {
      input: { product: selectedProduct, customerCohort: selectedCohort, agentName, userName, voiceName: selectedVoiceId, selectedKbIds: productKbFiles.map(f=>f.id) },
      status: 'In Progress',
      origin: isOpenSourceVersion ? 'voice-agent' : undefined,
    };
    try {
<<<<<<< Updated upstream
      await setupRecordingGraph(interaction.signal);
      if (interaction.signal.aborted) return;
      currentActivityId.current = logActivity({
        module: VOICE_SALES_MODULE,
        product: selectedProduct,
        details: activityDetails,
      });
      const openingText = buildVoiceSalesOpening({
        agentName, userName, brandName: productInfo.brandName,
        productDisplayName: productInfo.displayName,
        language: getVoiceSalesLanguage(selectedVoiceId),
      });
      const opening: ConversationTurn = {
        id: `ai-${Date.now()}`,
        speaker: 'AI',
        text: openingText,
        timestamp: new Date().toISOString(),
      };
      conversationRef.current = [opening];
      setConversation([opening]);
      await synthesizeAndPlay(openingText, opening.id);
    } catch (error) {
      if (interaction.signal.aborted) return;
      interaction.abort();
      const permissionDenied = error instanceof Error && (error.name === 'NotAllowedError' || error.name === 'SecurityError');
      setError(permissionDenied
        ? 'Microphone access was blocked. Allow it in your browser’s site settings, then try again.'
        : 'The call could not start. Check that your microphone is connected and try again.');
      await stopRecordingGraph().catch(() => {});
      if (interactionRef.current === interaction) {
        interactionRef.current = null;
        setCallState('CONFIGURING');
      }
=======
        const recordingSetupPromise = supportsMediaRecorder
          ? setupRecordingGraph().catch((err) => {
              console.warn('VoiceAgent: recording graph setup failed, continuing call without audio capture', err);
            })
          : Promise.resolve();

        if (isOpenSourceVersion) {
          const [, introText] = await Promise.all([
            recordingSetupPromise,
            requestOpenSourceAgentResponse([], '', true),
          ]);
          const aiTurn: ConversationTurn = { id: `ai-${Date.now()}`, speaker: 'AI', text: introText, timestamp: new Date().toISOString() };
          setConversation([aiTurn]);
          await synthesizeAndPlay(introText, aiTurn.id);
          return;
        }

        const kbContext = getCachedKnowledgeContext();

        const flowInput: VoiceSalesAgentFlowInput = {
            action: 'START_CONVERSATION',
            product: selectedProduct, productDisplayName: productInfo.displayName, brandName: productInfo.brandName,
            salesPlan: selectedSalesPlan, specialPlanConfigurations: selectedSpecialConfig, offer: offerDetails,
            customerCohort: selectedCohort, agentName, userName,
            knowledgeBaseContext: kbContext,
            conversationHistory: [], currentPitchState: null,
            brandUrl: productInfo.brandUrl,
        };
        const [, response] = await Promise.all([
          recordingSetupPromise,
          fetch('/api/voice-sales-agent', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(flowInput),
          }),
        ]);
        if (!response.ok) {
          throw new Error(`Voice sales agent API failed: ${response.statusText}`);
        }
        const pitchResult = (await response.json()) as {
          errorMessage?: string;
          generatedPitch?: GeneratePitchOutput;
          currentAiResponseText?: string;
        };

        if (pitchResult.errorMessage || !pitchResult.generatedPitch || !pitchResult.currentAiResponseText) {
          throw new Error(pitchResult.errorMessage || "Failed to generate initial pitch.");
        }

        setCurrentPitch(pitchResult.generatedPitch);
        const openingText = pitchResult.currentAiResponseText;
        const aiTurn: ConversationTurn = { id: `ai-${Date.now()}`, speaker: 'AI' as const, text: openingText, timestamp: new Date().toISOString()};
        setConversation([aiTurn]);

        await synthesizeAndPlay(openingText, aiTurn.id);

    } catch (error: unknown) {
        const errorMessage = getErrorMessage(error) || "Failed to start conversation.";
        setError(errorMessage);
        setCallState("ERROR");
        const errorTurn: ConversationTurn = { id: `error-${Date.now()}`, speaker: 'AI', text: errorMessage, timestamp: new Date().toISOString() };
        setConversation(prev => [...prev, errorTurn]);
        if (supportsMediaRecorder) {
          await stopRecordingGraph();
        }
>>>>>>> Stashed changes
    }
  }, [userName, agentName, selectedProduct, productInfo, selectedCohort, selectedVoiceId, selectedSalesPlan, selectedSpecialConfig, offerDetails, logActivity, toast, productKbFiles, synthesizeAndPlay, setupRecordingGraph, stopRecordingGraph, canRecordCalls, isOpenSourceVersion]);

  const handlePreviewVoice = useCallback(async () => {
      const player = new Audio();
      player.onended = () => setIsVoicePreviewPlaying(false);
      player.onpause = () => setIsVoicePreviewPlaying(false);
      player.onerror = () => {
        toast({variant: 'destructive', title: 'Audio Playback Error'});
        setIsVoicePreviewPlaying(false);
      };

      setIsVoicePreviewPlaying(true);
      warmUpDeviceSpeech();
      try {
        const textToSynthesize = SAMPLE_TEXT.replace(/\bET\b/g, 'E T');
        const result = await synthesizeOrSpeak({ text: textToSynthesize, voice: selectedVoiceId }, synthesizeSpeechOnClient);
        if (result.mode === 'device') {
          setIsVoicePreviewPlaying(false);
          return;
        }
        player.src = result.audioDataUri;
        void player.play().catch((error: unknown) => {
          if (shouldIgnorePlaybackError(error)) {
            return;
          }
          toast({variant: 'destructive', title: 'Audio Playback Error', description: getErrorMessage(error)});
          setIsVoicePreviewPlaying(false);
        });
      } catch (error: unknown) {
          if (!shouldIgnorePlaybackError(error)) {
            toast({variant: 'destructive', title: 'TTS Error', description: getErrorMessage(error)});
          }
          setIsVoicePreviewPlaying(false);
      }
  }, [selectedVoiceId, toast]);

  const handleReset = useCallback(async () => {
    if (currentActivityId.current && callStateRef.current !== 'CONFIGURING') {
        const finalConversation = Array.isArray(conversation) ? conversation : [];
        const existingActivity = activities.find(a => a.id === currentActivityId.current);
        if(existingActivity) {
          updateActivity(currentActivityId.current, { ...(typeof existingActivity.details === 'object' && existingActivity.details !== null ? existingActivity.details : {}), status: 'Completed (Reset)', fullTranscriptText: finalConversation.map(t => `${mapSpeakerToRole(t.speaker)}: ${t.text}`).join('\n'), fullConversation: finalConversation });
        }
        toast({ title: 'Interaction Logged', description: 'The previous call was logged before resetting.' });
    }
    
    // Complete cleanup of audio resources
    cancelAudio(); 
    stopRecording();
    if (supportsMediaRecorder) {
      await stopRecordingGraph().catch(() => {});
    }
    
    // Reset all state
    setCallState("CONFIGURING");
    setConversation([]); 
    setFinalCallArtifacts(null);
    setError(null); 
    setCurrentTranscription("");
    setCurrentRecordingDataUri(null);
    setRecordingScope('full');
    recordingScopeRef.current = 'full';
    isAutoEndingRef.current = false;
    setIsAutoEnding(false);
    currentActivityId.current = null;
  }, [cancelAudio, conversation, updateActivity, toast, stopRecording, stopRecordingGraph, supportsMediaRecorder, activities]);

  useEffect(() => {
    if (conversationEndRef.current) {
      conversationEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [conversation, currentTranscription]);

  // Handle recording audio buffering state
  useEffect(() => {
    const audioEl = recordingAudioRef.current;
    if (!audioEl || !currentRecordingDataUri) return;

    const handleLoadStart = () => setIsRecordingBuffering(true);
    const handleCanPlay = () => setIsRecordingBuffering(false);
    const handleLoadedData = () => setIsRecordingBuffering(false);
    const handleError = () => {
      setIsRecordingBuffering(false);
      console.error('Recording audio failed to load');
    };

    audioEl.addEventListener('loadstart', handleLoadStart);
    audioEl.addEventListener('canplay', handleCanPlay);
    audioEl.addEventListener('loadeddata', handleLoadedData);
    audioEl.addEventListener('error', handleError);

    return () => {
      audioEl.removeEventListener('loadstart', handleLoadStart);
      audioEl.removeEventListener('canplay', handleCanPlay);
      audioEl.removeEventListener('loadeddata', handleLoadedData);
      audioEl.removeEventListener('error', handleError);
    };
  }, [currentRecordingDataUri]);

  useEffect(() => {
    const audioEl = audioPlayerRef.current;
    const playNextInQueue = () => {
        if (audioQueueRef.current.length > 0) {
            const nextSrc = audioQueueRef.current.shift()!;
            audioEl!.pause();
            audioEl!.src = nextSrc;
            audioEl!.currentTime = 0;
            playAudioSafely(audioEl!, (e) => {
                console.error("Audio playback error in queue:", e);
                setCallState("LISTENING");
            });
        } else {
            setCurrentlyPlayingId(null);
            setCurrentWordIndex(-1);
            if (isAutoEnding) {
                if (handleEndInteractionRef.current) {
                  void handleEndInteractionRef.current();
                }
                setIsAutoEnding(false);
            } else if (callStateRef.current === "AI_SPEAKING") {
                setCallState('LISTENING');
            }
        }
    };

    const onTimeUpdate = () => {
      if (!audioEl || audioEl.paused || !currentlyPlayingId) return;
      if (!isFinite(audioEl.duration) || audioEl.duration <= 0) return;

      const turn = conversation.find(t => t.id === currentlyPlayingId);
      if (!turn) return;

      const totalWords = turn.text.trim().split(/\s+/).filter(Boolean).length;
      if (totalWords === 0) return;

      const progressRatio = Math.min(Math.max(audioEl.currentTime / audioEl.duration, 0), 1);
      const computedIndex = Math.floor(progressRatio * (totalWords - 1));
      setCurrentWordIndex(prev => (prev === computedIndex ? prev : computedIndex));
    };

    if (audioEl) {
        audioEl.addEventListener('ended', playNextInQueue);
        audioEl.addEventListener('timeupdate', onTimeUpdate);
    }
    return () => {
      if(audioEl) {
        audioEl.removeEventListener('ended', playNextInQueue);
        audioEl.removeEventListener('timeupdate', onTimeUpdate);
      }
    };
  }, [audioPlayerVersion, conversation, currentlyPlayingId, isAutoEnding, playAudioSafely]);

  useEffect(() => {
    if (callState === 'LISTENING' && !isRecording) {
        startRecording();
    } else if (callState !== 'LISTENING' && isRecording) {
        stopRecording();
    }
  }, [callState, isRecording, startRecording, stopRecording]);

  useEffect(() => {
    const handleBeforeUnload = () => {
        if (isCallInProgress && currentActivityId.current && handleEndInteractionRef.current) {
            void handleEndInteractionRef.current('Completed (Page Unloaded)');
        }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
        window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, [isCallInProgress]);


  const getCallStatusBadge = () => {
    switch (callState) {
        case "LISTENING": return <Badge variant="default" className="text-xs bg-green-100 text-green-800"><Mic className="mr-1.5 h-3.5 w-3.5"/>Listening...</Badge>;
        case "AI_SPEAKING": return <Badge variant="outline" className="text-xs bg-amber-100 text-amber-800"><Bot className="mr-1.5 h-3.5 w-3.5"/>AI Speaking (Interruptible)</Badge>;
        case "PROCESSING": return <Badge variant="secondary" className="text-xs"><Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin"/>Processing...</Badge>;
        case "ENDED": return <Badge variant="secondary" className="text-xs bg-gray-200 text-gray-600"><PhoneOff className="mr-1.5 h-3.5 w-3.5"/>Interaction Ended</Badge>;
        default: return <Badge variant="outline" className="text-xs">Idle</Badge>;
    }
  }

  const availableCohorts = useMemo(() => productInfo?.customerCohorts || [], [productInfo]);
  const availableSalesPlans = useMemo(() => productInfo?.salesPlans || [], [productInfo]);
  const availableSpecialConfigs = useMemo(() => productInfo?.specialPlanConfigurations || [], [productInfo]);

  useEffect(() => {
    if (productInfo && availableCohorts.length > 0 && !availableCohorts.includes(selectedCohort || '')) {
      setSelectedCohort(availableCohorts[0]);
    }
  }, [productInfo, availableCohorts, selectedCohort]);

  return (
    <>
    <audio key={audioPlayerVersion} ref={audioPlayerRef} className="hidden" />
    <div className="flex min-w-0 flex-col h-full">
      <PageHeader title="AI Voice Sales Agent" />
      <main className="flex-1 min-w-0 overflow-y-auto overflow-x-hidden p-3 md:p-6 space-y-6">
        <Card className="w-full max-w-4xl mx-auto">
          <CardHeader>
            <CardTitle className="text-xl flex items-center"><Radio className="mr-2 h-6 w-6 text-primary"/> Configure AI Voice Call</CardTitle>
            <CardDescription>Set up agent, customer, product, and voice profile details before starting the call. The entire Knowledge Base for the selected product will be used as context.</CardDescription>
          </CardHeader>
          <CardContent>
            <Accordion type="single" collapsible defaultValue={callState === 'CONFIGURING' ? "item-config" : ""} className="w-full">
                <AccordionItem value="item-config">
                    <AccordionTrigger className="text-md font-semibold hover:no-underline py-2 text-foreground/90 [&[data-state=open]>svg]:rotate-180">
                        <div className="flex items-center"><Settings className="mr-2 h-4 w-4 text-accent"/>Call Configuration</div>
                    </AccordionTrigger>
                    <AccordionContent className="pt-3 space-y-4">
                         {isOpenSourceVersion && (
                          <Alert>
                            <AlertTitle>Open Source mode</AlertTitle>
                            <AlertDescription>
                              Calls use local services (Ollama + Coqui). Make sure those servers are running before you start a conversation.
                            </AlertDescription>
                          </Alert>
                         )}
                         {!canRecordCalls && (
                          <Alert variant="destructive">
                            <AlertTitle>Recording Unavailable</AlertTitle>
                            <AlertDescription>
                              Full-call recordings require a browser with MediaRecorder support (Chrome or Edge) and granted microphone access.
                              Please switch browsers or update permissions before starting the call.
                            </AlertDescription>
                          </Alert>
                         )}
                         <div className="space-y-1">
                             <Label>AI Voice Profile (Agent)</Label>
                              <div className="mt-2 flex items-center gap-2">
                                <Select value={selectedVoiceId} onValueChange={setSelectedVoiceId} disabled={isCallInProgress}>
                                    <SelectTrigger className="grow"><SelectValue placeholder={"Select a voice"} /></SelectTrigger>
                                    <SelectContent>{GOOGLE_PRESET_VOICES.map(v => <SelectItem key={v.id} value={v.id}>{v.name}</SelectItem>)}</SelectContent>
                                </Select>
                                <Button variant="outline" size="sm" onClick={() => void handlePreviewVoice()} disabled={isVoicePreviewPlaying || isCallInProgress}>
                                  {isVoicePreviewPlaying ? <Loader2 className="h-4 w-4 animate-spin"/> : <PlayCircle className="h-4 w-4"/>}
                                </Button>
                            </div>
                         </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                           <div className="space-y-1">
                                <Label htmlFor="product-select">Product <span className="text-destructive">*</span></Label>
                                <Select value={selectedProduct} onValueChange={(value) => setSelectedProduct(value)} disabled={isCallInProgress}>
                                    <SelectTrigger id="product-select"><SelectValue placeholder="Select a Product" /></SelectTrigger>
                                    <SelectContent>{availableProducts.map((p) => (<SelectItem key={p.name} value={p.name}>{p.displayName}</SelectItem>))}</SelectContent>
                                </Select>
                            </div>
                            <div className="space-y-1">
                                <Label htmlFor="cohort-select">Customer Cohort <span className="text-destructive">*</span></Label>
                                <Select value={selectedCohort} onValueChange={(value) => setSelectedCohort(value)} disabled={isCallInProgress || !productInfo || availableCohorts.length === 0}>
                                    <SelectTrigger id="cohort-select"><SelectValue placeholder="Select Cohort" /></SelectTrigger>
                                    <SelectContent>{availableCohorts.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
                                </Select>
                            </div>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div className="space-y-1"><Label htmlFor="agent-name">Agent Name <span className="text-destructive">*</span></Label><Input id="agent-name" placeholder="e.g., Samantha" value={agentName} onChange={e => setAgentName(e.target.value)} disabled={isCallInProgress} /></div>
                            <div className="space-y-1"><Label htmlFor="user-name">Customer Name <span className="text-destructive">*</span></Label><Input id="user-name" placeholder="e.g., Rohan" value={userName} onChange={e => setUserName(e.target.value)} disabled={isCallInProgress} /></div>
                        </div>
                          {isClient && (
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                              {availableSpecialConfigs.length > 0 && (<div className="space-y-1">
                                  <Label htmlFor="special-plan-config-select">Special Plan Configuration (Optional)</Label>
                                  <Select value={selectedSpecialConfig} onValueChange={(value) => setSelectedSpecialConfig(value)} disabled={isCallInProgress}>
                                      <SelectTrigger id="special-plan-config-select"><SelectValue placeholder="Select special config" /></SelectTrigger>
                                      <SelectContent>{availableSpecialConfigs.map(p => <SelectItem key={p} value={p}>{p}</SelectItem>)}</SelectContent>
                                  </Select>
                              </div>)}
                              {availableSalesPlans.length > 0 && (
                                <div className="space-y-1">
                                      <Label htmlFor="plan-select">Sales Plan (Optional)</Label>
                                      <Select value={selectedSalesPlan} onValueChange={(value) => setSelectedSalesPlan(value)} disabled={isCallInProgress}>
                                          <SelectTrigger id="plan-select"><SelectValue placeholder="Select Sales Plan" /></SelectTrigger>
                                          <SelectContent>{availableSalesPlans.map(p => <SelectItem key={p} value={p}>{p}</SelectItem>)}</SelectContent>
                                      </Select>
                                  </div>
                              )}
                              <div className="space-y-1"><Label htmlFor="offer-details">Offer Details (Optional)</Label><Input id="offer-details" placeholder="e.g., 20% off" value={offerDetails} onChange={e => setOfferDetails(e.target.value)} disabled={isCallInProgress} /></div>
                          </div>
                          )}
                    </AccordionContent>
                </AccordionItem>
            </Accordion>
            {callState === 'CONFIGURING' && error && (
              <Alert variant="destructive" className="mt-4">
                <AlertTriangle className="h-4 w-4" />
                <AlertTitle>Couldn’t start the voice call</AlertTitle>
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}
            {callState === 'CONFIGURING' && (
                 <Button onClick={() => void handleStartConversation()} disabled={!selectedProduct || !selectedCohort || !userName.trim() || !agentName.trim() || !canRecordCalls} className="w-full mt-4">
                    <PhoneCall className="mr-2 h-4 w-4"/> Start Voice Call
                </Button>
            )}
          </CardContent>
        </Card>
        {callState !== 'CONFIGURING' && callState !== 'IDLE' && (
          <Card className="w-full max-w-4xl mx-auto mt-4">
            <CardHeader>
              <CardTitle className="text-lg flex items-center justify-between">
                <div className="flex items-center"><SquareTerminal className="mr-2 h-5 w-5 text-primary"/> Conversation Log</div>
                {getCallStatusBadge()}
              </CardTitle>
              <CardDescription>Interaction with {userName || "Customer"}. Agent: {agentName || "Default AI"}. Product: {productInfo?.displayName}.</CardDescription>
            </CardHeader>
            <CardContent>
              <ScrollArea className="h-[300px] w-full border rounded-md p-3 bg-muted/20 mb-3">
                {(() => {
                  const hasLiveTurn = conversation.some(turn => turn.isLive);
                  if (hasLiveTurn) {
                    return null;
                  }
                  if (callState === "LISTENING" && !currentTranscription.trim()) {
                    return (
                      <div className="flex items-start gap-2.5 my-3 justify-end user-line opacity-80">
                        <div className="flex flex-col gap-1 w-full max-w-[80%] items-end">
                          <Card className="max-w-full w-fit p-3 rounded-xl shadow-xs bg-accent/40 text-accent-foreground rounded-br-none animate-pulse">
                            <CardContent className="p-0 text-sm">
                              <p className="italic">Listening...</p>
                            </CardContent>
                          </Card>
                        </div>
                      </div>
                    );
                  }
                  return null;
                })()}
                {conversation.map((turn) => <ConversationTurnComponent
                    key={turn.id}
                    turn={turn}
                    onPlayAudio={handleTurnAudioPlayback}
                    currentlyPlayingId={currentlyPlayingId}
                    wordIndex={turn.id === currentlyPlayingId ? currentWordIndex : -1}
                />)}
                {callState === "PROCESSING" && <LoadingSpinner size={16} className="mx-auto my-2" />}
                <div ref={conversationEndRef} />
              </ScrollArea>

              {isLiveRecordingActive && !currentRecordingDataUri && (
                <div className="mb-3 p-3 border rounded-md bg-muted/10 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Mic className="h-4 w-4 text-primary animate-pulse" />
                    <span className="text-sm font-medium">
                      {recordingScope === 'customer_mic_only'
                        ? 'Live Recording Active (Customer Mic Only)'
                        : 'Live Recording Active'}
                    </span>
                  </div>
                  <Badge variant={recordingScope === 'customer_mic_only' ? 'secondary' : 'outline'} className="text-xs">
                    {recordingScope === 'customer_mic_only'
                      ? 'Device speech not in audio track'
                      : 'Audio ready after End Interaction'}
                  </Badge>
                </div>
              )}

              {currentRecordingDataUri && (
                <div className="mb-3 p-3 border rounded-md bg-muted/10">
                  <div className="flex items-center gap-2 mb-2">
                    <Mic className="h-4 w-4 text-primary" />
                    <span className="text-sm font-medium">
                      {recordingScope === 'customer_mic_only'
                        ? 'Partial Call Recording (Customer Mic Only)'
                        : 'Call Recording'}
                    </span>
                    {recordingScope === 'customer_mic_only' && (
                      <Badge variant="secondary" className="text-xs bg-amber-100 text-amber-900">
                        Device speech not in audio track
                      </Badge>
                    )}
                    {isRecordingBuffering && (
                      <Badge variant="secondary" className="text-xs">
                        <Loader2 className="mr-1 h-3 w-3 animate-spin" />
                        Buffering...
                      </Badge>
                    )}
                  </div>
                  <audio
                    ref={recordingAudioRef}
                    controls
                    className="w-full"
                    src={currentRecordingDataUri}
                    preload="auto"
                  />
                  <div className="mt-1 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <p className="text-xs text-muted-foreground">
                      {isRecordingBuffering 
                        ? "Loading recording for seeking..."
                        : recordingScope === 'customer_mic_only'
                          ? "Customer microphone audio captured; AI responses used device speech and are preserved in the transcript."
                          : "Full call recording - seek, rewind, or fast-forward instantly."
                      }
                    </p>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="w-full sm:w-auto justify-center gap-2"
                      onClick={() => void downloadDataUriFile(
                        currentRecordingDataUri,
                        `VoiceSales_${userName || 'Customer'}.webm`
                      )}
                    >
                      <FileAudio className="h-4 w-4" />
                      Download
                    </Button>
                  </div>
                </div>
              )}

              {error && (
                <Alert variant="destructive" className="mb-3">
                  <AlertTriangle className="h-4 w-4" />
                  <AlertTitle>Voice call issue</AlertTitle>
                  <AlertDescription>{error}</AlertDescription>
                </Alert>
              )}
            </CardContent>
            <CardFooter className="flex justify-between items-center">
<<<<<<< Updated upstream
                 <Button onClick={() => handleEndInteraction()} variant="destructive" size="sm" disabled={callState === "ENDED" || interactionRef.current?.signal.aborted}>
=======
                 <Button onClick={() => void handleEndInteraction()} variant="destructive" size="sm" disabled={callState === "ENDED"}>
>>>>>>> Stashed changes
                   <PhoneOff className="mr-2 h-4 w-4"/> End Interaction
                </Button>
                 <div className="flex gap-2">
                   {lastCallConfig && callState === "ENDED" && (
                     <Button 
                       onClick={() => {
                         // Restore previous call config
                         setSelectedProduct(lastCallConfig.product);
                         setSelectedCohort(lastCallConfig.cohort);
                         setAgentName(lastCallConfig.agentName);
                         setUserName(lastCallConfig.userName);
                         setSelectedSalesPlan(lastCallConfig.salesPlan);
                         setSelectedSpecialConfig(lastCallConfig.specialConfig);
                         setOfferDetails(lastCallConfig.offerDetails);
                         setSelectedVoiceId(lastCallConfig.voiceId);
                         // Reset state and start new call
                         void handleReset().then(() => {
                           toast({ title: 'Redial Ready', description: 'Previous call settings restored. Click "Start Voice Call" to begin.' });
                         });
                       }} 
                       variant="outline" 
                       size="sm"
                     >
                       <Redo className="mr-2 h-4 w-4"/> Redial Same Call
                     </Button>
                   )}
                   <Button onClick={() => void handleReset()} variant="outline" size="sm" disabled={callState !== "ENDED"}>
                      <PhoneCall className="mr-2 h-4 w-4"/> New Call
                  </Button>
                 </div>
            </CardFooter>
          </Card>
        )}
        {finalCallArtifacts && callState === 'ENDED' && (
           <PostCallReview
              artifacts={finalCallArtifacts}
              agentName={agentName}
              userName={userName}
              product={selectedProduct as Product}
           />
        )}
      </main>
    </div>
    </>
  );
}
