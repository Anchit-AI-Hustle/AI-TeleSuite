"use client";



import { localSpeechUrl } from './local-speech.ts';

/**
 * TTS Client - Server-side synthesis via /api/tts
 * All TTS requests go through our API route with Service Account auth.
 * Includes mock fallback for development/testing.
 */

interface SynthesisRequest {
  text: string;
  voice?: string; // e.g., 'en-US-Neural2-C'
  languageCode?: string; // e.g., 'en-US'
  speakingRate?: number; // 0.25–4.0
  pitch?: number; // -20.0–20.0
  audioEncoding?: "MP3" | "LINEAR16";
}

interface SynthesisResponse {
  audioDataUri: string;
}

// Single-flight guard to prevent overlapping TTS requests
let currentSynthesisRequest: AbortController | null = null;

export async function synthesizeSpeechOnClient(request: SynthesisRequest): Promise<SynthesisResponse> {
  // Cancel any existing request
  if (currentSynthesisRequest) {
    console.warn("TTS request already in progress, canceling previous request...");
    currentSynthesisRequest.abort();
  }

  // Create new abort controller for this request
  const controller = new AbortController();
  currentSynthesisRequest = controller;

  try {
    const isMaya2 = request.voice?.startsWith('maya2:') || false;
    let response: Response;

    if (isMaya2) {
      const [, language = 'hi', voice = 'Ahana'] = (request.voice || '').split(':');
      const local = localSpeechUrl();
      try {
        if (!local) throw new Error('no local speech model');
        response = await fetch(`${local}/v1/audio/speech`, {
          method: 'POST',
          signal: controller.signal,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            input: request.text,
            language,
            voice,
            response_format: 'wav',
          }),
        });
      } catch (localError) {
        if (controller.signal.aborted) throw localError;
        // A local Mac model is preferred. If it is not running, try the
        // explicitly configured private model endpoint through the app API.
        response = await fetch('/api/tts', {
          method: 'POST',
          signal: controller.signal,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text: request.text,
            voiceName: request.voice,
            languageCode: language,
            speakingRate: request.speakingRate,
            pitch: request.pitch,
            audioEncoding: request.audioEncoding,
          }),
        });
      }
    } else {
      response = await fetch('/api/tts', {
        method: 'POST',
        signal: controller.signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: request.text,
          voiceName: request.voice,
          languageCode: request.languageCode,
          speakingRate: request.speakingRate,
          pitch: request.pitch,
          audioEncoding: request.audioEncoding,
        }),
      });
    }

    if (!response.ok) {
      const contentType = response.headers.get("content-type");
      let errorMessage = `TTS API failed with status ${response.status}`;

      if (contentType?.includes("text/plain")) {
        const errorText = await response.text();
        if (errorText.startsWith("TTS_ERROR:")) {
          errorMessage = errorText.replace("TTS_ERROR:", "").trim();
        } else {
          errorMessage = errorText;
        }
      }

      throw new Error(errorMessage);
    }

    // Get audio bytes from response
    if (!response.headers.get('content-type')?.startsWith('audio/')) throw new Error('Speech service returned non-audio content');
    const audioBlob = await response.blob();
    if (!audioBlob.size) {
      throw new Error("Received empty audio response");
    }

    // Convert blob to data URI
    const audioDataUri = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result as string);
      reader.onerror = reject;
      reader.readAsDataURL(audioBlob);
    });

    return { audioDataUri };
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      console.log("TTS request was aborted");
      throw new Error("TTS request was canceled by a newer request");
    }

    throw error;
  } finally {
    // Clear the current request reference
    if (currentSynthesisRequest === controller) {
      currentSynthesisRequest = null;
    }
  }
}

/**
 * Cancel any ongoing TTS synthesis request
 */
export function cancelCurrentSynthesis() {
  if (currentSynthesisRequest) {
    console.log("Canceling current TTS synthesis request");
    currentSynthesisRequest.abort();
    currentSynthesisRequest = null;
  }
}

/**
 * Play audio from data URI with autoplay error handling
 */
export async function playAudioDataUri(
  dataUri: string,
  onEnded?: () => void,
  onError?: (error: Error) => void
): Promise<HTMLAudioElement> {
  const audio = new Audio(dataUri);
  
  if (onEnded) {
    audio.addEventListener("ended", onEnded);
  }

  if (onError) {
    audio.addEventListener("error", (e) => {
      onError(new Error(`Audio playback error: ${e.type}`));
    });
  }

  try {
    await audio.play();
  } catch (error) {
    // Handle autoplay restrictions
    console.warn("Autoplay blocked, user interaction may be required:", error);
    if (onError && error instanceof Error) {
      onError(error);
    }
  }

  return audio;
}
