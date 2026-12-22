"use client";

import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import {
  Mic,
  MicOff,
  Sparkles,
  CheckCircle2,
  Circle,
  AlertTriangle,
  Copy,
  Wand2,
  Building2,
  User,
  Tag,
  Loader2,
  Send,
} from 'lucide-react';
import { analyzeLiveTranscriptSignals, type CallingMode } from '@/lib/crm/live-assist';
import type { OfferScheme } from '@/lib/crm/offers';

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<{
    isFinal: boolean;
    0: { transcript: string };
  }>;
}

interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((e: SpeechRecognitionEventLike) => void) | null;
  onerror: ((e: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

interface LiveAssistResponse {
  /** 'rules' when the AI was unavailable and the suggestion came from verified offers and fixed rules. */
  source?: 'rules';
  assist?: {
    detectedIntent: string;
    rebuttalOptions: string[];
    nextBestQuestion: string;
    recommendedOfferCode?: string;
    complianceNotes?: string[];
  };
  wrapUp?: {
    summary: string;
    suggestedDisposition: string;
    extractedObjections: string[];
    nextAction: string;
    followUpMessage: string;
  };
  approvedOffers?: OfferScheme[];
}

interface LiveAgentAssistPanelProps {
  product: string;
  productDisplayName: string;
  customerName?: string;
  customerCohort?: string;
  companyName?: string;
  onApplyWrapUp?: (wrapUp: {
    disposition: string;
    notes: string;
    followUpMessage?: string;
  }) => void;
}

const QUICK_OBJECTIONS_B2C = [
  'Price is too high right now',
  'Send details on WhatsApp',
  'I am busy, call me later',
  'I already use free options',
  'Let me think about it',
];

const QUICK_OBJECTIONS_B2B = [
  'Need manager & procurement approval',
  'Share formal proposal with GST invoice',
  'What is the volume discount for 25 seats?',
  'We already have an existing vendor',
  'Send comparison deck over email',
];

export function LiveAgentAssistPanel({
  product,
  productDisplayName,
  customerName,
  customerCohort,
  companyName,
  onApplyWrapUp,
}: LiveAgentAssistPanelProps) {
  const { toast } = useToast();

  const [callingMode, setCallingMode] = useState<CallingMode>(
    companyName ? 'B2B' : 'B2C'
  );
  const [language, setLanguage] = useState<'English' | 'Hindi' | 'Hinglish'>('Hinglish');
  const [seats, setSeats] = useState<string>('15');
  const [speakerTag, setSpeakerTag] = useState<'Customer' | 'Agent'>('Customer');
  const [transcript, setTranscript] = useState('');
  const [interimText, setInterimText] = useState('');
  const [utteranceInput, setUtteranceInput] = useState('');
  const [isListening, setIsListening] = useState(false);

  const [approvedOffers, setApprovedOffers] = useState<OfferScheme[]>([]);
  const [assistResult, setAssistResult] = useState<LiveAssistResponse['assist'] | null>(null);
  const [rulesOnly, setRulesOnly] = useState(false);
  const [wrapUpResult, setWrapUpResult] = useState<LiveAssistResponse['wrapUp'] | null>(null);
  const [loadingRebuttal, setLoadingRebuttal] = useState(false);
  const [loadingWrapUp, setLoadingWrapUp] = useState(false);

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const shouldKeepListeningRef = useRef(false);

  useEffect(() => {
    if (companyName) setCallingMode('B2B');
  }, [companyName]);

  // Fetch verified active offers whenever product / callingMode / cohort / seats change
  useEffect(() => {
    let active = true;
    const params = new URLSearchParams({
      product,
      segment: callingMode,
      ...(customerCohort ? { cohort: customerCohort } : {}),
      ...(callingMode === 'B2B' && Number(seats) > 0 ? { seats } : {}),
    });
    fetch(`/api/offers?${params.toString()}`, { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { approvedOffers?: OfferScheme[] } | null) => {
        if (active && data?.approvedOffers) {
          setApprovedOffers(data.approvedOffers);
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [product, callingMode, customerCohort, seats]);

  useEffect(() => {
    return () => {
      shouldKeepListeningRef.current = false;
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore
      }
    };
  }, []);

  const liveSignals = useMemo(
    () =>
      analyzeLiveTranscriptSignals(
        `${transcript}\n${interimText}`.trim(),
        callingMode,
        productDisplayName
      ),
    [transcript, interimText, callingMode, productDisplayName]
  );

  const requestLiveRebuttal = async (latestUtterance: string, fullTranscript?: string) => {
    const textToUse = latestUtterance.trim();
    if (!textToUse && !(fullTranscript || transcript).trim()) return;
    setLoadingRebuttal(true);
    try {
      const res = await fetch('/api/live-agent-assist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'rebuttal',
          product,
          callingMode,
          language,
          customerName,
          customerCohort,
          companyName,
          seats: callingMode === 'B2B' && Number(seats) > 0 ? Number(seats) : undefined,
          transcript: fullTranscript ?? transcript,
          latestCustomerUtterance: textToUse,
        }),
      });
      const data = (await res.json()) as LiveAssistResponse & { error?: string };
      if (!res.ok) throw new Error(data.error || 'Unable to fetch live rebuttal');
      if (data.assist) setAssistResult(data.assist);
      setRulesOnly(data.source === 'rules');
      if (data.approvedOffers) setApprovedOffers(data.approvedOffers);
    } catch (err) {
      toast({
        variant: 'destructive',
        title: 'Live Copilot Error',
        description: err instanceof Error ? err.message : 'Unable to generate real-time rebuttal',
      });
    } finally {
      setLoadingRebuttal(false);
    }
  };

  const toggleLiveTranscription = () => {
    if (isListening) {
      shouldKeepListeningRef.current = false;
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore
      }
      setIsListening(false);
      setInterimText('');
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) {
      toast({
        variant: 'destructive',
        title: 'Live Mic Transcription Unavailable',
        description: 'Use Chrome/Edge for live speech recognition, or type customer objections directly below.',
      });
      return;
    }

    const rec = new SpeechRec();
    rec.continuous = true;
    rec.interimResults = true;
    rec.lang = language === 'Hindi' ? 'hi-IN' : 'en-IN';
    shouldKeepListeningRef.current = true;

    rec.onresult = (event) => {
      let interim = '';
      let finalChunk = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const res = event.results[i];
        if (res.isFinal) {
          finalChunk += res[0].transcript.trim() + ' ';
        } else {
          interim += res[0].transcript;
        }
      }
      setInterimText(interim);
      if (finalChunk.trim()) {
        const line = `${speakerTag}: ${finalChunk.trim()}`;
        setTranscript((prev) => {
          const next = prev ? `${prev}\n${line}` : line;
          if (speakerTag === 'Customer') {
            void requestLiveRebuttal(finalChunk.trim(), next);
          }
          return next;
        });
      }
    };

    rec.onerror = (e) => {
      if (e.error === 'not-allowed') {
        shouldKeepListeningRef.current = false;
        setIsListening(false);
        toast({
          variant: 'destructive',
          title: 'Microphone Permission Denied',
          description: 'Allow microphone access to stream real-time transcription.',
        });
      }
    };

    rec.onend = () => {
      if (shouldKeepListeningRef.current) {
        try {
          rec.start();
        } catch {
          setIsListening(false);
        }
      } else {
        setIsListening(false);
      }
    };

    recognitionRef.current = rec;
    try {
      rec.start();
      setIsListening(true);
    } catch {
      setIsListening(false);
    }
  };

  const handleSubmitCustomerLine = (line: string) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    const formatted = `Customer: ${trimmed}`;
    const nextTranscript = transcript ? `${transcript}\n${formatted}` : formatted;
    setTranscript(nextTranscript);
    setUtteranceInput('');
    void requestLiveRebuttal(trimmed, nextTranscript);
  };

  const handleGenerateWrapUp = async () => {
    if (!transcript.trim()) {
      toast({
        variant: 'destructive',
        title: 'No Transcript Yet',
        description: 'Capture live transcription or enter key call points before generating wrap-up.',
      });
      return;
    }
    setLoadingWrapUp(true);
    try {
      const res = await fetch('/api/live-agent-assist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'wrap_up',
          product,
          callingMode,
          language,
          customerName,
          customerCohort,
          companyName,
          seats: callingMode === 'B2B' && Number(seats) > 0 ? Number(seats) : undefined,
          transcript,
        }),
      });
      const data = (await res.json()) as LiveAssistResponse & { error?: string };
      if (!res.ok) throw new Error(data.error || 'Wrap-up generation failed');
      if (data.wrapUp) {
        setWrapUpResult(data.wrapUp);
        const rules = data.source === 'rules';
        onApplyWrapUp?.({
          disposition: data.wrapUp.suggestedDisposition,
          notes: `${data.wrapUp.summary}\nNext Action: ${data.wrapUp.nextAction}`,
          followUpMessage: data.wrapUp.followUpMessage,
        });
        toast({
          title: rules ? 'Basic wrap-up applied (AI unavailable)' : 'AI Wrap-Up Applied',
          description: rules
            ? 'Filled from keywords only. Check the outcome and notes before saving.'
            : `Suggested disposition "${data.wrapUp.suggestedDisposition}" and notes populated.`,
        });
      }
    } catch (err) {
      toast({
        variant: 'destructive',
        title: 'Wrap-Up Failed',
        description: err instanceof Error ? err.message : 'Unable to summarize call',
      });
    } finally {
      setLoadingWrapUp(false);
    }
  };

  const quickChips = callingMode === 'B2B' ? QUICK_OBJECTIONS_B2B : QUICK_OBJECTIONS_B2C;

  return (
    <Card className="border-primary/25 shadow-sm">
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <CardTitle className="text-lg flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-primary" />
              Real-Time AI Agent Copilot & Live Transcription HUD
            </CardTitle>
            <CardDescription>
              Live script checklist, real-time Indian-accent transcription, instant product-grounded rebuttals, and verified {callingMode} offers for <strong>{productDisplayName}</strong>.
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-md border p-0.5 bg-muted/40">
              <Button
                type="button"
                size="sm"
                variant={callingMode === 'B2C' ? 'default' : 'ghost'}
                className="h-7 px-2.5 text-xs"
                onClick={() => setCallingMode('B2C')}
              >
                <User className="mr-1 h-3.5 w-3.5" /> B2C
              </Button>
              <Button
                type="button"
                size="sm"
                variant={callingMode === 'B2B' ? 'default' : 'ghost'}
                className="h-7 px-2.5 text-xs"
                onClick={() => setCallingMode('B2B')}
              >
                <Building2 className="mr-1 h-3.5 w-3.5" /> B2B
              </Button>
            </div>

            {callingMode === 'B2B' && (
              <div className="flex items-center gap-1.5">
                <Label className="text-xs text-muted-foreground">Seats</Label>
                <Input
                  type="number"
                  min={1}
                  value={seats}
                  onChange={(e) => setSeats(e.target.value)}
                  className="h-7 w-20 text-xs"
                />
              </div>
            )}

            <Select value={language} onValueChange={(v) => setLanguage(v as typeof language)}>
              <SelectTrigger className="h-7 w-28 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="English">English</SelectItem>
                <SelectItem value="Hinglish">Hinglish</SelectItem>
                <SelectItem value="Hindi">Hindi</SelectItem>
              </SelectContent>
            </Select>

            <Button
              type="button"
              size="sm"
              variant={isListening ? 'destructive' : 'default'}
              className="h-7 text-xs"
              onClick={toggleLiveTranscription}
            >
              {isListening ? (
                <>
                  <MicOff className="mr-1.5 h-3.5 w-3.5" /> Stop Live STT
                </>
              ) : (
                <>
                  <Mic className="mr-1.5 h-3.5 w-3.5" /> Start Live STT
                </>
              )}
            </Button>
          </div>
        </div>
      </CardHeader>

      <CardContent className="grid gap-4 lg:grid-cols-12">
        {/* Left: Live Transcript + Quick Objections */}
        <div className="lg:col-span-5 space-y-3">
          <div className="flex items-center justify-between">
            <Label className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Live Call Transcript
            </Label>
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] text-muted-foreground">Mic Speaker:</span>
              <Button
                type="button"
                size="sm"
                variant={speakerTag === 'Customer' ? 'secondary' : 'ghost'}
                className="h-6 px-2 text-[11px]"
                onClick={() => setSpeakerTag('Customer')}
              >
                Customer
              </Button>
              <Button
                type="button"
                size="sm"
                variant={speakerTag === 'Agent' ? 'secondary' : 'ghost'}
                className="h-6 px-2 text-[11px]"
                onClick={() => setSpeakerTag('Agent')}
              >
                Agent
              </Button>
            </div>
          </div>

          <Textarea
            rows={6}
            value={transcript}
            onChange={(e) => setTranscript(e.target.value)}
            placeholder="Start Live STT or type/paste call dialogue (prefix lines with 'Agent:' or 'Customer:' for live talk-ratio tracking)..."
            className="text-xs font-mono"
          />
          {interimText && (
            <p className="text-xs text-primary italic px-1">
              Listening ({speakerTag}): {interimText}…
            </p>
          )}

          <div className="flex gap-2">
            <Input
              value={utteranceInput}
              onChange={(e) => setUtteranceInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleSubmitCustomerLine(utteranceInput);
                }
              }}
              placeholder="Type customer objection / question for instant rebuttal..."
              className="h-8 text-xs"
            />
            <Button
              type="button"
              size="sm"
              className="h-8 px-3 text-xs"
              disabled={loadingRebuttal || !utteranceInput.trim()}
              onClick={() => handleSubmitCustomerLine(utteranceInput)}
            >
              {loadingRebuttal ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Send className="h-3.5 w-3.5" />
              )}
            </Button>
          </div>

          <div className="space-y-1.5">
            <span className="text-[11px] text-muted-foreground">
              1-Click Instant {callingMode} Objection Triggers:
            </span>
            <div className="flex flex-wrap gap-1.5">
              {quickChips.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  onClick={() => handleSubmitCustomerLine(chip)}
                  className="rounded-full border bg-background px-2.5 py-1 text-[11px] hover:border-primary hover:text-primary transition-colors"
                >
                  {chip}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap gap-2 pt-1">
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-8 text-xs"
              disabled={loadingWrapUp || !transcript.trim()}
              onClick={() => void handleGenerateWrapUp()}
            >
              {loadingWrapUp ? (
                <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
              ) : (
                <Wand2 className="mr-1.5 h-3.5 w-3.5" />
              )}
              1-Click AI Wrap-Up & Auto-Fill CRM
            </Button>
            {transcript && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="h-8 text-xs"
                onClick={() => {
                  setTranscript('');
                  setAssistResult(null);
                  setWrapUpResult(null);
                }}
              >
                Clear
              </Button>
            )}
          </div>
        </div>

        {/* Middle: Instant Real-Time Rebuttal Cards & Verified Offers */}
        <div className="lg:col-span-4 space-y-3">
          <div className="flex items-center justify-between">
            <Label className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Live Rebuttals & Next Best Response
            </Label>
            {assistResult?.detectedIntent && (
              <Badge variant="secondary" className="text-[10px]">
                {assistResult.detectedIntent}
              </Badge>
            )}
          </div>
          {rulesOnly && (
            <p role="status" className="text-xs text-muted-foreground">
              AI is unavailable right now. These suggestions come from your verified offers and fixed rules.
            </p>
          )}

          {liveSignals.complianceAlerts.length > 0 && (
            <div className="rounded-md border border-destructive/40 bg-destructive/5 p-2.5 space-y-1">
              {liveSignals.complianceAlerts.map((alert, i) => (
                <p key={i} className="text-xs text-destructive flex items-start gap-1.5">
                  <AlertTriangle className="h-3.5 w-3.5 mt-0.5 shrink-0" />
                  <span>{alert}</span>
                </p>
              ))}
            </div>
          )}

          {loadingRebuttal ? (
            <div className="rounded-md border p-4 text-xs text-muted-foreground flex items-center gap-2">
              <Loader2 className="h-4 w-4 animate-spin text-primary" />
              Fetching product-grounded {callingMode} rebuttal…
            </div>
          ) : assistResult ? (
            <div className="space-y-3">
              {assistResult.rebuttalOptions.map((opt, idx) => (
                <div key={idx} className="rounded-lg border bg-card p-3.5 space-y-2 shadow-sm">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-semibold uppercase text-primary">
                      {idx === 0 ? "Recommended response" : "Alternative response"}
                    </span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-6 px-1.5 text-[11px]"
                      onClick={() => {
                        void navigator.clipboard.writeText(opt);
                        toast({ title: 'Copied response' });
                      }}
                    >
                      <Copy className="h-3 w-3 mr-1" /> Copy
                    </Button>
                  </div>
                  <p className="text-sm leading-6 text-foreground">{opt}</p>
                </div>
              ))}
              <div className="rounded-lg border border-primary/30 bg-primary/5 p-3.5 space-y-1">
                <p className="text-xs font-semibold uppercase tracking-wide text-primary">Suggested next question</p>
                <p className="text-sm leading-6 text-foreground">{assistResult.nextBestQuestion}</p>
              </div>
            </div>
          ) : (
            <div className="rounded-md border border-dashed p-4 text-xs text-muted-foreground text-center">
              Click any objection chip or start Live STT to get instant {callingMode} rebuttals grounded in {productDisplayName} facts.
            </div>
          )}

          {/* Verified Active Offers */}
          <div className="space-y-1.5 pt-1">
            <Label className="text-xs font-semibold uppercase tracking-wide text-muted-foreground flex items-center gap-1">
              <Tag className="h-3.5 w-3.5 text-primary" /> Verified {callingMode} Offers ({approvedOffers.length})
            </Label>
            <div className="space-y-1.5 max-h-44 overflow-y-auto pr-1">
              {approvedOffers.map((offer) => (
                <div
                  key={offer.id}
                  className={`rounded-md border p-2 text-xs space-y-1 ${
                    assistResult?.recommendedOfferCode === offer.code
                      ? 'border-primary bg-primary/5'
                      : 'bg-background'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold">{offer.title}</span>
                    <Badge variant="outline" className="text-[10px] font-mono">
                      {offer.code}
                    </Badge>
                  </div>
                  <p className="text-[11px] text-muted-foreground">{offer.discountSummary}</p>
                  {offer.checkoutUrl && (
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard.writeText(offer.checkoutUrl!);
                        toast({ title: 'Verified checkout URL copied' });
                      }}
                      className="text-[11px] text-primary hover:underline flex items-center gap-1"
                    >
                      <Copy className="h-3 w-3" /> Copy verified link
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right: Live Script Adherence Tracker & Post-Call Recap */}
        <div className="lg:col-span-3 space-y-3">
          <div className="flex items-center justify-between">
            <Label className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              {callingMode} Script Tracker
            </Label>
            <Badge variant={liveSignals.adherencePct >= 66 ? 'default' : 'outline'} className="text-[10px]">
              {liveSignals.adherencePct}% covered
            </Badge>
          </div>

          <div className="space-y-1.5">
            {liveSignals.stages.map((stage) => (
              <div
                key={stage.id}
                className={`rounded-md border p-2 text-xs flex items-start gap-2 ${
                  stage.covered ? 'border-emerald-500/40 bg-emerald-50/40 dark:bg-emerald-950/20' : ''
                }`}
              >
                {stage.covered ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                ) : (
                  <Circle className="h-4 w-4 text-muted-foreground shrink-0 mt-0.5" />
                )}
                <div>
                  <p className="font-medium leading-tight">{stage.label}</p>
                  <p className="text-[11px] text-muted-foreground mt-0.5">{stage.guidance}</p>
                </div>
              </div>
            ))}
          </div>

          {liveSignals.agentTalkRatioPct !== null && (
            <div className="rounded-md border p-2 text-xs flex items-center justify-between">
              <span className="text-muted-foreground">Agent Talk Ratio</span>
              <Badge variant={liveSignals.agentTalkRatioPct > 70 ? 'destructive' : 'secondary'}>
                {liveSignals.agentTalkRatioPct}%
              </Badge>
            </div>
          )}

          {wrapUpResult?.followUpMessage && (
            <div className="rounded-md border border-primary/30 bg-muted/20 p-2.5 space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-semibold uppercase text-primary">
                  Ready WhatsApp / Email Recap
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="h-6 px-1.5 text-[11px]"
                  onClick={() => {
                    void navigator.clipboard.writeText(wrapUpResult.followUpMessage);
                    toast({ title: 'Follow-up recap copied' });
                  }}
                >
                  <Copy className="h-3 w-3 mr-1" /> Copy
                </Button>
              </div>
              <p className="text-[11px] leading-relaxed whitespace-pre-wrap">
                {wrapUpResult.followUpMessage}
              </p>
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
