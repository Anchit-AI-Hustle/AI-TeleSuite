-- 0001_crm_dialer_kb_schema.sql
-- Version-controlled schema for AI-TeleSuite CRM 360, Dialer Operations,
-- Call Automation, Creative Studio, and Knowledge Base.

create table if not exists schema_migrations (
  version text primary key,
  applied_at timestamptz not null default now()
);

create table if not exists ats_crm_leads (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  name text not null,
  phone text not null,
  email text not null default '',
  company text not null default '',
  product text not null,
  cohort text not null default 'New Prospect Outreach',
  source text not null default 'Manual',
  consent boolean not null default false,
  stage text not null default 'new',
  lead_score integer not null default 50,
  priority_tier text not null default 'Warm',
  assigned_agent text not null default '',
  next_action text not null default 'Initial Outreach Call',
  next_follow_up_at timestamptz,
  deal_value numeric(12,2) not null default 0,
  recommended_cross_sell text not null default '',
  data_issues jsonb not null default '[]'::jsonb,
  notes text not null default '',
  details jsonb not null default '{}'::jsonb,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(owner_id, phone, product)
);

create table if not exists ats_crm_accounts (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  name text not null,
  account_type text not null default 'Individual',
  domain text not null default '',
  industry text not null default '',
  city text not null default '',
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists ats_crm_opportunities (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  lead_id uuid,
  account_id uuid,
  title text not null,
  product text not null,
  stage text not null default 'Discovery',
  amount numeric(12,2) not null default 0,
  probability integer not null default 30,
  expected_close_date date,
  assigned_agent text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists ats_crm_subscriptions (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  lead_id uuid,
  product text not null,
  plan_name text not null,
  status text not null default 'active',
  amount numeric(12,2) not null default 0,
  started_at timestamptz not null default now(),
  expires_at timestamptz,
  auto_renew boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists ats_crm_tasks (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  lead_id uuid,
  title text not null,
  priority text not null default 'medium',
  status text not null default 'open',
  assigned_agent text not null default '',
  due_at timestamptz,
  created_at timestamptz not null default now(),
  completed_at timestamptz
);

create table if not exists ats_crm_events (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  lead_id uuid,
  kind text not null,
  detail jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists ats_alert_configs (
  owner_id uuid primary key,
  email_recipients text not null default '',
  whatsapp_recipients text not null default '',
  webhook_url text not null default '',
  alert_on_wrong_lead boolean not null default true,
  alert_on_missing_info boolean not null default true,
  alert_on_dialer_idle boolean not null default true,
  dialer_idle_threshold_mins integer not null default 60,
  updated_at timestamptz not null default now()
);

create table if not exists ats_crm_alerts (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  severity text not null default 'high',
  category text not null,
  title text not null,
  detail text not null,
  affected_count integer not null default 1,
  channels_dispatched jsonb not null default '[]'::jsonb,
  status text not null default 'open',
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);

create table if not exists ats_ingestion_sources (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  name text not null,
  source_type text not null,
  source_url text not null,
  product text not null default 'General',
  auto_score boolean not null default true,
  auto_transcribe boolean not null default true,
  polling_interval_mins integer not null default 5,
  webhook_secret text not null default '',
  status text not null default 'active',
  last_synced_at timestamptz,
  last_error text not null default '',
  processed_count integer not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists ats_automation_jobs (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  source_id uuid,
  external_file_id text not null default '',
  file_name text not null,
  audio_url text not null default '',
  product text not null default 'General',
  agent_name text not null default '',
  lead_phone text not null default '',
  status text not null default 'queued',
  transcript_summary text not null default '',
  score_overall integer,
  score_payload jsonb not null default '{}'::jsonb,
  error_message text not null default '',
  created_at timestamptz not null default now(),
  completed_at timestamptz
);

create table if not exists ats_creative_assets (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  product text not null,
  channel text not null,
  campaign_goal text not null,
  cohort text not null default 'General',
  title text not null,
  payload jsonb not null default '{}'::jsonb,
  status text not null default 'draft',
  created_at timestamptz not null default now()
);

create table if not exists ats_dialer_configs (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  provider text not null,
  name text not null,
  api_base_url text not null default '',
  webhook_secret text not null default '',
  auto_sync_interval_mins integer not null default 5,
  status text not null default 'connected',
  last_synced_at timestamptz,
  last_error text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists ats_agent_roster (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  agent_code text not null,
  name text not null,
  phone text not null default '',
  product_focus text not null default 'General',
  status text not null default 'available',
  last_call_at timestamptz,
  created_at timestamptz not null default now(),
  unique(owner_id, agent_code)
);

create table if not exists ats_call_logs (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  external_call_id text not null default '',
  lead_id uuid,
  lead_name text not null default '',
  phone text not null,
  product text not null default 'General',
  agent_name text not null default '',
  direction text not null default 'outbound',
  disposition text not null default 'connected',
  duration_seconds integer not null default 0,
  recording_url text not null default '',
  notes text not null default '',
  started_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create table if not exists ats_knowledge_base (
  id text primary key,
  owner_id uuid not null,
  name text not null,
  type text not null default 'text/plain',
  size integer not null default 0,
  product text not null default 'General',
  persona text,
  category text not null default 'General',
  upload_date timestamptz not null default now(),
  text_content text,
  is_text_entry boolean not null default true
);

insert into schema_migrations (version) values ('0001_crm_dialer_kb_schema')
on conflict (version) do nothing;
