"use client";

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useProductContext } from '@/hooks/useProductContext';
import { normalizeCrmPhone } from '@/lib/crm-phone';
import {
  scoreLeadPriority,
  type CrmLeadRecord,
  type DataQualityAnomaly,
} from '@/lib/crm/intelligence';
import { getCrossSellRecommendations } from '@/lib/products/catalog';
import { PageHeader } from '@/components/layout/page-header';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useToast } from '@/hooks/use-toast';
import {
  AlertTriangle,
  Bell,
  Building2,
  CheckCircle2,
  Mail,
  MessageSquare,
  Plus,
  RefreshCw,
  Sparkles,
  Upload,
  UserCheck,
} from 'lucide-react';

const emptyDetails = {
  profession: '',
  designation: '',
  company: '',
  industry: '',
  department: '',
  seniority: '',
  companySize: '',
  state: '',
  country: '',
  pinCode: '',
  alternatePhone: '',
  preferredChannel: '',
  preferredTime: '',
  customerType: '',
  subscriptionStatus: '',
  subscriptionId: '',
  renewalDate: '',
  interests: '',
  requirements: '',
  objections: '',
  referralSource: '',
  assignedAgent: '',
  accountName: '',
  decisionRole: '',
  website: '',
  customerSince: '',
  email: '',
  city: '',
  language: '',
  cohort: '',
  plan: '',
  externalId: '',
  followUpAt: '',
};

const stages = ['new', 'contacted', 'qualified', 'follow-up', 'won', 'lost', 'opted-out'] as const;

type Lead = CrmLeadRecord & { details?: Partial<typeof emptyDetails> };

interface AlertConfig {
  email_recipients: string[];
  whatsapp_recipients: string[];
  stagnation_hours: number;
  alert_on_wrong_leads: boolean;
  alert_on_missing_fields: boolean;
  alert_on_dialer_stagnation: boolean;
  alert_on_ingestion_failure: boolean;
}

interface DispatchResult {
  channel: 'email' | 'whatsapp';
  recipient: string;
  status: string;
  detail: string;
  handoffUrl?: string;
}

export function RevenueCrmWorkspace() {
  const { availableProducts, selectedProduct } = useProductContext();
  const { toast } = useToast();
  const product = selectedProduct || availableProducts[0]?.name || 'ET';

  const [leads, setLeads] = useState<Lead[]>([]);
  const [accounts, setAccounts] = useState<Array<Record<string, unknown>>>([]);
  const [opportunities, setOpportunities] = useState<Array<Record<string, unknown>>>([]);
  const [subscriptions, setSubscriptions] = useState<Array<Record<string, unknown>>>([]);
  const [tasks, setTasks] = useState<Array<Record<string, unknown>>>([]);
  const [events, setEvents] = useState<Array<Record<string, unknown>>>([]);

  const [anomalies, setAnomalies] = useState<DataQualityAnomaly[]>([]);
  const [emailRecipientsText, setEmailRecipientsText] = useState('');
  const [whatsappRecipientsText, setWhatsappRecipientsText] = useState('');
  const [stagnationHours, setStagnationHours] = useState('24');
  const [dispatchResults, setDispatchResults] = useState<DispatchResult[]>([]);

  const [search, setSearch] = useState('');
  const [filterStage, setFilterStage] = useState('');
  const [viewMode, setViewMode] = useState<'list' | 'kanban'>('list');
  const [selectedLead360, setSelectedLead360] = useState<Lead | null>(null);

  // Lead editor state
  const [activeTab, setActiveTab] = useState('pipeline');
  const [editing, setEditing] = useState<Lead | null>(null);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [source, setSource] = useState('Assisted buying');
  const [consent, setConsent] = useState(false);
  const [evidence, setEvidence] = useState('');
  const [notes, setNotes] = useState('');
  const [details, setDetails] = useState(emptyDetails);
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');

  // Quick Task / Opportunity / Account forms
  const [taskTitle, setTaskTitle] = useState('');
  const [taskPriority, setTaskPriority] = useState<'high' | 'medium' | 'low'>('medium');
  const [oppTitle, setOppTitle] = useState('');
  const [oppValue, setOppValue] = useState('0');
  const [oppCrossSell, setOppCrossSell] = useState(false);
  const [csvText, setCsvText] = useState('');

  const [leadsLoading, setLeadsLoading] = useState(true);
  const [sectionErrors, setSectionErrors] = useState<Record<string,string>>({});
  const [sectionLoading, setSectionLoading] = useState<Record<string,boolean>>({});
  const loadSection = useCallback(async (section: 'leads' | 'details' | 'alerts') => {
    setSectionLoading(old => ({...old,[section]:true}));
    if (section === 'leads') setLeadsLoading(true);
    try {
      const path = section === 'leads' ? '/api/revenue-crm' : section === 'details' ? '/api/crm-360?includeMetrics=false' : '/api/crm-alerts';
      const response = await fetch(path, {cache:'no-store',signal:AbortSignal.timeout(20000)});
      if (!response.ok) throw new Error(`Unable to load ${section} (HTTP ${response.status}). Use Refresh to retry.`);
      const data = await response.json();
      if (section === 'leads') {
        setLeads(data.leads || []);
        setSelectedLead360(old => old ? (data.leads || []).find((l:Lead)=>l.id===old.id) || null : null);
      } else if (section === 'details') {
        setAccounts(data.accounts || []);setOpportunities(data.opportunities || []);setSubscriptions(data.subscriptions || []);setTasks(data.tasks || []);setEvents(data.events || []);
      } else {
        setAnomalies(data.anomalies || []);
        const cfg = data.config as AlertConfig | undefined;
        if(cfg){setEmailRecipientsText((cfg.email_recipients||[]).join(', '));setWhatsappRecipientsText((cfg.whatsapp_recipients||[]).join(', '));setStagnationHours(String(cfg.stagnation_hours||24));}
      }
      setSectionErrors(old=>({...old,[section]:''}));
    } catch(e) {
      setSectionErrors(old=>({...old,[section]:e instanceof Error?e.message:'CRM unavailable'}));
    } finally {
      setSectionLoading(old=>({...old,[section]:false}));
      if(section==='leads')setLeadsLoading(false);
    }
  }, []);
  const loadAll = useCallback(async () => {
    await loadSection('leads');
    if(activeTab==='customer360'||activeTab==='tasks') await loadSection('details');
    if(activeTab==='alerts') await loadSection('alerts');
  }, [activeTab,loadSection]);
  useEffect(()=>{void loadSection('leads')},[loadSection]);
  useEffect(()=>{
    if(activeTab==='customer360'||activeTab==='tasks')void loadSection('details');
    if(activeTab==='alerts')void loadSection('alerts');
  },[activeTab,loadSection]);

  const saveLead = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const canonical = normalizeCrmPhone(phone);
      if (!canonical) {
        throw new Error('Enter a valid 10-digit Indian mobile number or international number with country code.');
      }
      const payload = {
        ...details,
        followUpAt: details.followUpAt ? new Date(details.followUpAt).toISOString() : null,
      };
      const r = await fetch('/api/revenue-crm', {
        method: editing ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          editing
            ? {
                id: editing.id,
                name,
                phone: canonical,
                source,
                product: editing.product,
                stage: editing.stage,
                consent,
                consentEvidence: evidence,
                notes,
                details: payload,
              }
            : { name, phone: canonical, source, product, consent, notes, details: payload }
        ),
      });
      const b = await r.json();
      if (!r.ok) throw new Error(b.error || 'Save failed');

      setName('');
      setPhone('');
      setConsent(false);
      setNotes('');
      setDetails(emptyDetails);
      setEditing(null);
      setEvidence('');
      setActiveTab('pipeline');
      await loadAll();
      toast({ title: 'Lead Saved to Database' });
    } catch (err) {
      toast({
        variant: 'destructive',
        title: 'Save Failed',
        description: err instanceof Error ? err.message : 'Save failed',
      });
    } finally {
      setBusy(false);
    }
  };

  const changeStage = async (l: Lead, stage: string) => {
    setBusy(true);
    try {
      const r = await fetch('/api/revenue-crm', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: l.id, stage, notes: l.notes }),
      });
      const b = await r.json();
      if (!r.ok) throw new Error(b.error || 'Update failed');
      await loadAll();
    } catch (err) {
      toast({
        variant: 'destructive',
        title: 'Stage Update Failed',
        description: err instanceof Error ? err.message : 'Error',
      });
    } finally {
      setBusy(false);
    }
  };

  const openEdit = (l: Lead) => {
    setEditing(l);
    setName(l.name);
    setPhone(l.phone);
    setSource(l.source);
    setConsent(l.consent);
    setEvidence('');
    setNotes(l.notes || '');
    const d = { ...emptyDetails, ...(l.details || {}) };
    if (d.followUpAt) {
      const dt = new Date(d.followUpAt);
      d.followUpAt = Number.isNaN(dt.getTime())
        ? ''
        : new Date(dt.getTime() - dt.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
    }
    setDetails({ ...d, followUpAt: d.followUpAt || '' });
    setActiveTab("import");
  };

  useEffect(() => {
    if (activeTab !== "import" || !editing) return;
    const frame = requestAnimationFrame(() => {
      const editor = document.getElementById("contact-editor");
      editor?.scrollIntoView({ behavior: "smooth", block: "start" });
      editor?.querySelector<HTMLInputElement>("input")?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [activeTab, editing]);

  const openCustomer360 = (lead: Lead) => { setSelectedLead360(lead); setActiveTab("customer360"); };

  const handleBulkCsvImport = async () => {
    const lines = csvText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) return;

    const rows = lines.map((line) => {
      const [cName = '', cPhone = '', cSource = 'CSV Import', cConsent = 'false', cCohort = '', cCity = ''] =
        line.split(',').map((s) => s.trim());
      return {
        name: cName,
        phone: cPhone,
        source: cSource || 'CSV Import',
        consent: cConsent.toLowerCase() === 'true' || cConsent === '1' || cConsent.toLowerCase() === 'yes',
        cohort: cCohort,
        city: cCity,
      };
    });

    const res = await fetch('/api/crm-360', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind: 'bulk_leads', product, rows }),
    });
    const data = await res.json();
    if (!res.ok) {
      toast({ variant: 'destructive', title: 'Import Failed', description: data.error });
      return;
    }
    setCsvText('');
    await loadAll();
    toast({
      title: 'Bulk Import Processed',
      description: `Inserted ${data.inserted}, skipped ${data.duplicates} duplicate(s), ${data.errors?.length || 0} invalid row(s).`,
    });
  };

  const handleSaveAlertConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    const emailRecipients = emailRecipientsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const whatsappRecipients = whatsappRecipientsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const res = await fetch('/api/crm-alerts', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        emailRecipients,
        whatsappRecipients,
        stagnationHours: Number(stagnationHours) || 24,
      }),
    });
    if (res.ok) {
      toast({ title: 'Alert Recipients Saved' });
      await loadAll();
    } else {
      const b = await res.json().catch(() => ({}));
      toast({ variant: 'destructive', title: 'Save Failed', description: b.error || 'Invalid input' });
    }
  };

  const handleScanAndNotify = async () => {
    const res = await fetch('/api/crm-alerts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'scan_and_notify' }),
    });
    const data = await res.json();
    if (!res.ok) {
      toast({ variant: 'destructive', title: 'Scan Failed', description: data.error });
      return;
    }
    setDispatchResults(data.dispatchResults || []);
    await loadAll();
    toast({
      title: `Scan Complete: ${data.anomaliesDetected} Issue(s)`,
      description:
        data.anomaliesDetected > 0
          ? 'Check dispatch status and handoff links below.'
          : 'All CRM and dialer checks passed.',
    });
  };

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/crm-360', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        kind: 'task',
        leadId: selectedLead360?.id || null,
        product,
        title: taskTitle,
        priority: taskPriority,
      }),
    });
    if (res.ok) {
      setTaskTitle('');
      await loadAll();
      toast({ title: 'Task Created' });
    }
  };

  const handleCreateOpp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedLead360) return;
    const res = await fetch('/api/crm-360', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        kind: 'opportunity',
        leadId: selectedLead360.id,
        product,
        title: oppTitle,
        dealValue: Number(oppValue) || 0,
        isCrossSell: oppCrossSell,
      }),
    });
    if (res.ok) {
      setOppTitle('');
      setOppValue('0');
      await loadAll();
      toast({ title: 'Opportunity Added' });
    }
  };

  const productLeads = useMemo(
    () =>
      leads
        .filter(
          (l) =>
            !l.archived_at &&
            l.product === product &&
            (!filterStage || l.stage === filterStage) &&
            (!search ||
              [
                l.name,
                l.phone,
                l.source,
                l.details?.email,
                l.details?.city,
                l.details?.company,
                l.details?.profession,
              ]
                .join(' ')
                .toLowerCase()
                .includes(search.toLowerCase()))
        )
        .map((l) => ({ lead: l, intel: scoreLeadPriority(l) })),
    [leads, product, filterStage, search]
  );

  const crossSellSuggestions = useMemo(() => {
    if (!selectedLead360) return [];
    const activeSubs = subscriptions
      .filter((s) => s.lead_id === selectedLead360.id && s.status === 'active')
      .map((s) => String(s.product));
    return getCrossSellRecommendations(
      selectedLead360.product,
      {
        consent: selectedLead360.consent,
        stage: selectedLead360.stage,
        notes: selectedLead360.notes,
        interests: selectedLead360.details?.interests,
        requirements: selectedLead360.details?.requirements,
        existingProducts: activeSubs,
      },
      availableProducts
    );
  }, [selectedLead360, subscriptions, availableProducts]);

  return (
    <div className="flex flex-col h-full">
      <PageHeader title="CRM & Revenue Operations" />
      <main className="flex-1 overflow-y-auto p-4 md:p-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold">
              Revenue CRM & Customer 360 ({availableProducts.find((p) => p.name === product)?.displayName || product})
            </h1>
            <p className="text-sm text-muted-foreground">
              Full-featured database-backed CRM with lead intelligence scoring, cross-sell recommendations, and automated data/dialer anomaly alerts.
            </p>
          </div>
          <div className="flex items-center gap-2">
            {anomalies.length > 0 && (
              <Badge variant="destructive" className="gap-1">
                <AlertTriangle className="h-3.5 w-3.5" /> {anomalies.length} Data/Dialer Alert(s)
              </Badge>
            )}
            <Button variant="outline" size="sm" onClick={() => void loadAll()}>
              <RefreshCw className="mr-1.5 h-3.5 w-3.5" /> Refresh
            </Button>
          </div>
        </div>

        {sectionErrors.leads && <p role="alert" className="text-sm text-destructive">{sectionErrors.leads}</p>}
        {((activeTab==='customer360'||activeTab==='tasks')&&sectionErrors.details || activeTab==='alerts'&&sectionErrors.alerts) && <p role="alert" className="text-sm text-destructive">{activeTab==='alerts'?sectionErrors.alerts:sectionErrors.details}</p>}
        {(leadsLoading || ((activeTab==='customer360'||activeTab==='tasks')&&sectionLoading.details) || (activeTab==='alerts'&&sectionLoading.alerts)) && <p role="status" className="text-sm text-muted-foreground">Loading CRM data…</p>}
        <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
          <TabsList className="flex-wrap">
            <TabsTrigger value="pipeline">Pipeline & Leads ({productLeads.length})</TabsTrigger>
            <TabsTrigger value="customer360">Customer 360 & Cross-Sell</TabsTrigger>
            <TabsTrigger value="tasks">Tasks & Opportunities</TabsTrigger>
            <TabsTrigger value="alerts">
              Data Health & Alerts {anomalies.length > 0 ? `(${anomalies.length})` : ''}
            </TabsTrigger>
            <TabsTrigger value="import">Bulk Import & Contact Form</TabsTrigger>
          </TabsList>

          <TabsContent value="pipeline" className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <Input
                  placeholder="Search name, phone, company, city..."
                  className="w-64"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
                <select
                  aria-label="Filter stage"
                  className="h-9 rounded-md border bg-background px-3 text-sm"
                  value={filterStage}
                  onChange={(e) => setFilterStage(e.target.value)}
                >
                  <option value="">All stages</option>
                  {stages.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant={viewMode === 'list' ? 'default' : 'outline'}
                  onClick={() => setViewMode('list')}
                >
                  List View
                </Button>
                <Button
                  size="sm"
                  variant={viewMode === 'kanban' ? 'default' : 'outline'}
                  onClick={() => setViewMode('kanban')}
                >
                  Kanban View
                </Button>
              </div>
            </div>

            {viewMode === 'list' ? (
              <Card>
                <CardContent className="pt-4 overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b text-xs text-muted-foreground">
                        <th className="p-2">Name</th>
                        <th className="p-2">Phone</th>
                        <th className="p-2">Priority</th>
                        <th className="p-2">Queue / Next Action</th>
                        <th className="p-2">Consent</th>
                        <th className="p-2">Stage</th>
                        <th className="p-2">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {productLeads.map(({ lead: l, intel }) => (
                        <tr key={l.id} className="border-t">
                          <td className="p-2 font-medium">{l.name}</td>
                          <td className="p-2 text-xs">{l.phone}</td>
                          <td className="p-2">
                            <Badge
                              variant={
                                intel.tier === 'Hot'
                                  ? 'destructive'
                                  : intel.tier === 'Warm'
                                    ? 'default'
                                    : 'secondary'
                              }
                            >
                              {intel.score} · {intel.tier}
                            </Badge>
                          </td>
                          <td className="p-2 text-xs max-w-xs">
                            <span className="font-medium">{intel.recommendedQueue}</span>
                            <p className="text-muted-foreground truncate">{intel.nextBestAction}</p>
                          </td>
                          <td className="p-2 text-xs">{l.consent ? 'Granted' : 'Not granted'}</td>
                          <td className="p-2">
                            <select
                              aria-label={`Stage for ${l.name}`}
                              disabled={busy}
                              className="rounded border bg-background px-2 py-1 text-xs"
                              value={l.stage}
                              onChange={(e) => void changeStage(l, e.target.value)}
                            >
                              {stages
                                .filter((s) => l.consent || ['new', 'opted-out'].includes(s))
                                .map((s) => (
                                  <option key={s}>{s}</option>
                                ))}
                            </select>
                          </td>
                          <td className="p-2 text-xs space-x-2 whitespace-nowrap">
                            <button
                              className="underline text-primary"
                              onClick={() => openCustomer360(l)}
                            >
                              360°
                            </button>
                            <button className="underline" onClick={() => openEdit(l)}>
                              Edit
                            </button>
                            {l.consent && l.stage !== 'opted-out' && (
                              <a
                                className="underline"
                                href={`/engagement-studio?lead=${encodeURIComponent(l.id)}`}
                              >
                                Message
                              </a>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {!leadsLoading && !sectionErrors.leads && productLeads.length === 0 && (
                    <p className="py-8 text-center text-sm text-muted-foreground">
                      No leads found for this product selection.
                    </p>
                  )}
                </CardContent>
              </Card>
            ) : (
              <div className="grid gap-3 md:grid-cols-4 lg:grid-cols-7">
                {stages.map((st) => {
                  const items = productLeads.filter((x) => x.lead.stage === st);
                  return (
                    <Card key={st} className="bg-muted/20">
                      <CardHeader className="p-3 pb-2">
                        <CardTitle className="text-xs uppercase tracking-wider flex justify-between">
                          <span>{st}</span>
                          <Badge variant="outline">{items.length}</Badge>
                        </CardTitle>
                      </CardHeader>
                      <CardContent className="p-2 space-y-2">
                        {items.map(({ lead: l, intel }) => (
                          <div
                            key={l.id}
                            onClick={() => openCustomer360(l)}
                            className="cursor-pointer rounded border bg-card p-2 text-xs space-y-1 hover:border-primary"
                          >
                            <p className="font-semibold truncate">{l.name}</p>
                            <p className="text-muted-foreground">{l.phone}</p>
                            <Badge variant="secondary" className="text-[10px]">
                              Score {intel.score}
                            </Badge>
                          </div>
                        ))}
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            )}
          </TabsContent>

          <TabsContent value="customer360">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <UserCheck className="h-5 w-5 text-primary" />
                  Customer 360° Profile & Cross-Sell Intelligence
                </CardTitle>
                <CardDescription>
                  Select any contact from the Pipeline tab (click 360°) to inspect full history, subscriptions, and eligible cross-sell offers.
                </CardDescription>
              </CardHeader>
              <CardContent>
                {selectedLead360 ? (
                  <div className="grid gap-6 lg:grid-cols-2">
                    <div className="space-y-4">
                      <div className="rounded-lg border p-4 space-y-2">
                        <div className="flex items-center justify-between">
                          <h3 className="text-lg font-bold">{selectedLead360.name}</h3>
                          <Badge>{selectedLead360.stage}</Badge>
                        </div>
                        <p className="text-sm text-muted-foreground">
                          {selectedLead360.phone} · {selectedLead360.details?.email || 'No email'} ·{' '}
                          {selectedLead360.details?.city || 'City unset'}
                        </p>
                        <p className="text-xs">
                          <strong>Profession / Company:</strong>{' '}
                          {selectedLead360.details?.designation || '—'}{' '}
                          {selectedLead360.details?.company ? `@ ${selectedLead360.details.company}` : ''}
                        </p>
                        <p className="text-xs">
                          <strong>Cohort / Plan:</strong> {selectedLead360.details?.cohort || '—'} ·{' '}
                          {selectedLead360.details?.plan || '—'}
                        </p>
                        <p className="text-xs">
                          <strong>Assigned Agent:</strong> {selectedLead360.details?.assignedAgent || 'Unassigned'}
                        </p>
                        <p className="text-xs">
                          <strong>Notes:</strong> {selectedLead360.notes || 'None'}
                        </p>
                        <div className="flex gap-2 pt-2">
                          <Input
                            placeholder="Assign to agent name..."
                            value={assignAgentInput}
                            onChange={(e) => setAssignAgentInput(e.target.value)}
                            className="h-8 text-xs"
                          />
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => void handleAssignLead(selectedLead360.id, assignAgentInput)}
                          >
                            Assign
                          </Button>
                        </div>
                      </div>

                      <div className="rounded-lg border p-4 space-y-2">
                        <h4 className="font-semibold text-sm flex items-center gap-1.5">
                          <Sparkles className="h-4 w-4 text-primary" /> Eligible Cross-Sell Use Cases
                        </h4>
                        {crossSellSuggestions.length === 0 ? (
                          <p className="text-xs text-muted-foreground">
                            No cross-sell rules defined for this product.
                          </p>
                        ) : (
                          crossSellSuggestions.map((cs) => (
                            <div key={cs.targetProduct} className="rounded border p-2.5 text-xs space-y-1">
                              <div className="flex items-center justify-between">
                                <span className="font-semibold">{cs.targetDisplayName}</span>
                                <Badge variant={cs.suppressed ? 'destructive' : 'default'}>
                                  {cs.suppressed ? 'Suppressed' : 'Eligible'}
                                </Badge>
                              </div>
                              <p className="text-muted-foreground">{cs.useCase}: {cs.pitchAngle}</p>
                              {cs.suppressed && (
                                <p className="text-destructive">{cs.suppressionReason}</p>
                              )}
                            </div>
                          ))
                        )}
                      </div>
                    </div>

                    <div className="space-y-4">
                      <div className="rounded-lg border p-4 space-y-2">
                        <h4 className="font-semibold text-sm">Add Opportunity for {selectedLead360.name}</h4>
                        <form onSubmit={handleCreateOpp} className="grid gap-2 sm:grid-cols-3">
                          <Input
                            required
                            placeholder="Opportunity title"
                            value={oppTitle}
                            onChange={(e) => setOppTitle(e.target.value)}
                          />
                          <Input
                            type="number"
                            placeholder="Deal Value (INR)"
                            value={oppValue}
                            onChange={(e) => setOppValue(e.target.value)}
                          />
                          <Button type="submit" size="sm">
                            <Plus className="mr-1 h-3.5 w-3.5" /> Add Deal
                          </Button>
                        </form>
                      </div>

                      <div className="rounded-lg border p-4 space-y-2">
                        <h4 className="font-semibold text-sm">Interaction Timeline</h4>
                        <div className="max-h-60 overflow-y-auto space-y-2 text-xs">
                          {events
                            .filter((ev) => ev.lead_id === selectedLead360.id)
                            .map((ev, i) => (
                              <div key={i} className="rounded bg-muted/40 p-2">
                                <span className="font-semibold">{String(ev.kind)}</span> ·{' '}
                                <span className="text-muted-foreground">
                                  {new Date(String(ev.created_at)).toLocaleString()}
                                </span>
                                <pre className="mt-1 text-[11px] whitespace-pre-wrap">
                                  {JSON.stringify(ev.detail)}
                                </pre>
                              </div>
                            ))}
                        </div>
                      </div>
                    </div>
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground py-8 text-center">
                    Click <strong>360°</strong> on any lead in the Pipeline tab to view their complete profile.
                  </p>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="tasks" className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Tasks & Follow-ups ({tasks.length})</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <form onSubmit={handleCreateTask} className="flex gap-2">
                  <Input
                    required
                    placeholder="New follow-up task..."
                    value={taskTitle}
                    onChange={(e) => setTaskTitle(e.target.value)}
                  />
                  <select
                    className="rounded border bg-background px-2 text-xs"
                    value={taskPriority}
                    onChange={(e) => setTaskPriority(e.target.value as typeof taskPriority)}
                  >
                    <option value="high">High</option>
                    <option value="medium">Medium</option>
                    <option value="low">Low</option>
                  </select>
                  <Button type="submit" size="sm">
                    Add
                  </Button>
                </form>
                <div className="space-y-2 max-h-80 overflow-y-auto">
                  {tasks.map((t) => (
                    <div key={String(t.id)} className="flex items-center justify-between rounded border p-2.5 text-xs">
                      <div>
                        <p className="font-medium">{String(t.title)}</p>
                        <p className="text-muted-foreground">
                          {String(t.product)} · {String(t.priority)} · {String(t.source)}
                        </p>
                      </div>
                      <Badge variant={t.status === 'completed' ? 'default' : 'outline'}>
                        {String(t.status)}
                      </Badge>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Building2 className="h-5 w-5 text-primary" /> Accounts ({accounts.length}) & Opportunities ({opportunities.length})
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 max-h-96 overflow-y-auto text-xs">
                {opportunities.map((o) => (
                  <div key={String(o.id)} className="flex items-center justify-between rounded border p-2.5">
                    <div>
                      <p className="font-semibold">{String(o.title)}</p>
                      <p className="text-muted-foreground">
                        {String(o.product)} · {String(o.currency)} {String(o.deal_value)}
                      </p>
                    </div>
                    <Badge>{String(o.stage)}</Badge>
                  </div>
                ))}
                {opportunities.length === 0 && (
                  <p className="text-muted-foreground">No opportunities recorded yet.</p>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="alerts" className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <AlertTriangle className="h-5 w-5 text-destructive" /> Active Data & Dialer Anomalies ({anomalies.length})
                </CardTitle>
                <CardDescription>
                  Detects wrong leads, missing lead fields, consent mismatches, overdue follow-ups, and dialer stagnation (&quot;no calls going&quot;).
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <Button onClick={() => void handleScanAndNotify()} className="w-full">
                  <Bell className="mr-2 h-4 w-4" /> Run Scan & Send Email / WhatsApp Alerts
                </Button>

                {anomalies.length === 0 ? (
                  <div className="rounded border border-green-200 bg-green-50 p-3 text-xs text-green-800 flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4" /> All CRM data & dialer health checks passed.
                  </div>
                ) : (
                  anomalies.map((a, idx) => (
                    <div key={idx} className="rounded-lg border p-3 text-xs space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold">{a.title}</span>
                        <Badge variant={a.severity === 'critical' ? 'destructive' : 'secondary'}>
                          {a.severity}
                        </Badge>
                      </div>
                      <p className="text-muted-foreground">{a.description}</p>
                    </div>
                  ))
                )}

                {dispatchResults.length > 0 && (
                  <div className="space-y-2 pt-2">
                    <p className="text-xs font-semibold">Alert Dispatch Results:</p>
                    {dispatchResults.map((r, i) => (
                      <div key={i} className="rounded border p-2 text-xs flex items-center justify-between gap-2">
                        <div>
                          <span className="font-medium uppercase">{r.channel}</span> → {r.recipient}:{' '}
                          <span className="text-muted-foreground">{r.detail}</span>
                        </div>
                        {r.handoffUrl && (
                          <a
                            href={r.handoffUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="underline text-primary shrink-0"
                          >
                            Send Manually
                          </a>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Alert Recipients & Thresholds</CardTitle>
                <CardDescription>
                  Configure Email and WhatsApp recipients for automated anomaly alerts.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleSaveAlertConfig} className="space-y-4">
                  <div className="space-y-1.5">
                    <Label className="flex items-center gap-1.5">
                      <Mail className="h-4 w-4" /> Email Recipients (comma-separated)
                    </Label>
                    <Input
                      value={emailRecipientsText}
                      onChange={(e) => setEmailRecipientsText(e.target.value)}
                      placeholder="ops@company.com, lead@company.com"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="flex items-center gap-1.5">
                      <MessageSquare className="h-4 w-4" /> WhatsApp Recipients (comma-separated with country code)
                    </Label>
                    <Input
                      value={whatsappRecipientsText}
                      onChange={(e) => setWhatsappRecipientsText(e.target.value)}
                      placeholder="+919876543210, +919811112222"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Dialer Stagnation Threshold (hours with 0 calls)</Label>
                    <Input
                      type="number"
                      min={1}
                      max={168}
                      value={stagnationHours}
                      onChange={(e) => setStagnationHours(e.target.value)}
                    />
                  </div>
                  <Button type="submit" variant="outline" className="w-full">
                    Save Alert Configuration
                  </Button>
                </form>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="import" className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>{editing ? 'Edit Lead Details' : 'Add Consented Lead'}</CardTitle>
              </CardHeader>
              <CardContent>
                <form id="contact-editor" onSubmit={saveLead} className="space-y-3">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <Label>Name</Label>
                      <Input required maxLength={120} value={name} onChange={(e) => setName(e.target.value)} />
                    </div>
                    <div>
                      <Label>Mobile (+91 default)</Label>
                      <Input
                        type="tel"
                        required
                        placeholder="10-digit mobile or +91..."
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                      />
                    </div>
                    <div>
                      <Label>Source</Label>
                      <Input required value={source} onChange={(e) => setSource(e.target.value)} />
                    </div>
                    <div>
                      <Label>Email</Label>
                      <Input
                        type="email"
                        value={details.email}
                        onChange={(e) => setDetails((d) => ({ ...d, email: e.target.value }))}
                      />
                    </div>
                    <div>
                      <Label>Cohort</Label>
                      <Input
                        value={details.cohort}
                        onChange={(e) => setDetails((d) => ({ ...d, cohort: e.target.value }))}
                        placeholder="e.g., Payment Dropoff"
                      />
                    </div>
                    <div>
                      <Label>City</Label>
                      <Input
                        value={details.city}
                        onChange={(e) => setDetails((d) => ({ ...d, city: e.target.value }))}
                      />
                    </div>
                    <div>
                      <Label>Preferred Language</Label>
                      <Input
                        value={details.language}
                        onChange={(e) => setDetails((d) => ({ ...d, language: e.target.value }))}
                        placeholder="English / Hindi / Hinglish"
                      />
                    </div>
                    <div>
                      <Label>Company</Label>
                      <Input
                        value={details.company}
                        onChange={(e) => setDetails((d) => ({ ...d, company: e.target.value }))}
                      />
                    </div>
                  </div>

                  <details className="rounded border p-3" open={editing ? true : undefined}>
                    <summary className="cursor-pointer font-medium text-sm">Complete customer profile</summary>
                    <div className="mt-3 grid gap-3 sm:grid-cols-2">
                      {(Object.keys(emptyDetails) as Array<keyof typeof emptyDetails>).filter(key => !['email','cohort','city','language','company'].includes(key)).map(key => (
                        <div key={key}>
                          <Label htmlFor={`crm-detail-${key}`}>{key.replace(/([A-Z])/g, ' $1').replace(/^./, c => c.toUpperCase())}</Label>
                          <Input id={`crm-detail-${key}`} type={key === 'followUpAt' ? 'datetime-local' : key === 'renewalDate' || key === 'customerSince' ? 'date' : key === 'alternatePhone' ? 'tel' : 'text'} value={details[key] || ''} onChange={e => setDetails(d => ({...d, [key]:e.target.value}))} maxLength={['interests','requirements','objections'].includes(key) ? 500 : 160} />
                        </div>
                      ))}
                    </div>
                  </details>

                  <div>
                    <Label>Notes</Label>
                    <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} />
                  </div>

                  <label className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={consent}
                      onChange={(e) => setConsent(e.target.checked)}
                    />
                    Customer has consented to sales contact
                  </label>

                  {editing && consent && !editing.consent && (
                    <div>
                      <Label>Consent Evidence (Required)</Label>
                      <Input
                        required
                        value={evidence}
                        onChange={(e) => setEvidence(e.target.value)}
                        placeholder="When and how consent was obtained"
                      />
                    </div>
                  )}

                  <div className="flex gap-2">
                    <Button type="submit" disabled={busy}>
                      {busy ? 'Saving...' : editing ? 'Save Contact Changes' : 'Save Lead'}
                    </Button>
                    {editing && (
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => {
                          setEditing(null);
                          setName('');
                          setPhone('');
                          setNotes('');
                          setDetails(emptyDetails);
                          setConsent(false);
                          setEvidence('');
                          setActiveTab('pipeline');
                        }}
                      >
                        Cancel
                      </Button>
                    )}
                  </div>
                </form>
                {statusMsg && <p className="text-xs text-destructive mt-2">{statusMsg}</p>}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Upload className="h-5 w-5 text-primary" /> Bulk CSV Lead Import
                </CardTitle>
                <CardDescription>
                  Paste CSV rows: <code>Name, Phone, Source, Consent(true/false), Cohort, City</code>
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <Textarea
                  rows={10}
                  value={csvText}
                  onChange={(e) => setCsvText(e.target.value)}
                  placeholder="Riya Sharma, 9876543210, Payment Dropoff, true, Payment Dropoff, Mumbai"
                />
                <Button onClick={() => void handleBulkCsvImport()} disabled={!csvText.trim()}>
                  Validate & Import Leads
                </Button>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </main>
    </div>
  );
}
