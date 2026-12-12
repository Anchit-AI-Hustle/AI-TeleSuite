"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
import * as XLSX from 'xlsx';
import {
  AlertTriangle,
  Bell,
  Building2,
  CheckCircle2,
  Database,
  FileSpreadsheet,
  Link2,
  Mail,
  MessageSquare,
  Play,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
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

<<<<<<< Updated upstream
const inr = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' });

interface Customer360Details {
  leadId: string;
  subscriptions: Array<{ id: string; plan_name: string; status: string; product: string }>;
  events: Array<{ id: string; kind: string; created_at: string; detail: unknown }>;
  opportunities: Array<{ id: string; title: string; stage: string; currency: string; deal_value: string }>;
  tasks: Array<{ id: string; title: string; status: string }>;
  error?: string;
=======
interface CrmApiResponse {
  leads?: Lead[];
  accounts?: Array<Record<string, unknown>>;
  opportunities?: Array<Record<string, unknown>>;
  subscriptions?: Array<Record<string, unknown>>;
  tasks?: Array<Record<string, unknown>>;
  events?: Array<Record<string, unknown>>;
  anomalies?: DataQualityAnomaly[];
  config?: AlertConfig;
}

async function readJson<T = Record<string, unknown>>(res: Response): Promise<T> {
  return (await res.json()) as T;
}

function str(value: unknown, fallback = ''): string {
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return fallback;
>>>>>>> Stashed changes
}

export function RevenueCrmWorkspace() {
  const { availableProducts, selectedProduct } = useProductContext();
  const { toast } = useToast();
  const product = selectedProduct || availableProducts[0]?.name || 'ET';

  const [leads, setLeads] = useState<Lead[]>([]);
  const [accounts, setAccounts] = useState<Array<Record<string, unknown>>>([]);
  const [opportunities, setOpportunities] = useState<Array<Record<string, unknown>>>([]);
  const [tasks, setTasks] = useState<Array<Record<string, unknown>>>([]);
  const [customerDetails, setCustomerDetails] = useState<Customer360Details | null>(null);
  const [profileRevision, setProfileRevision] = useState(0);

  const [anomalies, setAnomalies] = useState<DataQualityAnomaly[]>([]);
  const [emailRecipientsText, setEmailRecipientsText] = useState('');
  const [whatsappRecipientsText, setWhatsappRecipientsText] = useState('');
  const [stagnationHours, setStagnationHours] = useState('24');
  const [dispatchResults, setDispatchResults] = useState<DispatchResult[]>([]);

  const [search, setSearch] = useState('');
  const [filterStage, setFilterStage] = useState('');
  const [viewMode, setViewMode] = useState<'list' | 'kanban'>('list');
  const [selectedLeadId, setSelectedLeadId] = useState('');
  const [contactSearch, setContactSearch] = useState('');
  const [restoredView, setRestoredView] = useState(false);

  // Lead editor state
  const [activeTab, setActiveTab] = useState('pipeline');
  const [editing, setEditing] = useState<Lead | null>(null);
  const [editorReturnTab, setEditorReturnTab] = useState('pipeline');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [source, setSource] = useState('Assisted buying');
  const [consent, setConsent] = useState(false);
  const [evidence, setEvidence] = useState('');
  const [notes, setNotes] = useState('');
  const [details, setDetails] = useState(emptyDetails);
  const [busy, setBusy] = useState(false);

  // Quick Task / Opportunity / Account forms
  const [taskTitle, setTaskTitle] = useState('');
  const [taskPriority, setTaskPriority] = useState<'high' | 'medium' | 'low'>('medium');
  const [oppTitle, setOppTitle] = useState('');
  const [oppValue, setOppValue] = useState('0');
  const [oppCrossSell, setOppCrossSell] = useState(false);
  const [assignAgentInput, setAssignAgentInput] = useState('');
  const [csvText, setCsvText] = useState('');
  const [fileBusy, setFileBusy] = useState(false);
  const [uploadedFileName, setUploadedFileName] = useState('');
  const [parsedFileRows, setParsedFileRows] = useState<Array<Record<string, unknown>>>([]);

  // External DB Linking state
  const [savedDbLinks, setSavedDbLinks] = useState<Array<Record<string, unknown>>>([]);
  const [dbLinkName, setDbLinkName] = useState('External CRM Database');
  const [dbType, setDbType] = useState<'postgres_neon' | 'supabase_rest' | 'rest_json'>('postgres_neon');
  const [dbConnectionUrl, setDbConnectionUrl] = useState('');
  const [dbApiKey, setDbApiKey] = useState('');
  const [dbTableOrEndpoint, setDbTableOrEndpoint] = useState('');
  const [dbCustomQuery, setDbCustomQuery] = useState('');
  const [dbDataPath, setDbDataPath] = useState('');
  const [dbSchema, setDbSchema] = useState('public');
  const [apiKeyHeader, setApiKeyHeader] = useState('Authorization');
  const [dbLimit, setDbLimit] = useState('100');
  const [dbMapping, setDbMapping] = useState({
    name: '',
    phone: '',
    email: '',
    consent: '',
    cohort: '',
    city: '',
  });
  const [dbBusy, setDbBusy] = useState(false);
  const [dbPreview, setDbPreview] = useState<{
    detectedColumns: string[];
    totalFetched: number;
    validCount: number;
    invalidCount: number;
    preview: Array<Record<string, unknown>>;
  } | null>(null);

  const [leadsLoading, setLeadsLoading] = useState(true);
  const [sectionErrors, setSectionErrors] = useState<Record<string,string>>({});
  const [sectionLoading, setSectionLoading] = useState<Record<string,boolean>>({});
  const sectionRequests = useRef<Partial<Record<'leads' | 'details' | 'alerts', AbortController>>>({});
  const loadSection = useCallback(async (section: 'leads' | 'details' | 'alerts') => {
    sectionRequests.current[section]?.abort();
    const controller = new AbortController();
    sectionRequests.current[section] = controller;
    setSectionLoading(old => ({...old,[section]:true}));
    if (section === 'leads') setLeadsLoading(true);
    try {
      const path = section === 'leads' ? '/api/revenue-crm' : section === 'details' ? '/api/crm-360?includeMetrics=false' : '/api/crm-alerts';
      const response = await fetch(path, {cache:'no-store',signal:AbortSignal.any([controller.signal, AbortSignal.timeout(20000)])});
      if (!response.ok) throw new Error(`Unable to load ${section} (HTTP ${response.status}). Use Refresh to retry.`);
<<<<<<< Updated upstream
      const data = await response.json() as {
        leads?: Lead[];
        accounts?: Array<Record<string, unknown>>;
        opportunities?: Array<Record<string, unknown>>;
        tasks?: Array<Record<string, unknown>>;
        anomalies?: DataQualityAnomaly[];
        config?: AlertConfig;
      };
      if (controller.signal.aborted) return;
      if (section === 'leads') {
        setLeads(data.leads || []);

      } else if (section === 'details') {
        setAccounts(data.accounts || []);setOpportunities(data.opportunities || []);setTasks(data.tasks || []);
      } else {
        setAnomalies(data.anomalies || []);
        const cfg = data.config;
        if(cfg){setEmailRecipientsText((cfg.email_recipients||[]).join(', '));setWhatsappRecipientsText((cfg.whatsapp_recipients||[]).join(', '));setStagnationHours(String(cfg.stagnation_hours||24));}
      }
      setSectionErrors(old=>({...old,[section]:''}));
    } catch(e) {
      if (!controller.signal.aborted) setSectionErrors(old=>({...old,[section]:e instanceof Error?e.message:'CRM unavailable'}));
    } finally {
      if (sectionRequests.current[section] === controller) {
        delete sectionRequests.current[section];
        setSectionLoading(old=>({...old,[section]:false}));
        if(section==='leads')setLeadsLoading(false);
      }
=======
      const data = await readJson<CrmApiResponse>(response);
      if (section === 'leads') {
        setLeads(data.leads || []);
        setSelectedLead360((old) => (old ? (data.leads || []).find((l: Lead) => l.id === old.id) || null : null));
      } else if (section === 'details') {
        setAccounts(data.accounts || []);
        setOpportunities(data.opportunities || []);
        setSubscriptions(data.subscriptions || []);
        setTasks(data.tasks || []);
        setEvents(data.events || []);
      } else {
        setAnomalies(data.anomalies || []);
        const cfg = data.config;
        if (cfg) {
          setEmailRecipientsText((cfg.email_recipients || []).join(', '));
          setWhatsappRecipientsText((cfg.whatsapp_recipients || []).join(', '));
          setStagnationHours(String(cfg.stagnation_hours || 24));
        }
      }
      setSectionErrors((old) => ({ ...old, [section]: '' }));
    } catch (e) {
      setSectionErrors((old) => ({ ...old, [section]: e instanceof Error ? e.message : 'CRM unavailable' }));
    } finally {
      setSectionLoading((old) => ({ ...old, [section]: false }));
      if (section === 'leads') setLeadsLoading(false);
>>>>>>> Stashed changes
    }
  }, []);
  const loadDbLinks = useCallback(async () => {
    try {
      const res = await fetch('/api/crm-db-link', { cache: 'no-store' });
      if (res.ok) {
        const data = await readJson<{ links?: Array<Record<string, unknown>> }>(res);
        setSavedDbLinks(data.links || []);
      }
    } catch {
      // ignore background fetch error
    }
  }, []);

  const loadAll = useCallback(async () => {
    await loadSection('leads');
    if(activeTab==='customer360') setProfileRevision(revision => revision + 1);
    if(activeTab==='tasks') await loadSection('details');
    if(activeTab==='alerts') await loadSection('alerts');
    if(activeTab==='import') await loadDbLinks();
  }, [activeTab,loadSection,loadDbLinks]);
  useEffect(() => {
    const requests = sectionRequests.current;
    void loadSection('leads');
    return () => Object.values(requests).forEach(controller => controller.abort());
  }, [loadSection]);
  useEffect(()=>{
    if(activeTab==='tasks')void loadSection('details');
    if(activeTab==='alerts')void loadSection('alerts');
    if(activeTab==='import')void loadDbLinks();
  },[activeTab,loadSection,loadDbLinks]);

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
      const b = await readJson<{ error?: string }>(r);
      if (!r.ok) throw new Error(b.error || 'Save failed');

      setName('');
      setPhone('');
      setConsent(false);
      setNotes('');
      setDetails(emptyDetails);
      setEditing(null);
      setEvidence('');
      if (editing && editorReturnTab === 'customer360') setCustomerDetails(null);
      await loadSection('leads');
      setActiveTab(editing ? editorReturnTab : 'pipeline');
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
      const b = await readJson<{ error?: string }>(r);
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
    setEditorReturnTab(activeTab);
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

  const customer360Contacts = useMemo(
    () => leads.filter(lead => lead.product === product && !lead.archived_at),
    [leads, product],
  );
  const selectedLead360 = customer360Contacts.find(lead => lead.id === selectedLeadId) ?? customer360Contacts[0];
  const profileLeadId = activeTab === 'customer360' && restoredView ? selectedLead360?.id : undefined;
  const profile = customerDetails?.leadId === profileLeadId ? customerDetails : null;
  const contactQuery = contactSearch.trim().toLowerCase();
  const searchResults = customer360Contacts.filter(lead =>
    [lead.name, lead.phone, lead.details?.email].some(value => value?.toLowerCase().includes(contactQuery)),
  );
  const matchingContacts = selectedLead360 && !searchResults.includes(selectedLead360)
    ? [selectedLead360, ...searchResults]
    : searchResults;

  useEffect(() => {
    try {
      if (sessionStorage.getItem('crm-customer360-open') === 'true') {
        setActiveTab('customer360');
        setSelectedLeadId(sessionStorage.getItem('crm-customer360-contact') ?? '');
      }
    } catch {
      // CRM remains usable if browser storage is unavailable.
    }
    setRestoredView(true);
  }, []);

  useEffect(() => {
    if (!restoredView) return;
    try {
      sessionStorage.setItem('crm-customer360-open', String(activeTab === 'customer360' || (activeTab === 'import' && !!editing && editorReturnTab === 'customer360')));
      if (profileLeadId) sessionStorage.setItem('crm-customer360-contact', profileLeadId);
    } catch {
      // Selection still works for the current page.
    }
  }, [activeTab, editing, editorReturnTab, profileLeadId, restoredView]);

  useEffect(() => {
    if (!profileLeadId) return;
    const controller = new AbortController();
    setCustomerDetails(null);
    const loadProfile = async () => {
      try {
        const response = await fetch(`/api/crm-360?includeMetrics=false&leadId=${encodeURIComponent(profileLeadId)}`, {
          cache: 'no-store',
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(20000)]),
        });
        if (!response.ok) throw new Error('Profile activity and subscriptions could not be loaded. Try refreshing the profile.');
        const data = await response.json() as Omit<Customer360Details, 'leadId' | 'error'>;
        if (!controller.signal.aborted) {
          setCustomerDetails({
            leadId: profileLeadId,
            subscriptions: data.subscriptions,
            events: data.events,
            opportunities: data.opportunities,
            tasks: data.tasks,
          });
        }
      } catch (error) {
        if (!controller.signal.aborted) {
          setCustomerDetails({
            leadId: profileLeadId,
            subscriptions: [],
            events: [],
            opportunities: [],
            tasks: [],
            error: error instanceof Error && error.name !== 'TimeoutError' ? error.message : 'The profile took too long to load. Try refreshing the profile.',
          });
        }
      }
    };
    void loadProfile();
    return () => controller.abort();
  }, [profileLeadId, profileRevision]);

  useEffect(() => {
    setAssignAgentInput('');
    setOppTitle('');
    setOppValue('0');
    setOppCrossSell(false);
  }, [selectedLead360?.id]);

  useEffect(() => setContactSearch(''), [product]);

  const openCustomer360 = (lead: Lead) => {
    setSelectedLeadId(lead.id);
    setContactSearch('');
    setActiveTab('customer360');
  };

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
    const data = await readJson<{ error?: string; inserted?: number; duplicates?: number; errors?: unknown[] }>(res);
    if (!res.ok) {
      toast({ variant: 'destructive', title: 'Import Failed', description: data.error });
      return;
    }
    setCsvText('');
    await loadAll();
    toast({
      title: 'Bulk Import Processed',
      description: `Inserted ${data.inserted ?? 0}, skipped ${data.duplicates ?? 0} duplicate(s), ${data.errors?.length || 0} invalid row(s).`,
    });
  };

  const normalizeUploadedRow = (raw: Record<string, unknown>, fallbackSource: string) => {
    const entries = Object.entries(raw);
    const pick = (candidates: string[]) => {
      for (const c of candidates) {
        const found = entries.find(([k]) => k.trim().toLowerCase().replace(/[^a-z0-9]/g, '') === c);
        if (found && found[1] != null && str(found[1]).trim()) {
          return str(found[1]).trim();
        }
      }
      return '';
    };
    const rawConsent = pick(['consent', 'hasconsent', 'optedin', 'marketingconsent', 'consentgranted']).toLowerCase();
    const consentVal = rawConsent === 'true' || rawConsent === '1' || rawConsent === 'yes' || rawConsent === 'y' || rawConsent === 'granted';
    return {
      name: pick(['name', 'fullname', 'customername', 'leadname', 'contactname']),
      phone: pick(['phone', 'mobile', 'phonenumber', 'mobilenumber', 'contact', 'whatsapp', 'tel']),
      email: pick(['email', 'emailaddress', 'mail']),
      source: pick(['source', 'leadsource', 'channel']) || fallbackSource,
      consent: consentVal,
      cohort: pick(['cohort', 'segment', 'category']),
      city: pick(['city', 'location', 'town']),
      company: pick(['company', 'organization', 'org', 'account']),
      plan: pick(['plan', 'tier', 'subscription']),
      language: pick(['language', 'preferredlanguage', 'lang']),
      profession: pick(['profession', 'role', 'designation', 'title']),
    };
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileBusy(true);
    try {
      let rawList: Record<string, unknown>[] = [];
      if (file.name.toLowerCase().endsWith('.json')) {
        const text = await file.text();
        const parsed = JSON.parse(text) as unknown;
        if (Array.isArray(parsed)) {
          rawList = parsed.filter((x): x is Record<string, unknown> => Boolean(x && typeof x === 'object'));
        } else if (parsed && typeof parsed === 'object') {
          const obj = parsed as Record<string, unknown>;
          const arr = obj.leads || obj.rows || obj.data || obj.records || obj.items;
          if (Array.isArray(arr)) {
            rawList = arr.filter((x): x is Record<string, unknown> => Boolean(x && typeof x === 'object'));
          }
        }
      } else {
        const buf = await file.arrayBuffer();
        const wb = XLSX.read(buf, { type: 'array' });
        const firstSheetName = wb.SheetNames[0];
        const firstSheet = firstSheetName ? wb.Sheets[firstSheetName] : undefined;
        if (firstSheet) {
          rawList = XLSX.utils.sheet_to_json<Record<string, unknown>>(firstSheet, { defval: '' });
        }
      }
      const mapped = rawList
        .map((row) => normalizeUploadedRow(row, `File Upload (${file.name})`))
        .filter((row) => row.name || row.phone);
      setUploadedFileName(file.name);
      setParsedFileRows(mapped);
      toast({
        title: `Parsed ${mapped.length} row(s) from ${file.name}`,
        description: mapped.length > 0 ? 'Click Import Parsed File Leads to save to CRM.' : 'No valid lead rows detected.',
      });
    } catch (err) {
      toast({
        variant: 'destructive',
        title: 'File Parse Failed',
        description: err instanceof Error ? err.message : 'Unable to parse uploaded file.',
      });
    } finally {
      setFileBusy(false);
      e.target.value = '';
    }
  };

  const handleImportUploadedFile = async () => {
    if (parsedFileRows.length === 0) return;
    setFileBusy(true);
    try {
      const res = await fetch('/api/crm-360', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind: 'bulk_leads', product, rows: parsedFileRows.slice(0, 500) }),
      });
      const data = await readJson<{ error?: string; inserted?: number; duplicates?: number; errors?: unknown[] }>(res);
      if (!res.ok) throw new Error(data.error || 'Import failed');
      setParsedFileRows([]);
      setUploadedFileName('');
      await loadAll();
      toast({
        title: 'File Leads Imported',
        description: `Inserted ${data.inserted ?? 0}, skipped ${data.duplicates ?? 0} duplicate(s), ${data.errors?.length || 0} invalid row(s).`,
      });
    } catch (err) {
      toast({
        variant: 'destructive',
        title: 'File Import Failed',
        description: err instanceof Error ? err.message : 'Import failed',
      });
    } finally {
      setFileBusy(false);
    }
  };

  const handleDbLinkAction = async (
    action: 'test_and_preview' | 'import_now' | 'save_link' | 'sync_saved',
    linkId?: string
  ) => {
    setDbBusy(true);
    try {
      const res = await fetch('/api/crm-db-link', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action,
          linkId,
          name: dbLinkName,
          dbType,
          connectionUrl: dbConnectionUrl,
          apiKey: dbApiKey,
          tableOrEndpoint: dbTableOrEndpoint,
          customQuery: dbCustomQuery,
          dataPath: dbDataPath,
          dbSchema,
          apiKeyHeader,
          columnMapping: dbMapping,
          product,
          defaultSource: `Database Sync (${dbLinkName || dbType})`,
          limit: Number(dbLimit) || 100,
        }),
      });
      const data = await readJson<{
        error?: string;
        detectedColumns?: string[];
        totalFetched?: number;
        validCount?: number;
        invalidCount?: number;
        preview?: Array<Record<string, unknown>>;
        inserted?: number;
        duplicates?: number;
      }>(res);
      if (!res.ok) throw new Error(data.error || 'Database link request failed');

      if (action === 'save_link') {
        await loadDbLinks();
        toast({ title: 'Database Link Saved', description: 'You can sync this connection anytime.' });
        return;
      }

      setDbPreview({
        detectedColumns: data.detectedColumns || [],
        totalFetched: data.totalFetched || 0,
        validCount: data.validCount || 0,
        invalidCount: data.invalidCount || 0,
        preview: data.preview || [],
      });

      if (action === 'import_now' || action === 'sync_saved') {
        await loadAll();
        await loadDbLinks();
        toast({
          title: 'Database Import Complete',
          description: `Fetched ${data.totalFetched ?? 0}, inserted ${data.inserted ?? 0}, skipped ${data.duplicates ?? 0} duplicate(s), ${data.invalidCount || 0} invalid.`,
        });
      } else {
        toast({
          title: `Connection Verified (${data.totalFetched ?? 0} row(s) fetched)`,
          description: `${data.validCount ?? 0} valid lead(s) ready to import.`,
        });
      }
    } catch (err) {
      toast({
        variant: 'destructive',
        title: 'Database Link Failed',
        description: err instanceof Error ? err.message : 'Connection failed',
      });
    } finally {
      setDbBusy(false);
    }
  };

  const handleDeleteDbLink = async (id: string) => {
    setDbBusy(true);
    try {
      const res = await fetch(`/api/crm-db-link?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
      const data = await readJson<{ error?: string }>(res);
      if (!res.ok) throw new Error(data.error || 'Delete failed');
      await loadDbLinks();
      toast({ title: 'Database Link Removed' });
    } catch (err) {
      toast({
        variant: 'destructive',
        title: 'Delete Failed',
        description: err instanceof Error ? err.message : 'Delete failed',
      });
    } finally {
      setDbBusy(false);
    }
  };

  const handleAssignLead = async (leadId: string, assignedAgent: string) => {
    const trimmed = assignedAgent.trim();
    if (!trimmed) return;
    setBusy(true);
    try {
      const res = await fetch('/api/crm-360', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind: 'assign_leads', leadIds: [leadId], assignedAgent: trimmed }),
      });
      const data = await readJson<{ error?: string }>(res).catch((): { error?: string } => ({}));
      if (!res.ok) throw new Error(data.error || 'Failed to assign lead');
      setAssignAgentInput('');
      await loadAll();
      toast({ title: 'Lead Assigned', description: `Assigned to ${trimmed}` });
    } catch (err) {
      toast({
        variant: 'destructive',
        title: 'Assignment Failed',
        description: err instanceof Error ? err.message : 'Unable to assign lead',
      });
    } finally {
      setBusy(false);
    }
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
      const b = await readJson<{ error?: string }>(res).catch((): { error?: string } => ({}));
      toast({ variant: 'destructive', title: 'Save Failed', description: b.error || 'Invalid input' });
    }
  };

  const handleScanAndNotify = async () => {
    const res = await fetch('/api/crm-alerts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'scan_and_notify' }),
    });
    const data = await readJson<{ error?: string; anomaliesDetected?: number; dispatchResults?: DispatchResult[] }>(res);
    if (!res.ok) {
      toast({ variant: 'destructive', title: 'Scan Failed', description: data.error });
      return;
    }
    setDispatchResults(data.dispatchResults || []);
    await loadAll();
    const count = data.anomaliesDetected ?? 0;
    toast({
      title: `Scan Complete: ${count} Issue(s)`,
      description:
        count > 0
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
        leadId: customer360Contacts.find(lead => lead.id === selectedLeadId)?.id ?? null,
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
    if (!selectedLead360 || busy) return;
    setBusy(true);
    try {
      const res = await fetch('/api/crm-360', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          kind: 'opportunity',
          leadId: selectedLead360.id,
          product,
          title: oppTitle.trim(),
          dealValue: Number(oppValue),
          isCrossSell: oppCrossSell,
        }),
      });
      if (!res.ok) {
        const result = await res.json().catch(() => null) as { error?: string } | null;
        throw new Error(result?.error || 'Could not add opportunity.');
      }
      setOppTitle('');
      setOppValue('0');
      setProfileRevision(revision => revision + 1);
      toast({ title: 'Opportunity Added' });
    } catch (error) {
      toast({
        variant: 'destructive',
        title: 'Opportunity could not be added',
        description: error instanceof Error ? error.message : 'Try again.',
      });
    } finally {
      setBusy(false);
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

  // Active leads for the current product (ignoring pipeline search/stage filters)
  // so Customer 360 always auto-selects an available contact when one exists.
  const activeProductLeads = useMemo(
    () => leads.filter((l) => !l.archived_at && l.product === product),
    [leads, product]
  );

  useEffect(() => {
    if (activeProductLeads.length === 0) {
      if (selectedLead360 !== null) setSelectedLead360(null);
      return;
    }
    const stillValid = selectedLead360
      ? activeProductLeads.find((l) => l.id === selectedLead360.id)
      : undefined;
    if (stillValid) {
      if (stillValid !== selectedLead360) setSelectedLead360(stillValid);
    } else {
      setSelectedLead360(activeProductLeads[0]);
    }
  }, [activeProductLeads, selectedLead360]);

  const crossSellSuggestions = useMemo(() => {
<<<<<<< Updated upstream
    if (!selectedLead360 || !profile || profile.error) return [];
    const activeSubs = profile.subscriptions
      .filter((s) => s.status === 'active')
      .map((s) => String(s.product));
=======
    if (!selectedLead360) return [];
    const activeSubs = subscriptions
      .filter((s) => s.lead_id === selectedLead360.id && s.status === 'active')
      .map((s) => str(s.product));
>>>>>>> Stashed changes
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
  }, [selectedLead360, profile, availableProducts]);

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
        {(activeTab==='tasks'&&sectionErrors.details || activeTab==='alerts'&&sectionErrors.alerts) && <p role="alert" className="text-sm text-destructive">{activeTab==='alerts'?sectionErrors.alerts:sectionErrors.details}</p>}
        {(leadsLoading || (activeTab==='tasks'&&sectionLoading.details) || (activeTab==='alerts'&&sectionLoading.alerts)) && <p role="status" className="text-sm text-muted-foreground">Loading CRM data…</p>}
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
<<<<<<< Updated upstream
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <UserCheck className="h-5 w-5 text-primary" />
                  Customer 360° Profile & Cross-Sell Intelligence
                </CardTitle>
                <CardDescription>
                  Choose a contact for the active product to inspect history, subscriptions and cross-sell opportunities.
                </CardDescription>
=======
              <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <CardTitle className="flex items-center gap-2">
                    <UserCheck className="h-5 w-5 text-primary" />
                    Customer 360° Profile & Cross-Sell Intelligence
                  </CardTitle>
                  <CardDescription>
                    Inspect full contact profile, linked subscriptions, tasks, interaction timeline, and eligible cross-sell offers.
                  </CardDescription>
                </div>
                {activeProductLeads.length > 0 && (
                  <div className="flex items-center gap-2">
                    <Label htmlFor="customer360-select" className="text-xs whitespace-nowrap">
                      Contact:
                    </Label>
                    <select
                      id="customer360-select"
                      aria-label="Select contact for Customer 360"
                      className="h-9 rounded-md border bg-background px-3 text-sm max-w-[240px]"
                      value={selectedLead360?.id || ''}
                      onChange={(e) => {
                        const found = activeProductLeads.find((l) => l.id === e.target.value);
                        if (found) setSelectedLead360(found);
                      }}
                    >
                      {activeProductLeads.map((l) => (
                        <option key={l.id} value={l.id}>
                          {l.name} ({l.phone})
                        </option>
                      ))}
                    </select>
                  </div>
                )}
>>>>>>> Stashed changes
              </CardHeader>
              <CardContent>
                <div className="mb-5 flex flex-wrap items-end gap-3">
                  <label className="flex w-full flex-1 basis-52 flex-col gap-1 text-sm font-medium">
                    Find a customer
                    <Input
                      placeholder="Name, phone or email"
                      value={contactSearch}
                      onChange={event => setContactSearch(event.target.value)}
                      disabled={!customer360Contacts.length}
                    />
                  </label>
                  <label className="flex w-full flex-1 basis-52 flex-col gap-1 text-sm font-medium">
                    Customer
                    <select className="w-full rounded-md border bg-background p-2" value={selectedLead360?.id ?? ''} onChange={event => setSelectedLeadId(event.target.value)} disabled={busy || !customer360Contacts.length}>
                      <option value="" disabled>{leadsLoading ? 'Loading contacts…' : 'Select a customer'}</option>
                      {matchingContacts.map(lead => <option key={lead.id} value={lead.id}>{lead.name} · {lead.phone}</option>)}
                    </select>
                  </label>
                  <Button variant="outline" disabled={leadsLoading} onClick={() => void loadAll()}>Refresh profile</Button>
                </div>
                {contactQuery && searchResults.length === 0 && (
                  <p role="status" className="mb-3 text-sm text-muted-foreground">No customers match your search.</p>
                )}
                {profile?.error && <p role="alert" className="mb-3 text-sm text-destructive">{profile.error}</p>}
                {selectedLead360 && restoredView ? (
                  <div className="grid gap-6 lg:grid-cols-2">
                    <div className="space-y-4">
                      <div className="rounded-lg border p-4 space-y-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-lg font-bold">{selectedLead360.name}</h3>
                          <Badge>{selectedLead360.stage}</Badge>
                          <Button size="sm" variant="outline" disabled={busy} onClick={() => openEdit(selectedLead360)}>Edit contact</Button>
                        </div>
                        <p className="text-sm text-muted-foreground">
                          {selectedLead360.phone} · {selectedLead360.details?.email || 'No email'} ·{' '}
                          {selectedLead360.details?.city || 'City unset'}
                        </p>
                        <p className="text-xs">
                          <strong>Profession / Company:</strong>{' '}
                          {[selectedLead360.details?.profession, selectedLead360.details?.designation].filter(Boolean).join(' · ') || '—'}{' '}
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
                          <strong>Outreach consent:</strong> {selectedLead360.consent && selectedLead360.stage !== 'opted-out' ? 'Recorded' : 'Do not contact'}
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
                            disabled={busy || !assignAgentInput.trim()}
                            onClick={() => void handleAssignLead(selectedLead360.id, assignAgentInput)}
                          >
                            Assign
                          </Button>
                        </div>
                      </div>

                      {profile && !profile.error && (
                        <div className="rounded-lg border p-4 space-y-3 text-sm">
                          <div>
                            <h4 className="font-semibold">Subscriptions</h4>
                            {profile.subscriptions.length ? (
                              <ul className="mt-1 space-y-1">
                                {profile.subscriptions.map(row => <li key={row.id}>{row.plan_name} · {row.status}</li>)}
                              </ul>
                            ) : <p className="text-muted-foreground">No subscriptions recorded.</p>}
                          </div>
                          <div>
                            <h4 className="font-semibold">Follow-ups</h4>
                            {profile.tasks.length ? (
                              <ul className="mt-1 space-y-1">
                                {profile.tasks.map(row => <li key={row.id}>{row.title} · {row.status}</li>)}
                              </ul>
                            ) : <p className="text-muted-foreground">No follow-ups recorded.</p>}
                          </div>
                        </div>
                      )}
                      <div className="rounded-lg border p-4 space-y-2">
                        <h4 className="font-semibold text-sm flex items-center gap-1.5">
                          <Sparkles className="h-4 w-4 text-primary" /> Eligible Cross-Sell Use Cases
                        </h4>
                        {!profile || profile.error ? (
                          <p className="text-xs text-muted-foreground">{profile?.error ? 'Recommendations are unavailable until subscriptions can be checked.' : 'Checking subscriptions…'}</p>
                        ) : crossSellSuggestions.length === 0 ? (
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
<<<<<<< Updated upstream
                        <h4 className="font-semibold text-sm">Opportunities</h4>
                        {profile && !profile.error && (
                          profile.opportunities.length ? (
                            <ul className="space-y-1 text-sm">
                              {profile.opportunities.map(row => (
                                <li key={row.id}>
                                  {row.title} · {row.stage} · {row.currency === 'INR' ? inr.format(Number(row.deal_value)) : `${row.currency} ${row.deal_value}`}
                                </li>
                              ))}
                            </ul>
                          ) : <p className="text-sm text-muted-foreground">No opportunities recorded.</p>
                        )}
                        <form onSubmit={event => void handleCreateOpp(event)} className="grid gap-2 sm:grid-cols-3">
=======
                        <h4 className="font-semibold text-sm">Add Opportunity for {selectedLead360.name}</h4>
                        <form onSubmit={(e) => void handleCreateOpp(e)} className="grid gap-2 sm:grid-cols-4 items-center">
>>>>>>> Stashed changes
                          <Input
                            required
                            placeholder="Opportunity title"
                            value={oppTitle}
                            onChange={(e) => setOppTitle(e.target.value)}
                          />
                          <Input
                            type="number"
                            min="0"
                            step="0.01"
                            aria-label="Deal value in Indian rupees"
                            placeholder="Deal Value (INR)"
                            value={oppValue}
                            onChange={(e) => setOppValue(e.target.value)}
                          />
<<<<<<< Updated upstream
                          <Button type="submit" size="sm" disabled={busy}>
=======
                          <label className="flex items-center gap-1.5 text-xs">
                            <input
                              type="checkbox"
                              checked={oppCrossSell}
                              onChange={(e) => setOppCrossSell(e.target.checked)}
                            />
                            Cross-sell
                          </label>
                          <Button type="submit" size="sm">
>>>>>>> Stashed changes
                            <Plus className="mr-1 h-3.5 w-3.5" /> Add Deal
                          </Button>
                        </form>
                      </div>

                      <div className="rounded-lg border p-4 space-y-2">
                        <h4 className="font-semibold text-sm">Linked Subscriptions &amp; Tasks</h4>
                        <div className="space-y-1.5 text-xs">
                          {subscriptions
                            .filter((s) => s.lead_id === selectedLead360.id)
                            .map((s) => (
                              <div key={str(s.id)} className="flex items-center justify-between rounded bg-muted/40 px-2.5 py-1.5">
                                <span className="font-medium">
                                  {str(s.product)} · {str(s.plan_name, 'Standard')}
                                </span>
                                <Badge variant={s.status === 'active' ? 'default' : 'secondary'}>
                                  {str(s.status, 'unknown')}
                                </Badge>
                              </div>
                            ))}
                          {tasks
                            .filter((t) => t.lead_id === selectedLead360.id)
                            .map((t) => (
                              <div key={str(t.id)} className="flex items-center justify-between rounded border px-2.5 py-1.5">
                                <span>{str(t.title)}</span>
                                <Badge variant={t.status === 'completed' ? 'default' : 'outline'}>
                                  {str(t.status, 'open')}
                                </Badge>
                              </div>
                            ))}
                          {subscriptions.filter((s) => s.lead_id === selectedLead360.id).length === 0 &&
                            tasks.filter((t) => t.lead_id === selectedLead360.id).length === 0 && (
                              <p className="text-muted-foreground">No linked subscriptions or tasks for this contact yet.</p>
                            )}
                        </div>
                      </div>

                      <div className="rounded-lg border p-4 space-y-2">
                        <h4 className="font-semibold text-sm">Interaction Timeline</h4>
                        <div className="max-h-60 overflow-y-auto space-y-2 text-xs">
<<<<<<< Updated upstream
                          {!profile && <p role="status">Loading activity…</p>}
                          {profile && !profile.error && profile.events.length === 0 && <p>No activity recorded for this customer.</p>}
                          {profile?.events.map(ev => (
                              <div key={ev.id} className="rounded bg-muted/40 p-2">
                                <span className="font-semibold">{ev.kind.replaceAll('_', ' ')}</span> ·{' '}
                                <span className="text-muted-foreground">
                                  {new Date(ev.created_at).toLocaleString()}
=======
                          {events
                            .filter((ev) => ev.lead_id === selectedLead360.id)
                            .map((ev, i) => (
                              <div key={i} className="rounded bg-muted/40 p-2">
                                <span className="font-semibold">{str(ev.kind)}</span> ·{' '}
                                <span className="text-muted-foreground">
                                  {new Date(str(ev.created_at)).toLocaleString()}
>>>>>>> Stashed changes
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
                    {leadsLoading ? 'Loading contacts…' : sectionErrors.leads ? 'Contacts could not be loaded. Use Refresh profile to retry.' : 'No contacts available for this product. Add or import a contact first.'}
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
                <form onSubmit={(e) => void handleCreateTask(e)} className="flex gap-2">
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
                    <div key={str(t.id)} className="flex items-center justify-between rounded border p-2.5 text-xs">
                      <div>
                        <p className="font-medium">{str(t.title)}</p>
                        <p className="text-muted-foreground">
                          {str(t.product)} · {str(t.priority)} · {str(t.source)}
                        </p>
                      </div>
                      <Badge variant={t.status === 'completed' ? 'default' : 'outline'}>
                        {str(t.status)}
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
                  <div key={str(o.id)} className="flex items-center justify-between rounded border p-2.5">
                    <div>
                      <p className="font-semibold">{str(o.title)}</p>
                      <p className="text-muted-foreground">
                        {str(o.product)} · {str(o.currency)} {str(o.deal_value)}
                      </p>
                    </div>
                    <Badge>{str(o.stage)}</Badge>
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
                <form onSubmit={(e) => void handleSaveAlertConfig(e)} className="space-y-4">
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
                <form id="contact-editor" onSubmit={(e) => void saveLead(e)} className="space-y-3">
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
                          setActiveTab(editorReturnTab);
                        }}
                      >
                        Cancel
                      </Button>
                    )}
                  </div>
                </form>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Upload className="h-5 w-5 text-primary" /> Manual File Upload &amp; Bulk CSV Import
                </CardTitle>
                <CardDescription>
                  Upload a <code>.csv</code>, <code>.xlsx</code>, <code>.xls</code>, or <code>.json</code> file, or paste CSV rows below.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="rounded-lg border border-dashed p-4 space-y-3 bg-muted/20">
                  <div className="flex items-center gap-2 text-sm font-medium">
                    <FileSpreadsheet className="h-4 w-4 text-primary" />
                    Upload Lead File (.csv, .xlsx, .xls, .json)
                  </div>
                  <Input
                    type="file"
                    accept=".csv,.xlsx,.xls,.json"
                    disabled={fileBusy}
                    onChange={(e) => void handleFileUpload(e)}
                  />
                  {uploadedFileName && (
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span>
                        <strong>{uploadedFileName}</strong> · {parsedFileRows.length} lead row(s) ready
                      </span>
                      <Button
                        type="button"
                        size="sm"
                        disabled={fileBusy || parsedFileRows.length === 0}
                        onClick={() => void handleImportUploadedFile()}
                      >
                        {fileBusy ? 'Importing...' : `Import ${parsedFileRows.length} Parsed Leads`}
                      </Button>
                    </div>
                  )}
                </div>

                <div className="space-y-2">
                  <Label className="text-xs text-muted-foreground">
                    Or paste CSV rows: <code>Name, Phone, Source, Consent(true/false), Cohort, City</code>
                  </Label>
                  <Textarea
                    rows={7}
                    value={csvText}
                    onChange={(e) => setCsvText(e.target.value)}
                    placeholder="Riya Sharma, 9876543210, Payment Dropoff, true, Payment Dropoff, Mumbai"
                  />
                  <Button onClick={() => void handleBulkCsvImport()} disabled={!csvText.trim()}>
                    Validate &amp; Import Pasted Leads
                  </Button>
                </div>
              </CardContent>
            </Card>

            <Card className="lg:col-span-2">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Database className="h-5 w-5 text-primary" /> Direct External Database Linking &amp; Import
                </CardTitle>
                <CardDescription>
                  Connect your external PostgreSQL / Neon URL, Supabase REST API, or JSON API endpoint to fetch and import leads directly into CRM.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid gap-3 md:grid-cols-3">
                  <div>
                    <Label>Connector Type</Label>
                    <select
                      aria-label="Connector Type"
                      className="mt-1 h-9 w-full rounded-md border bg-background px-3 text-sm"
                      value={dbType}
                      onChange={(e) => setDbType(e.target.value as typeof dbType)}
                    >
                      <option value="postgres_neon">PostgreSQL / Neon URL</option>
                      <option value="supabase_rest">Supabase REST API</option>
                      <option value="rest_json">External REST / JSON API</option>
                    </select>
                  </div>
                  <div>
                    <Label>Connection Name</Label>
                    <Input
                      value={dbLinkName}
                      onChange={(e) => setDbLinkName(e.target.value)}
                      placeholder="e.g., Production Billing DB"
                    />
                  </div>
                  <div>
                    <Label>Row Limit (1–500)</Label>
                    <Input
                      type="number"
                      min={1}
                      max={500}
                      value={dbLimit}
                      onChange={(e) => setDbLimit(e.target.value)}
                    />
                  </div>
                </div>

                <div className="grid gap-3 md:grid-cols-2">
                  <div>
                    <Label>
                      {dbType === 'postgres_neon'
                        ? 'PostgreSQL Connection URL (postgresql://...)'
                        : dbType === 'supabase_rest'
                          ? 'Supabase Project URL (https://xxx.supabase.co)'
                          : 'API Endpoint URL (https://...)'}
                    </Label>
                    <Input
                      type="password"
                      value={dbConnectionUrl}
                      onChange={(e) => setDbConnectionUrl(e.target.value)}
                      placeholder={
                        dbType === 'postgres_neon'
                          ? 'postgresql://user:pass@host/dbname?sslmode=require'
                          : dbType === 'supabase_rest'
                            ? 'https://your-project.supabase.co'
                            : 'https://api.example.com/v1/leads'
                      }
                    />
                  </div>
                  <div>
                    <Label>
                      {dbType === 'postgres_neon'
                        ? 'Table Name (e.g., public.leads)'
                        : dbType === 'supabase_rest'
                          ? 'Supabase Table / View Name'
                          : 'Optional Endpoint Path Suffix'}
                    </Label>
                    <Input
                      value={dbTableOrEndpoint}
                      onChange={(e) => setDbTableOrEndpoint(e.target.value)}
                      placeholder={dbType === 'rest_json' ? 'Optional suffix or leave blank' : 'leads'}
                    />
                  </div>
                </div>

                <div className="grid gap-3 md:grid-cols-2">
                  {dbType !== 'postgres_neon' && (
                    <div>
                      <Label>
                        {dbType === 'supabase_rest' ? 'Supabase API Key (Required)' : 'Bearer Token / API Key (Optional)'}
                      </Label>
                      <Input
                        type="password"
                        value={dbApiKey}
                        onChange={(e) => setDbApiKey(e.target.value)}
                        placeholder="eyJ..."
                      />
                    </div>
                  )}
                  {dbType === 'postgres_neon' ? (
                    <div className="md:col-span-2">
                      <Label>Optional Read-Only SQL Query (SELECT / WITH only)</Label>
                      <Textarea
                        rows={2}
                        value={dbCustomQuery}
                        onChange={(e) => setDbCustomQuery(e.target.value)}
                        placeholder="SELECT name, phone, email, city, cohort, consent FROM leads ORDER BY created_at DESC LIMIT 100"
                      />
                    </div>
                  ) : dbType === 'rest_json' ? (
                    <>
                      <div>
                        <Label>JSON Data Path (Optional, e.g., data.leads)</Label>
                        <Input
                          value={dbDataPath}
                          onChange={(e) => setDbDataPath(e.target.value)}
                          placeholder="data.leads"
                        />
                      </div>
                      <div>
                        <Label>Auth Header Name (Default: Authorization)</Label>
                        <Input
                          value={apiKeyHeader}
                          onChange={(e) => setApiKeyHeader(e.target.value)}
                          placeholder="Authorization or x-api-key"
                        />
                      </div>
                    </>
                  ) : (
                    <div>
                      <Label>Supabase Schema (Default: public)</Label>
                      <Input
                        value={dbSchema}
                        onChange={(e) => setDbSchema(e.target.value)}
                        placeholder="public"
                      />
                    </div>
                  )}
                </div>

                <details className="rounded border p-3">
                  <summary className="cursor-pointer text-sm font-medium">
                    Optional Column Mapping (auto-detects standard column names if left blank)
                  </summary>
                  <div className="mt-3 grid gap-2 sm:grid-cols-3 md:grid-cols-6">
                    {(['name', 'phone', 'email', 'consent', 'cohort', 'city'] as const).map((field) => (
                      <div key={field}>
                        <Label className="text-xs capitalize">{field} Column</Label>
                        <Input
                          value={dbMapping[field]}
                          onChange={(e) => setDbMapping((m) => ({ ...m, [field]: e.target.value }))}
                          placeholder={field}
                          className="h-8 text-xs"
                        />
                      </div>
                    ))}
                  </div>
                </details>

                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    disabled={dbBusy || !dbConnectionUrl.trim()}
                    onClick={() => void handleDbLinkAction('test_and_preview')}
                  >
                    <Link2 className="mr-1.5 h-4 w-4" /> Test &amp; Preview Rows
                  </Button>
                  <Button
                    type="button"
                    disabled={dbBusy || !dbConnectionUrl.trim()}
                    onClick={() => void handleDbLinkAction('import_now')}
                  >
                    <Database className="mr-1.5 h-4 w-4" /> Fetch &amp; Import Directly into CRM
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    disabled={dbBusy || !dbConnectionUrl.trim()}
                    onClick={() => void handleDbLinkAction('save_link')}
                  >
                    Save DB Link
                  </Button>
                </div>

                {dbPreview && (
                  <div className="rounded-lg border p-3 space-y-2 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold">
                        Preview: {dbPreview.totalFetched} fetched · {dbPreview.validCount} valid · {dbPreview.invalidCount} skipped
                      </span>
                      {dbPreview.detectedColumns.length > 0 && (
                        <span className="text-muted-foreground">
                          Detected columns: {dbPreview.detectedColumns.join(', ')}
                        </span>
                      )}
                    </div>
                    {dbPreview.preview.length > 0 && (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left">
                          <thead>
                            <tr className="border-b text-muted-foreground">
                              <th className="p-1.5">Name</th>
                              <th className="p-1.5">Phone</th>
                              <th className="p-1.5">Email</th>
                              <th className="p-1.5">Consent</th>
                              <th className="p-1.5">Cohort / City</th>
                            </tr>
                          </thead>
                          <tbody>
                            {dbPreview.preview.map((row, idx) => (
                              <tr key={idx} className="border-t">
                                <td className="p-1.5 font-medium">{str(row.name)}</td>
                                <td className="p-1.5">{str(row.phone)}</td>
                                <td className="p-1.5">{str(row.email, '—')}</td>
                                <td className="p-1.5">{row.consent ? 'Granted' : 'Not granted'}</td>
                                <td className="p-1.5">
                                  {[str(row.cohort), str(row.city)].filter(Boolean).join(' · ') || '—'}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                )}

                {savedDbLinks.length > 0 && (
                  <div className="space-y-2 pt-2">
                    <p className="text-xs font-semibold">Saved Database Connections ({savedDbLinks.length})</p>
                    {savedDbLinks.map((lnk) => (
                      <div
                        key={str(lnk.id)}
                        className="flex flex-wrap items-center justify-between gap-2 rounded border p-2.5 text-xs"
                      >
                        <div>
                          <p className="font-medium">
                            {str(lnk.name)} <Badge variant="outline" className="ml-1">{str(lnk.db_type)}</Badge>
                          </p>
                          <p className="text-muted-foreground">
                            {str(lnk.masked_url)} · {str(lnk.table_or_endpoint, 'Custom Query')}
                            {lnk.last_synced_at
                              ? ` · Last synced ${new Date(str(lnk.last_synced_at)).toLocaleString()} (${str(lnk.last_sync_count, '0')} inserted)`
                              : ''}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={dbBusy}
                            onClick={() => void handleDbLinkAction('sync_saved', str(lnk.id))}
                          >
                            <Play className="mr-1 h-3 w-3" /> Sync Now
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            disabled={dbBusy}
                            onClick={() => void handleDeleteDbLink(str(lnk.id))}
                          >
                            <Trash2 className="h-3.5 w-3.5 text-destructive" />
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </main>
    </div>
  );
}
