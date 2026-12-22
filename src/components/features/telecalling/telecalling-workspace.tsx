"use client";

import React, { useState, useEffect, useCallback } from 'react';
import { PageHeader } from '@/components/layout/page-header';
import { useProductContext } from '@/hooks/useProductContext';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useToast } from '@/hooks/use-toast';
import {
  PhoneCall,
  PhoneOff,
  Users,
  Settings,
  BarChart3,
  Clock,
  CheckCircle2,
  Headset,
  Sparkles,
} from 'lucide-react';
import type { CrmLeadRecord, LeadPriorityResult } from '@/lib/crm/intelligence';
import { resolveCanonicalProductName } from '@/lib/products/catalog';
import { buildTeamCoachingGuide } from '@/lib/crm/team-coaching';
import { LiveAgentAssistPanel } from './live-agent-assist-panel';
import { OffersSchemesManager } from './offers-schemes-manager';
import { useUserProfile } from '@/hooks/useUserProfile';

interface DialerConfig {
  id: string;
  name: string;
  provider: string;
  api_endpoint: string;
  caller_id: string;
  max_retry_attempts: number;
  cooldown_minutes: number;
  last_heartbeat_at: string | null;
  webhook_secret?: string;
}

interface AgentRosterRow {
  id: string;
  agent_name: string;
  agent_phone: string;
  extension: string;
  availability: string;
  daily_call_target: number;
}

interface CallLogRow {
  id: string;
  lead_id: string | null;
  product: string;
  agent_name: string;
  customer_phone: string;
  call_status: string;
  disposition: string;
  duration_seconds: number;
  notes: string;
  created_at: string;
  call_intelligence_status?: string;
  call_intelligence_error?: string;
  automation_job_id?: string | null;
  engagement_draft_id?: string | null;
  engagement_draft_status?: string | null;
  engagement_draft_error?: string | null;
  overall_score?: number | null;
  transcript?: string;
}

interface AgentLeaderboardRow {
  agentName: string;
  totalCalls: number;
  connectedCalls: number;
  connectRatePct: number;
  avgDurationSeconds: number;
  salesClosed: number;
  followUps: number;
  scoredCalls: number;
  avgAiScore: number | null;
}

interface PrioritizedQueueItem {
  lead: CrmLeadRecord;
  intelligence: LeadPriorityResult;
}

const DISPOSITIONS = [
  'Sale Completed',
  'Interested',
  'Callback Requested',
  'Follow-up Required',
  'Wants More Information',
  'Price Too High',
  'Already Subscribed',
  'Not Interested',
  'Busy',
  'No Answer',
  'Voicemail',
  'Wrong Number',
  'Invalid Number',
  'DNC - Do Not Call',
];

export function TelecallingWorkspace() {
  const { selectedProduct, getProductByName } = useProductContext();
  const activeProductObj = selectedProduct ? getProductByName(selectedProduct) : undefined;
  const { toast } = useToast();

  const [dialers, setDialers] = useState<DialerConfig[]>([]);
  const [agents, setAgents] = useState<AgentRosterRow[]>([]);
  const [callLogs, setCallLogs] = useState<CallLogRow[]>([]);
  const [queue, setQueue] = useState<PrioritizedQueueItem[]>([]);
  const [leaderboard, setLeaderboard] = useState<AgentLeaderboardRow[]>([]);

  const { currentProfile } = useUserProfile();
  const [typedAgent, setActiveAgent] = useState<string | null>(null);
  const activeAgent = typedAgent ?? currentProfile;
  const [selectedDialerId, setSelectedDialerId] = useState<string>('');
  const [dialingMode, setDialingMode] = useState<'manual' | 'preview' | 'progressive' | 'power' | 'predictive'>('preview');
  const [activeCallExternalId, setActiveCallExternalId] = useState('');
  const [activeLead, setActiveLead] = useState<PrioritizedQueueItem | null>(null);
  const [callTimerSec, setCallTimerSec] = useState(0);
  const [inCall, setInCall] = useState(false);

  // Disposition form
  const [callStatus, setCallStatus] = useState<'completed' | 'connected' | 'no-answer' | 'busy' | 'failed'>('completed');
  const [disposition, setDisposition] = useState('Interested');
  const [notes, setNotes] = useState('');
  const [recordingUrl, setRecordingUrl] = useState('');
  const [callbackAt, setCallbackAt] = useState('');
  const [savingCall, setSavingCall] = useState(false);
  const [retryingCallId, setRetryingCallId] = useState<string | null>(null);
  const [endingCall, setEndingCall] = useState(false);

  // Dialer config form
  const [dialerName, setDialerName] = useState('');
  const [provider, setProvider] = useState('custom_rest');
  const [apiEndpoint, setApiEndpoint] = useState('');
  const [callerId, setCallerId] = useState('');

  // Agent roster form
  const [newAgentName, setNewAgentName] = useState('');
  const [newAgentExt, setNewAgentExt] = useState('');
  const [newAgentTarget, setNewAgentTarget] = useState('50');
  const [newAgentAvail, setNewAgentAvail] = useState('online');

  const loadDialerData = useCallback(async () => {
    try {
      const res = await fetch('/api/dialer', { cache: 'no-store' });
      if (!res.ok) return;
      const data = (await res.json()) as {
        dialers?: DialerConfig[];
        agents?: AgentRosterRow[];
        callLogs?: CallLogRow[];
        prioritizedQueue?: PrioritizedQueueItem[];
        agentLeaderboard?: AgentLeaderboardRow[];
      };
      setDialers(data.dialers || []);
      setAgents(data.agents || []);
      setCallLogs(data.callLogs || []);
      setQueue(data.prioritizedQueue || []);
      setLeaderboard(data.agentLeaderboard || []);
      if (data.dialers?.length && !selectedDialerId) {
        setSelectedDialerId(data.dialers[0].id);
      }
      if (data.agents?.length && !agents.length) {
        setActiveAgent(data.agents[0].agent_name);
      }
    } catch {
      // ignore
    }
  }, [selectedDialerId, agents.length]);

  useEffect(() => {
    void loadDialerData();
  }, [loadDialerData]);

  useEffect(() => {
    const hasRecentPendingCall = callLogs.some((call) => {
      const pendingStatus = ['ringing', 'connected', 'ending'].includes(call.call_status || '') ||
        ['awaiting_recording', 'queued', 'scoring'].includes(call.call_intelligence_status || '');
      const ageMs = call.created_at ? Date.now() - new Date(call.created_at).getTime() : 0;
      return pendingStatus && ageMs >= 0 && ageMs < 2 * 60 * 60 * 1000;
    });
    if (!hasRecentPendingCall) return;
    const interval = setInterval(() => void loadDialerData(), 7000);
    return () => clearInterval(interval);
  }, [callLogs, loadDialerData]);

  useEffect(() => {
    if (!inCall) return;
    const id = setInterval(() => setCallTimerSec((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [inCall]);

  const filteredQueue = queue.filter(
    (q) =>
      !selectedProduct ||
      selectedProduct === 'General' ||
      resolveCanonicalProductName(q.lead.product) === resolveCanonicalProductName(selectedProduct)
  );
  const coachingCards = buildTeamCoachingGuide(leaderboard);

  const handleClickToCall = async (item: PrioritizedQueueItem) => {
    setActiveLead(item);
    setCallTimerSec(0);
    setInCall(false);
    setActiveCallExternalId('');
    setNotes('');
    setRecordingUrl('');

    try {
      const res = await fetch('/api/dialer', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'click_to_call',
          dialerConfigId: selectedDialerId || null,
          leadId: item.lead.id,
          agentName: activeAgent,
          customerPhone: item.lead.phone,
          product: item.lead.product,
          dialingMode,
        }),
      });
      const data = (await res.json()) as { mode?: string; telUri?: string; externalCallId?: string; error?: string };
      if (data.externalCallId) setActiveCallExternalId(data.externalCallId);
      if (!res.ok) {
        toast({ variant: 'destructive', title: 'Dialer Error', description: data.error || 'Call failed' });
        setActiveLead(null);
        return;
      }
      if (data.mode === 'dialer_api_connected') {
        setInCall(true);
        toast({ title: 'Dialer Connected', description: `Calling ${item.lead.name} via configured dialer.` });
      } else if (data.mode === 'softphone_handoff' && data.telUri) {
        setInCall(true);
        toast({
          title: 'Softphone / Mobile Handoff',
          description: `Opening your phone app for ${item.lead.name} (${item.lead.phone}). Return here to save the call outcome.`,
        });
        window.location.assign(data.telUri);
      } else {
        toast({ variant: 'destructive', title: 'Dialer Unavailable', description: 'The provider did not confirm a call attempt.' });
        setActiveLead(null);
      }
    } catch {
      setActiveLead(null);
      toast({ variant: 'destructive', title: 'Dialer Unreachable', description: 'No call attempt was confirmed.' });
    }
  };

  const handleRetryCallScoring = async (call: CallLogRow) => {
    if (!call.automation_job_id) {
      toast({ variant: 'destructive', title: 'No scoring job linked', description: 'Re-ingest the recording before retrying this call.' });
      return;
    }
    setRetryingCallId(call.id);
    try {
      const response = await fetch('/api/call-automation', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'retry_job', jobId: call.automation_job_id }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || 'Could not retry call scoring.');
      await loadDialerData();
      toast({
        title: data.status === 'completed' ? 'Call rescored successfully' : 'Scoring retry started',
        description: data.status === 'completed' ? 'The call record now contains the latest transcript and score.' : 'The call record will show the scoring result when processing finishes.',
      });
    } catch (error) {
      toast({ variant: 'destructive', title: 'Scoring retry failed', description: error instanceof Error ? error.message : 'Try again after checking the recording.' });
    } finally {
      setRetryingCallId(null);
    }
  };

  const handleEndCall = async () => {
    if (!activeCallExternalId || !selectedDialerId) {
      toast({
        title: 'End the call on your phone',
        description: 'This is a manual phone handoff. TeleSuite cannot remotely hang up a call without a connected provider call-control API.',
      });
      setInCall(false);
      return;
    }
    setEndingCall(true);
    try {
      const response = await fetch('/api/dialer', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'hangup_call',
          externalCallId: activeCallExternalId,
          dialerConfigId: selectedDialerId,
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || 'The provider did not confirm the hangup request.');
      setInCall(false);
      await loadDialerData();
      toast({
        title: 'Hangup requested',
        description: 'Waiting for the provider terminal callback before marking the call fully ended.',
      });
    } catch (error) {
      toast({
        variant: 'destructive',
        title: 'Could not end provider call',
        description: error instanceof Error ? error.message : 'Check provider connectivity and try again.',
      });
    } finally {
      setEndingCall(false);
    }
  };

  const handleLogDisposition = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeLead) return;
    setSavingCall(true);
    setInCall(false);
    try {
      const res = await fetch('/api/dialer', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'log_call',
          leadId: activeLead.lead.id,
          dialerConfigId: selectedDialerId || null,
          product: activeLead.lead.product,
          agentName: activeAgent,
          customerPhone: activeLead.lead.phone,
          externalCallId: activeCallExternalId || undefined,
          direction: 'outbound',
          callStatus,
          disposition,
          durationSeconds: callTimerSec,
          notes,
          recordingUrl,
          callbackAt: callbackAt ? new Date(callbackAt).toISOString() : null,
        }),
      });
      const data = (await res.json()) as { error?: string; intelligenceStatus?: string; overallScore?: number; queuedJobId?: string | null };
      if (!res.ok) throw new Error(data.error || 'Failed to log call');
      setActiveLead(null);
      setActiveCallExternalId('');
      setCallTimerSec(0);
      setRecordingUrl('');
      await loadDialerData();
      const intelligence = data.intelligenceStatus === 'completed'
        ? 'Recording transcribed and scored; CRM and QA workflow updated.'
        : data.intelligenceStatus === 'failed'
          ? 'Call saved, but AI scoring failed. The record remains available for retry.'
          : data.intelligenceStatus === 'not_scoreable'
            ? 'Call saved. No connected recording was available to score.'
            : 'Call saved. Intelligence will run when a recording is attached.';
      toast({
        title: data.intelligenceStatus === 'completed' ? 'Call Scored & CRM Synced' : 'Call Logged & CRM Synced',
        description: `${intelligence}${typeof data.overallScore === 'number' ? ` Score: ${data.overallScore}/5.` : ''}`,
      });
    } catch (err) {
      toast({
        variant: 'destructive',
        title: 'Save Failed',
        description: err instanceof Error ? err.message : 'Unable to save disposition',
      });
    } finally {
      setSavingCall(false);
    }
  };

  const handleSaveDialer = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/dialer', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'save_dialer',
        name: dialerName,
        provider,
        apiEndpoint,
        callerId,
      }),
    });
    if (res.ok) {
      setDialerName('');
      setApiEndpoint('');
      setCallerId('');
      await loadDialerData();
      toast({ title: 'Dialer Connector Saved' });
    }
  };

  const handleSaveAgent = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/dialer', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'upsert_agent',
        agentName: newAgentName,
        extension: newAgentExt,
        availability: newAgentAvail,
        dailyCallTarget: Number(newAgentTarget) || 50,
      }),
    });
    if (res.ok) {
      setNewAgentName('');
      setNewAgentExt('');
      await loadDialerData();
      toast({ title: 'Agent Roster Updated' });
    }
  };

  const formatTimer = (sec: number) =>
    `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;

  return (
    <div className="flex flex-col h-full">
      <PageHeader title="Dialer Portal & Agent Desktop" />
      <main className="flex-1 overflow-y-auto p-4 md:p-6 space-y-5">
        <div className="rounded-xl border border-border/80 bg-card p-4 shadow-2xs flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="space-y-1 max-w-2xl">
            <p className="text-sm font-semibold text-foreground flex items-center gap-2">
              <Headset className="h-4 w-4 text-primary shrink-0" />
              Active Calling Desk
            </p>
            <p className="text-xs text-muted-foreground leading-relaxed">
              Preview, progressive, power, and predictive campaign modes with CRM screen-pop, consent-safe calling, recording-linked QA, and agent coaching. Automatic modes require a connected provider adapter.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 shrink-0">
            <div className="space-y-1">
              <Label className="text-xs font-medium text-muted-foreground">Active Agent</Label>
              <Input
                value={activeAgent}
                onChange={(e) => setActiveAgent(e.target.value)}
                className="h-9 w-full sm:w-36 text-xs"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs font-medium text-muted-foreground">Dialing Mode</Label>
              <Select value={dialingMode} onValueChange={(value) => setDialingMode(value as typeof dialingMode)}>
                <SelectTrigger className="h-9 w-full sm:w-36 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="manual">Manual</SelectItem>
                  <SelectItem value="preview">Preview</SelectItem>
                  <SelectItem value="progressive">Progressive</SelectItem>
                  <SelectItem value="power">Power</SelectItem>
                  <SelectItem value="predictive">Predictive</SelectItem>
                </SelectContent>
              </Select>
              {['progressive', 'power', 'predictive'].includes(dialingMode) && (
                <p className="max-w-44 text-[10px] leading-tight text-muted-foreground">
                  Requires a connected provider adapter.
                </p>
              )}
            </div>
            <div className="space-y-1">
              <Label className="text-xs font-medium text-muted-foreground">Connected Dialer</Label>
              <Select value={selectedDialerId} onValueChange={setSelectedDialerId}>
                <SelectTrigger className="h-9 w-full sm:w-44 text-xs">
                  <SelectValue placeholder="Softphone / Manual" />
                </SelectTrigger>
                <SelectContent>
                  {dialers.map((d) => (
                    <SelectItem key={d.id} value={d.id}>
                      {d.name} ({d.provider})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        </div>

        <Tabs defaultValue="queue" className="space-y-4">
          <TabsList>
            <TabsTrigger value="queue">Dial Queue &amp; Copilot</TabsTrigger>
            <TabsTrigger value="offers">Offers &amp; Plans</TabsTrigger>
            <TabsTrigger value="agents">Agent Syncup &amp; Coaching</TabsTrigger>
            <TabsTrigger value="logs">Call History ({callLogs.length})</TabsTrigger>
            <TabsTrigger value="setup">Dialer &amp; Roster Setup</TabsTrigger>
          </TabsList>

          <TabsContent value="queue" className="space-y-6">
            <LiveAgentAssistPanel
              product={activeLead?.lead.product || selectedProduct || 'ET'}
              productDisplayName={
                getProductByName(activeLead?.lead.product || selectedProduct || 'ET')
                  ?.displayName ||
                activeProductObj?.displayName ||
                'ET (ET Prime)'
              }
              customerName={activeLead?.lead.name}
              customerCohort={
                typeof activeLead?.lead.details?.cohort === 'string'
                  ? activeLead.lead.details.cohort
                  : undefined
              }
              companyName={
                typeof activeLead?.lead.details?.company === 'string'
                  ? activeLead.lead.details.company
                  : undefined
              }
              onApplyWrapUp={({ disposition: suggestedDisp, notes: suggestedNotes }) => {
                if (DISPOSITIONS.includes(suggestedDisp)) {
                  setDisposition(suggestedDisp);
                }
                setNotes(suggestedNotes);
              }}
            />

            <div className="grid gap-6 lg:grid-cols-5">
            <Card className="lg:col-span-3">
              <CardHeader>
                <CardTitle>Prioritized Call Queue ({filteredQueue.length})</CardTitle>
                <CardDescription>
                  Ranked by Lead Intelligence score, payment/renewal urgency, and consent status.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-2 max-h-[540px] overflow-y-auto">
                {filteredQueue.length === 0 ? (
                  <p className="text-sm text-muted-foreground py-8 text-center">
                    No consented active leads in queue for this product. Add leads in Revenue CRM.
                  </p>
                ) : (
                  filteredQueue.map((item) => (
                    <div
                      key={item.lead.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3 hover:bg-muted/30"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-sm">{item.lead.name}</span>
                          <Badge
                            variant={
                              item.intelligence.tier === 'Hot'
                                ? 'destructive'
                                : item.intelligence.tier === 'Warm'
                                  ? 'default'
                                  : 'secondary'
                            }
                          >
                            {item.intelligence.score}/100 · {item.intelligence.tier}
                          </Badge>
                          <Badge variant="outline">{item.intelligence.recommendedQueue}</Badge>
                        </div>
                        <p className="text-xs text-muted-foreground">
                          {item.lead.phone} · {item.lead.product} · {item.intelligence.nextBestAction}
                        </p>
                      </div>
                      <Button size="sm" onClick={() => void handleClickToCall(item)}>
                        <PhoneCall className="mr-1.5 h-3.5 w-3.5" /> Dial
                      </Button>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>

            <Card className="lg:col-span-2">
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle className="flex items-center gap-2">
                    <Clock className="h-5 w-5 text-primary" /> Live Call & Wrap-Up
                  </CardTitle>
                  <Badge variant={inCall ? 'destructive' : 'outline'} className="font-mono">
                    {formatTimer(callTimerSec)}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent>
                {activeLead ? (
                  <form onSubmit={(e) => void handleLogDisposition(e)} className="space-y-4">
                    <div className="rounded-md bg-muted/40 p-3 text-xs space-y-1">
                      <p className="font-semibold text-sm">{activeLead.lead.name}</p>
                      <p>{activeLead.lead.phone} · {activeLead.lead.product}</p>
                      <p className="text-primary flex items-center gap-1">
                        <Sparkles className="h-3.5 w-3.5" /> {activeLead.intelligence.nextBestAction}
                      </p>
                    </div>

                    {inCall && (
                      <Button
                        type="button"
                        variant="destructive"
                        size="sm"
                        className="w-full"
                        onClick={() => void handleEndCall()} disabled={endingCall}
                      >
                        <PhoneOff className="mr-1.5 h-4 w-4" /> {endingCall ? 'Ending Call…' : 'End Call & Enter Wrap-Up'}
                      </Button>
                    )}

                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="space-y-1">
                        <Label className="text-xs">Call Status</Label>
                        <Select
                          value={callStatus}
                          onValueChange={(v) => setCallStatus(v as typeof callStatus)}
                        >
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="completed">Completed</SelectItem>
                            <SelectItem value="connected">Connected</SelectItem>
                            <SelectItem value="no-answer">No Answer</SelectItem>
                            <SelectItem value="busy">Busy</SelectItem>
                            <SelectItem value="failed">Failed</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs">Disposition</Label>
                        <Select value={disposition} onValueChange={setDisposition}>
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {DISPOSITIONS.map((d) => (
                              <SelectItem key={d} value={d}>
                                {d}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <Label className="text-xs">Schedule Callback (Optional)</Label>
                      <Input
                        type="datetime-local"
                        value={callbackAt}
                        onChange={(e) => setCallbackAt(e.target.value)}
                      />
                    </div>

                    <div className="space-y-1">
                      <Label className="text-xs">Recording URL (optional)</Label>
                      <Input
                        type="url"
                        maxLength={2048}
                        value={recordingUrl}
                        onChange={(e) => setRecordingUrl(e.target.value)}
                        placeholder="Paste the dialer recording's secure HTTPS URL to trigger transcription and scoring"
                      />
                      <p className="text-xs text-muted-foreground">If your dialer sends recordings by webhook, this field can remain blank; the recording event will attach automatically.</p>
                    </div>

                    <div className="space-y-1">
                      <Label className="text-xs">Call Notes & Commitments</Label>
                      <Textarea
                        rows={3}
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        placeholder="Summarize customer requirements, objections, or next steps..."
                      />
                    </div>

                    <Button type="submit" disabled={savingCall} className="w-full">
                      <CheckCircle2 className="mr-1.5 h-4 w-4" />
                      {savingCall ? 'Syncing to CRM...' : 'Save Disposition & Sync CRM'}
                    </Button>
                  </form>
                ) : (
                  <p className="text-sm text-muted-foreground py-12 text-center">
                    Click <strong>Dial</strong> on any lead in the prioritized queue to start a call and log disposition.
                  </p>
                )}
              </CardContent>
            </Card>
            </div>
          </TabsContent>

          <TabsContent value="offers">
            <OffersSchemesManager />
          </TabsContent>

          <TabsContent value="agents" className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <BarChart3 className="h-5 w-5 text-primary" /> Agent-Wise Calling & Quality Syncup
                </CardTitle>
                <CardDescription>
                  Live aggregation across dialer call logs and AI-scored call recordings.
                </CardDescription>
              </CardHeader>
              <CardContent className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Agent</TableHead>
                      <TableHead>Calls</TableHead>
                      <TableHead>Connected</TableHead>
                      <TableHead>Connect Rate</TableHead>
                      <TableHead>Avg Talk Time</TableHead>
                      <TableHead>Sales Closed</TableHead>
                      <TableHead>Follow-ups</TableHead>
                      <TableHead>Avg AI Score</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {leaderboard.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={8} className="text-center text-muted-foreground">
                          No agent call activity recorded yet.
                        </TableCell>
                      </TableRow>
                    ) : (
                      leaderboard.map((row) => (
                        <TableRow key={row.agentName}>
                          <TableCell className="font-medium">{row.agentName}</TableCell>
                          <TableCell>{row.totalCalls}</TableCell>
                          <TableCell>{row.connectedCalls}</TableCell>
                          <TableCell>{row.connectRatePct}%</TableCell>
                          <TableCell>{formatTimer(row.avgDurationSeconds)}</TableCell>
                          <TableCell>{row.salesClosed}</TableCell>
                          <TableCell>{row.followUps}</TableCell>
                          <TableCell>
                            {row.avgAiScore !== null ? `${row.avgAiScore}/5` : '—'}
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Sparkles className="h-5 w-5 text-primary" /> AI Calling Team Efficiency & Coaching Guide
                </CardTitle>
                <CardDescription>
                  Automated agent-level diagnostics and script/rebuttal improvement actions computed from dialer connectivity, handle duration, conversions, and AI QA scores.
                </CardDescription>
              </CardHeader>
              <CardContent className="grid gap-4 md:grid-cols-2">
                {coachingCards.length === 0 ? (
                  <p className="text-sm text-muted-foreground col-span-2">
                    Log dialer calls or ingest scored recordings to generate individualized agent efficiency coaching cards.
                  </p>
                ) : (
                  coachingCards.map((card) => (
                    <div key={card.agentName} className="rounded-lg border p-4 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-sm">{card.agentName}</span>
                        <div className="flex items-center gap-1.5">
                          <Badge variant="outline" className="text-[11px]">
                            Conv: {card.conversionRatePct}%
                          </Badge>
                          <Badge
                            variant={
                              card.efficiencyTier === 'Top Performer'
                                ? 'default'
                                : card.efficiencyTier === 'Needs Coaching'
                                  ? 'destructive'
                                  : 'secondary'
                            }
                            className="text-[11px]"
                          >
                            {card.efficiencyTier}
                          </Badge>
                        </div>
                      </div>
                      <p className="text-xs font-medium text-primary">
                        Primary Focus: {card.primaryFocus}
                      </p>
                      <ul className="list-disc pl-4 space-y-1 text-xs text-muted-foreground">
                        {card.actionableSuggestions.map((s, idx) => (
                          <li key={idx}>{s}</li>
                        ))}
                      </ul>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="logs">
            <Card>
              <CardHeader>
                <CardTitle>Recent Dialer Call Logs</CardTitle>
              </CardHeader>
              <CardContent className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Agent</TableHead>
                      <TableHead>Phone</TableHead>
                      <TableHead>Product</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Disposition</TableHead>
                      <TableHead>AI Intelligence</TableHead>
                      <TableHead>Follow-up Draft</TableHead>
                      <TableHead>Duration</TableHead>
                      <TableHead>Notes</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {callLogs.map((c) => (
                      <TableRow key={c.id}>
                        <TableCell className="text-xs font-medium">{c.agent_name}</TableCell>
                        <TableCell className="text-xs">{c.customer_phone}</TableCell>
                        <TableCell className="text-xs">{c.product}</TableCell>
                        <TableCell className="text-xs">{c.call_status}</TableCell>
                        <TableCell className="text-xs">{c.disposition}</TableCell>
                        <TableCell className="text-xs">
                          <div className="flex items-center gap-2">
                            <span>{c.call_intelligence_status === 'completed' ? `Scored${typeof c.overall_score === 'number' ? ` · ${c.overall_score}/5` : ''}` : c.call_intelligence_status === 'failed' ? 'Scoring failed' : c.call_intelligence_status === 'not_scoreable' ? 'Not scoreable' : c.call_intelligence_status === 'scoring' ? 'Scoring…' : 'Awaiting recording'}</span>
                            {c.call_intelligence_status === 'failed' && c.automation_job_id && (
                              <Button type="button" size="sm" variant="outline" className="h-6 px-2 text-[10px]" disabled={retryingCallId === c.id} onClick={() => handleRetryCallScoring(c)}>
                                {retryingCallId === c.id ? 'Retrying…' : 'Retry'}
                              </Button>
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="text-xs" title={c.engagement_draft_error || ''}>
                          {c.engagement_draft_id ? <a href="/engagement-studio" className="text-primary underline">Review draft</a>
                            : c.engagement_draft_status === 'generating' ? 'Generating…'
                            : c.engagement_draft_status === 'failed' ? 'Draft failed'
                            : c.engagement_draft_status === 'skipped_consent' ? 'Consent blocked'
                            : c.engagement_draft_status === 'skipped_no_lead' ? 'No CRM match'
                            : c.engagement_draft_status === 'not_needed' ? 'Not needed' : '—'}
                        </TableCell>
                        <TableCell className="text-xs">{formatTimer(c.duration_seconds)}</TableCell>
                        <TableCell className="text-xs max-w-xs truncate">{c.notes || c.call_intelligence_error || '—'}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="setup" className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Settings className="h-5 w-5 text-primary" /> Connect Cloud Dialer
                </CardTitle>
                <CardDescription>
                  Configure Exotel, Knowlarity, Ozonetel, Tata Tele, Ameyo, Twilio, or Custom REST Dialer.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={(e) => void handleSaveDialer(e)} className="space-y-3">
                  <div className="space-y-1">
                    <Label>Dialer Connection Name</Label>
                    <Input
                      required
                      value={dialerName}
                      onChange={(e) => setDialerName(e.target.value)}
                      placeholder="e.g., Primary Sales Dialer"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label>Provider</Label>
                    <Select value={provider} onValueChange={(value) => { setProvider(value); if (value === 'exotel') setApiEndpoint(''); }}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="exotel">Exotel</SelectItem>
                        <SelectItem value="knowlarity">Knowlarity</SelectItem>
                        <SelectItem value="ozonetel">Ozonetel</SelectItem>
                        <SelectItem value="tatatele">Tata Tele</SelectItem>
                        <SelectItem value="ameyo">Ameyo</SelectItem>
                        <SelectItem value="twilio">Twilio</SelectItem>
                        <SelectItem value="custom_rest">Custom REST / Webhook</SelectItem>
                      </SelectContent>
                    </Select>
                    <p className="text-[10px] leading-tight text-muted-foreground">
                      Exotel has a native server-side adapter. Other listed providers currently use the allow-listed Custom REST adapter contract.
                    </p>
                  </div>
                  <div className="space-y-1">
                    <Label>Click-to-Call API Endpoint URL</Label>
                    <Input
                      value={apiEndpoint}
                      onChange={(e) => setApiEndpoint(e.target.value)}
                      placeholder={provider === 'exotel' ? 'Leave blank for native Exotel adapter' : 'https://...'}
                      disabled={provider === 'exotel'}
                    />
                    <p className="text-[10px] leading-tight text-muted-foreground">
                      {provider === 'exotel' ? 'Configure EXOTEL_* credentials and EXOTEL_FLOW_URL as server secrets.' : 'Custom endpoint must use HTTPS and its hostname must be allow-listed in DIALER_ALLOWED_HOSTS.'}
                    </p>
                  </div>
                  <div className="space-y-1">
                    <Label>Caller ID / DID</Label>
                    <Input
                      value={callerId}
                      onChange={(e) => setCallerId(e.target.value)}
                      placeholder="+91..."
                    />
                  </div>
                  <Button type="submit" className="w-full">
                    Save Dialer Connection
                  </Button>
                </form>
                {dialers.length > 0 && (
                  <div className="mt-4 space-y-2 border-t pt-3">
                    <p className="text-xs font-semibold">Connected Dialer CDR Webhooks</p>
                    {dialers.map((d) => {
                      const webhookUrl = typeof window !== 'undefined'
                        ? `${window.location.origin}/api/dialer/webhook?dialerId=${d.id}`
                        : `/api/dialer/webhook?dialerId=${d.id}`;
                      return (
                        <div key={d.id} className="rounded border p-2 text-xs space-y-1">
                          <div className="flex items-center justify-between">
                            <span className="font-medium">{d.name} ({d.provider})</span>
                            <Badge variant="outline">
                              {d.last_heartbeat_at ? 'Synced' : 'Awaiting CDR'}
                            </Badge>
                          </div>
                          <p className="font-mono text-[11px] break-all text-muted-foreground">{webhookUrl}</p>
                          {d.webhook_secret && (
                            <p className="font-mono text-[11px] text-muted-foreground">Secret (x-webhook-secret): {d.webhook_secret}</p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Users className="h-5 w-5 text-primary" /> Agent Roster & Availability
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <form onSubmit={(e) => void handleSaveAgent(e)} className="grid gap-3 sm:grid-cols-2">
                  <Input
                    required
                    placeholder="Agent Name"
                    value={newAgentName}
                    onChange={(e) => setNewAgentName(e.target.value)}
                  />
                  <Input
                    placeholder="Extension / Phone"
                    value={newAgentExt}
                    onChange={(e) => setNewAgentExt(e.target.value)}
                  />
                  <Select value={newAgentAvail} onValueChange={setNewAgentAvail}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="online">Online</SelectItem>
                      <SelectItem value="on-call">On Call</SelectItem>
                      <SelectItem value="wrap-up">Wrap-Up</SelectItem>
                      <SelectItem value="break">Break</SelectItem>
                      <SelectItem value="offline">Offline</SelectItem>
                    </SelectContent>
                  </Select>
                  <Input
                    type="number"
                    placeholder="Daily Call Target"
                    value={newAgentTarget}
                    onChange={(e) => setNewAgentTarget(e.target.value)}
                  />
                  <Button type="submit" className="sm:col-span-2">
                    Add / Update Agent
                  </Button>
                </form>

                <div className="space-y-2">
                  {agents.map((a) => (
                    <div key={a.id} className="flex items-center justify-between rounded border p-2 text-xs">
                      <span className="font-medium">
                        {a.agent_name} {a.extension ? `(Ext ${a.extension})` : ''}
                      </span>
                      <div className="flex items-center gap-2">
                        <Badge variant="outline">{a.availability}</Badge>
                        <span className="text-muted-foreground">Target: {a.daily_call_target}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </main>
    </div>
  );
}
