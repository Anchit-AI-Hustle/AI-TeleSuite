"use client";

import React, { useState, useEffect, useCallback } from 'react';
import { PageHeader } from '@/components/layout/page-header';
import { useProductContext } from '@/hooks/useProductContext';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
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
  FolderSync,
  PhoneIncoming,
  Play,
  RefreshCw,
  Trash2,
  Copy,
  CheckCircle,
  AlertTriangle,
  Loader2,
  Webhook,
} from 'lucide-react';

interface IngestionSource {
  id: string;
  name: string;
  source_type: 'google_drive' | 'dialer_feed' | 'webhook';
  source_url: string;
  folder_id: string;
  product: string;
  auto_transcribe: boolean;
  auto_score: boolean;
  auto_create_task: boolean;
  webhook_secret: string;
  status: string;
  last_synced_at: string | null;
  last_call_at: string | null;
  last_error: string;
}

interface AutomationJob {
  id: string;
  file_name: string;
  audio_url: string;
  caller_phone: string;
  agent_name: string;
  product: string;
  status: string;
  matched_lead_id: string | null;
  overall_score: number | null;
  call_categorisation: string;
  disposition: string;
  conversion_readiness: string;
  error_message: string;
  created_at: string;
}

export function CallAutomationView() {
  const { selectedProduct, availableProducts } = useProductContext();
  const { toast } = useToast();

  const [sources, setSources] = useState<IngestionSource[]>([]);
  const [jobs, setJobs] = useState<AutomationJob[]>([]);
  const [loading, setLoading] = useState(false);
  const [syncingId, setSyncingId] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [sourceType, setSourceType] = useState<'google_drive' | 'dialer_feed' | 'webhook'>('google_drive');
  const [sourceUrl, setSourceUrl] = useState('');
  const [product, setProduct] = useState(selectedProduct || 'ET');
  const [autoScore, setAutoScore] = useState(true);
  const [autoCreateTask, setAutoCreateTask] = useState(true);

  const [testFileName, setTestFileName] = useState('');
  const [testAudioUrl, setTestAudioUrl] = useState('');
  const [testPhone, setTestPhone] = useState('');
  const [testAgent, setTestAgent] = useState('');
  const [ingesting, setIngesting] = useState(false);

  useEffect(() => {
    if (selectedProduct) setProduct(selectedProduct);
  }, [selectedProduct]);

  const loadData = useCallback(async () => {
    try {
      const res = await fetch('/api/call-automation', { cache: 'no-store' });
      if (!res.ok) return;
      const data = (await res.json()) as { sources?: IngestionSource[]; jobs?: AutomationJob[] };
      if (data.sources) setSources(data.sources);
      if (data.jobs) setJobs(data.jobs);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleCreateSource = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await fetch('/api/call-automation', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'create_source',
          name,
          sourceType,
          sourceUrl,
          product,
          autoTranscribe: true,
          autoScore,
          autoCreateTask,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to link source');
      setName('');
      setSourceUrl('');
      await loadData();
      toast({ title: 'Source Linked', description: 'Drive folder or dialer trigger is now active.' });
    } catch (err) {
      toast({
        variant: 'destructive',
        title: 'Failed to Link Source',
        description: err instanceof Error ? err.message : 'Error creating source',
      });
    } finally {
      setLoading(false);
    }
  };

  const handleSyncSource = async (sourceId: string) => {
    setSyncingId(sourceId);
    try {
      const res = await fetch('/api/call-automation', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'sync_source', sourceId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Sync failed');
      await loadData();
      toast({
        variant: data.failedCount ? 'destructive' : 'default',
        title: data.remainingCount ? 'Batch synced, more to do' : 'Sync Complete',
        description: [
          `Discovered ${data.discoveredCount} file(s), processed ${data.processedCount}, skipped ${data.skippedDuplicates} duplicate(s).`,
          data.failedCount ? `${data.failedCount} failed; open them below to retry.` : '',
          data.remainingCount ? `${data.remainingCount} still waiting: press Sync again.` : '',
        ]
          .filter(Boolean)
          .join(' '),
      });
    } catch (err) {
      toast({
        variant: 'destructive',
        title: 'Sync Error',
        description: err instanceof Error ? err.message : 'Sync failed',
      });
      await loadData();
    } finally {
      setSyncingId(null);
    }
  };

  const handleDeleteSource = async (id: string) => {
    const res = await fetch('/api/call-automation', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id }),
    });
    if (res.ok) {
      await loadData();
      toast({ title: 'Source Removed' });
    }
  };

  const handleDirectIngest = async (e: React.FormEvent) => {
    e.preventDefault();
    setIngesting(true);
    try {
      const res = await fetch('/api/call-automation', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'ingest_and_score',
          product,
          fileName: testFileName,
          audioUrl: testAudioUrl,
          callerPhone: testPhone,
          agentName: testAgent,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Ingestion failed');
      setTestFileName('');
      setTestAudioUrl('');
      setTestPhone('');
      await loadData();
      toast({
        title: data.status === 'completed' ? 'Call Scored & Synced to CRM' : 'Job Recorded',
        description:
          data.status === 'completed'
            ? `Score: ${data.overallScore}/5 · Disposition: ${data.disposition}`
            : data.error || 'Queued',
      });
    } catch (err) {
      toast({
        variant: 'destructive',
        title: 'Ingestion Failed',
        description: err instanceof Error ? err.message : 'Unable to process recording',
      });
    } finally {
      setIngesting(false);
    }
  };

  const copyWebhookEndpoint = (src: IngestionSource) => {
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    const webhookUrl = `${origin}/api/call-automation/webhook?sourceId=${src.id}&secret=${src.webhook_secret}`;
    void navigator.clipboard.writeText(webhookUrl);
    toast({
      title: 'Webhook Trigger URL Copied',
      description: 'POST recording metadata JSON to this URL whenever a new call arrives.',
    });
  };

  return (
    <div className="flex flex-col h-full">
      <PageHeader title="Automated Call Ingestion & Scoring" />
      <main className="flex-1 overflow-y-auto p-4 md:p-6 space-y-6">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <FolderSync className="h-6 w-6 text-primary" />
            Drive & Dialer Call Automation Pipeline
          </h1>
          <p className="text-sm text-muted-foreground">
            Link a Google Drive folder or Dialer feed URL. Incoming recordings are automatically deduplicated, matched to CRM leads, transcribed, scored, and converted into follow-up tasks.
          </p>
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Webhook className="h-5 w-5 text-primary" /> Link Drive Folder or Dialer URL
              </CardTitle>
              <CardDescription>
                Configure an automated trigger source per product vertical.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleCreateSource} className="space-y-4">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label>Source Name</Label>
                    <Input
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="e.g., ET Prime Dialer Recordings"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Product Vertical</Label>
                    <Select value={product} onValueChange={setProduct}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {availableProducts.map((p) => (
                          <SelectItem key={p.name} value={p.name}>
                            {p.displayName}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label>Source Type</Label>
                  <Select
                    value={sourceType}
                    onValueChange={(v) => setSourceType(v as typeof sourceType)}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="google_drive">Google Drive Folder (URL / ID)</SelectItem>
                      <SelectItem value="dialer_feed">Dialer JSON Feed URL</SelectItem>
                      <SelectItem value="webhook">Push Webhook (Dialer / Automation)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {sourceType !== 'webhook' && (
                  <div className="space-y-1.5">
                    <Label>
                      {sourceType === 'google_drive'
                        ? 'Google Drive Folder URL or Folder ID'
                        : 'Dialer Recording Feed URL'}
                    </Label>
                    <Input
                      required
                      value={sourceUrl}
                      onChange={(e) => setSourceUrl(e.target.value)}
                      placeholder={
                        sourceType === 'google_drive'
                          ? 'Paste Google Drive folder URL or ID'
                          : 'Paste Dialer JSON feed URL'
                      }
                    />
                  </div>
                )}

                <div className="flex flex-wrap gap-6 pt-1">
                  <label className="flex items-center gap-2 text-sm">
                    <Switch checked={autoScore} onCheckedChange={setAutoScore} />
                    Auto-Transcribe & Score
                  </label>
                  <label className="flex items-center gap-2 text-sm">
                    <Switch checked={autoCreateTask} onCheckedChange={setAutoCreateTask} />
                    Auto-Create CRM Follow-up Tasks
                  </label>
                </div>

                <Button type="submit" disabled={loading} className="w-full">
                  {loading ? 'Linking...' : 'Save & Activate Automation Source'}
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <PhoneIncoming className="h-5 w-5 text-primary" /> Direct Recording URL Trigger
              </CardTitle>
              <CardDescription>
                Immediately ingest, match to CRM by phone, transcribe, score, and create tasks for a recording URL.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleDirectIngest} className="space-y-4">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label>Recording File Name</Label>
                    <Input
                      required
                      value={testFileName}
                      onChange={(e) => setTestFileName(e.target.value)}
                      placeholder="call_recording.mp3"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Caller Mobile (for CRM Match)</Label>
                    <Input
                      value={testPhone}
                      onChange={(e) => setTestPhone(e.target.value)}
                      placeholder="10-digit mobile or +91"
                    />
                  </div>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label>Audio URL</Label>
                    <Input
                      required
                      type="url"
                      value={testAudioUrl}
                      onChange={(e) => setTestAudioUrl(e.target.value)}
                      placeholder="Paste public audio URL"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Agent Name (Optional)</Label>
                    <Input
                      value={testAgent}
                      onChange={(e) => setTestAgent(e.target.value)}
                      placeholder="Agent name"
                    />
                  </div>
                </div>
                <Button type="submit" disabled={ingesting} className="w-full" variant="secondary">
                  {ingesting ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Processing & Scoring...
                    </>
                  ) : (
                    <>
                      <Play className="mr-2 h-4 w-4" /> Run End-to-End Pipeline
                    </>
                  )}
                </Button>
              </form>
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Linked Automation Sources ({sources.length})</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {sources.length === 0 ? (
              <p className="text-sm text-muted-foreground">No Drive folders or dialer feeds linked yet.</p>
            ) : (
              sources.map((src) => (
                <div
                  key={src.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-sm">{src.name}</span>
                      <Badge variant="outline">{src.product}</Badge>
                      <Badge variant="secondary">{src.source_type}</Badge>
                    </div>
                    <p className="text-xs text-muted-foreground break-all">
                      {src.source_url || `Webhook ID: ${src.id}`}
                    </p>
                    {src.last_error && (
                      <p className="text-xs text-destructive flex items-center gap-1">
                        <AlertTriangle className="h-3.5 w-3.5" /> {src.last_error}
                      </p>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {src.source_type !== 'webhook' && (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={syncingId === src.id}
                        onClick={() => void handleSyncSource(src.id)}
                      >
                        <RefreshCw
                          className={`mr-1.5 h-3.5 w-3.5 ${syncingId === src.id ? 'animate-spin' : ''}`}
                        />
                        Sync Now
                      </Button>
                    )}
                    <Button size="sm" variant="outline" onClick={() => copyWebhookEndpoint(src)}>
                      <Copy className="mr-1.5 h-3.5 w-3.5" /> Copy Webhook URL
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="text-destructive"
                      onClick={() => void handleDeleteSource(src.id)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Automated Call Scoring Queue ({jobs.length})</CardTitle>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Recording</TableHead>
                  <TableHead>Product</TableHead>
                  <TableHead>Caller</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Score</TableHead>
                  <TableHead>Disposition</TableHead>
                  <TableHead>CRM Link</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {jobs.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} className="text-center text-muted-foreground">
                      No automated call jobs yet.
                    </TableCell>
                  </TableRow>
                ) : (
                  jobs.map((job) => (
                    <TableRow key={job.id}>
                      <TableCell className="font-medium text-xs">{job.file_name}</TableCell>
                      <TableCell className="text-xs">{job.product}</TableCell>
                      <TableCell className="text-xs">{job.caller_phone || '—'}</TableCell>
                      <TableCell>
                        <Badge
                          variant={
                            job.status === 'completed'
                              ? 'default'
                              : job.status === 'failed'
                                ? 'destructive'
                                : 'secondary'
                          }
                        >
                          {job.status}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-xs">
                        {job.overall_score !== null ? `${job.overall_score}/5` : '—'}
                      </TableCell>
                      <TableCell className="text-xs">{job.disposition || job.error_message || '—'}</TableCell>
                      <TableCell className="text-xs">
                        {job.matched_lead_id ? (
                          <span className="inline-flex items-center gap-1 text-green-700">
                            <CheckCircle className="h-3.5 w-3.5" /> Matched
                          </span>
                        ) : (
                          'Unmatched'
                        )}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
