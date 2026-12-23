import { neon } from '@neondatabase/serverless';
import { databaseUrl } from '@/lib/auth/users';
import { ensureSchemaOnce } from '@/lib/db/schema-once';

export type NeonQueryFn = ReturnType<typeof neon<false, false>>;

/** The CRM database, with its tables in place. */
export async function getCrmDb(): Promise<NeonQueryFn> {
  const url = databaseUrl();
  if (!url) throw new Error("Database unavailable");
  const q = neon(url);
  await ensureSchemaOnce(q, url, 'crm', crmSchema);
  return q;
}

const crmSchema = (q: NeonQueryFn) => [

    q`create table if not exists ats_crm_leads (
    id uuid primary key default gen_random_uuid(),
    owner_id uuid not null,
    name text not null,
    phone text not null,
    product text not null,
    source text not null,
    consent boolean not null default false,
    stage text not null default 'new',
    notes text not null default '',
    details jsonb not null default '{}'::jsonb,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    unique(owner_id, phone, product)
  )`,
    q`alter table ats_crm_leads add column if not exists details jsonb not null default '{}'::jsonb`,
    q`alter table ats_crm_leads add column if not exists archived_at timestamptz`,
    q`alter table ats_crm_leads add column if not exists account_id uuid`,

    q`create table if not exists ats_crm_accounts (
    id uuid primary key default gen_random_uuid(),
    owner_id uuid not null,
    name text not null,
    account_type text not null default 'individual',
    industry text not null default '',
    city text not null default '',
    website text not null default '',
    notes text not null default '',
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
  )`,

    q`create table if not exists ats_crm_opportunities (
    id uuid primary key default gen_random_uuid(),
    owner_id uuid not null,
    lead_id uuid not null,
    account_id uuid,
    product text not null,
    title text not null,
    deal_value numeric(12,2) not null default 0,
    currency text not null default 'INR',
    probability integer not null default 25,
    stage text not null default 'discovery',
    is_cross_sell boolean not null default false,
    expected_close_date date,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
  )`,

    q`create table if not exists ats_crm_subscriptions (
    id uuid primary key default gen_random_uuid(),
    owner_id uuid not null,
    lead_id uuid not null,
    product text not null,
    plan_name text not null,
    status text not null default 'active',
    amount numeric(12,2) not null default 0,
    currency text not null default 'INR',
    started_at date,
    renewal_date date,
    external_subscription_id text not null default '',
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
  )`,

    q`create table if not exists ats_crm_tasks (
    id uuid primary key default gen_random_uuid(),
    owner_id uuid not null,
    lead_id uuid,
    product text not null default 'General',
    title text not null,
    description text not null default '',
    priority text not null default 'medium',
    status text not null default 'open',
    assigned_agent text not null default '',
    due_at timestamptz,
    source text not null default 'manual',
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
  )`,

    q`create table if not exists ats_products (
    id uuid primary key default gen_random_uuid(),
    owner_id uuid not null,
    name text not null,
    data jsonb not null,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    unique(owner_id, name)
  )`,

    q`create table if not exists ats_dialer_calls (
    owner_id uuid not null,
    external_id text not null,
    agent_id text not null,
    agent_name text not null,
    product text not null,
    phone text not null,
    direction text not null,
    status text not null,
    started_at timestamptz not null,
    duration integer not null,
    disposition text not null,
    updated_at timestamptz not null default now(),
    primary key(owner_id, external_id)
  )`,

    q`create table if not exists ats_public_product_knowledge (
    product text not null,
    source_url text not null,
    content text not null,
    fetched_at timestamptz not null default now(),
    primary key(product, source_url)
  )`,

    q`create table if not exists ats_crm_events (
    id uuid primary key default gen_random_uuid(),
    owner_id uuid not null,
    lead_id uuid not null,
    kind text not null,
    detail jsonb not null default '{}'::jsonb,
    created_at timestamptz not null default now()
  )`,

    q`create table if not exists ats_alert_configs (
    id uuid primary key default gen_random_uuid(),
    owner_id uuid not null unique,
    email_recipients jsonb not null default '[]'::jsonb,
    whatsapp_recipients jsonb not null default '[]'::jsonb,
    stagnation_hours integer not null default 24,
    alert_on_wrong_leads boolean not null default true,
    alert_on_missing_fields boolean not null default true,
    alert_on_dialer_stagnation boolean not null default true,
    alert_on_ingestion_failure boolean not null default true,
    updated_at timestamptz not null default now()
  )`,

    q`create table if not exists ats_crm_alerts (
    id uuid primary key default gen_random_uuid(),
    owner_id uuid not null,
    severity text not null default 'warning',
    category text not null,
    title text not null,
    description text not null,
    affected_count integer not null default 0,
    affected_ids jsonb not null default '[]'::jsonb,
    status text not null default 'open',
    dispatch_log jsonb not null default '[]'::jsonb,
    created_at timestamptz not null default now(),
    resolved_at timestamptz
  )`,

    q`create table if not exists ats_ingestion_sources (
    id uuid primary key default gen_random_uuid(),
    owner_id uuid not null,
    name text not null,
    source_type text not null,
    source_url text not null,
    folder_id text not null default '',
    product text not null default 'ET',
    auto_transcribe boolean not null default true,
    auto_score boolean not null default true,
    auto_create_task boolean not null default true,
    auto_draft_message boolean not null default false,
    webhook_secret text not null default '',
    status text not null default 'active',
    last_synced_at timestamptz,
    last_call_at timestamptz,
    last_error text not null default '',
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
  )`,

    q`create table if not exists ats_automation_jobs (
    id uuid primary key default gen_random_uuid(),
    owner_id uuid not null,
    source_id uuid,
    external_file_id text not null default '',
    file_name text not null,
    audio_url text not null default '',
    caller_phone text not null default '',
    agent_name text not null default '',
    product text not null,
    status text not null default 'queued',
    matched_lead_id uuid,
    overall_score numeric(4,2),
    call_categorisation text not null default '',
    disposition text not null default '',
    conversion_readiness text not null default '',
    transcript text not null default '',
    analysis_json jsonb not null default '{}'::jsonb,
    error_message text not null default '',
    created_at timestamptz not null default now(),
    completed_at timestamptz
  )`,
    // Compatibility columns for older 0001 dialer/automation tables. The app
    // has deployed directly from source over several schema generations, so
    // CREATE TABLE IF NOT EXISTS alone is not enough to guarantee the columns
    // consumed by current call ingestion and scoring code.
    q`alter table ats_automation_jobs add column if not exists audio_url text not null default ''`,
    q`alter table ats_automation_jobs add column if not exists caller_phone text not null default ''`,
    q`alter table ats_automation_jobs add column if not exists matched_lead_id uuid`,
    q`alter table ats_automation_jobs add column if not exists overall_score numeric(4,2)`,
    q`alter table ats_automation_jobs add column if not exists call_categorisation text not null default ''`,
    q`alter table ats_automation_jobs add column if not exists disposition text not null default ''`,
    q`alter table ats_automation_jobs add column if not exists conversion_readiness text not null default ''`,
    q`alter table ats_automation_jobs add column if not exists transcript text not null default ''`,
    q`alter table ats_automation_jobs add column if not exists analysis_json jsonb not null default '{}'::jsonb`,
    q`alter table ats_automation_jobs add column if not exists error_message text not null default ''`,
    q`alter table ats_automation_jobs add column if not exists completed_at timestamptz`,
    q`alter table ats_automation_jobs add column if not exists scoring_started_at timestamptz`,
    q`DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM (SELECT owner_id, external_file_id FROM ats_automation_jobs WHERE external_file_id <> '' GROUP BY owner_id, external_file_id HAVING COUNT(*) > 1) duplicates) THEN CREATE UNIQUE INDEX IF NOT EXISTS ats_automation_jobs_owner_external_unique ON ats_automation_jobs(owner_id, external_file_id) WHERE external_file_id <> ''; END IF; END $$`,

    q`create table if not exists ats_creative_assets (
    id uuid primary key default gen_random_uuid(),
    owner_id uuid not null,
    product text not null,
    lead_id uuid,
    template_type text not null,
    channel text not null,
    title text not null,
    copy_json jsonb not null default '{}'::jsonb,
    html_content text not null default '',
    status text not null default 'draft',
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
  )`,

    q`create table if not exists ats_engagement_drafts (
    id uuid primary key default gen_random_uuid(),
    owner_id uuid not null,
    lead_id uuid not null,
    product text not null,
    channel text not null,
    purpose text not null,
    language text not null,
    content jsonb not null,
    approved_url text not null default '',
    cross_sell_product text not null default '',
    cross_sell_name text not null default '',
    primary_name text not null default '',
    cross_sell_url text not null default '',
    primary_url text not null default '',
    primary_benefit text not null default '',
    secondary_benefit text not null default '',
    status text not null default 'draft',
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
  )`,
    q`alter table ats_engagement_drafts add column if not exists call_log_id uuid`,
    q`create unique index if not exists ats_engagement_drafts_owner_call_log_unique on ats_engagement_drafts(owner_id,call_log_id) where call_log_id is not null`,
    q`alter table ats_engagement_drafts add column if not exists approved_url text not null default ''`,
    q`alter table ats_engagement_drafts add column if not exists cross_sell_product text not null default ''`,
    q`alter table ats_engagement_drafts add column if not exists cross_sell_name text not null default ''`,
    q`alter table ats_engagement_drafts add column if not exists primary_name text not null default ''`,
    q`alter table ats_engagement_drafts add column if not exists cross_sell_url text not null default ''`,
    q`alter table ats_engagement_drafts add column if not exists primary_url text not null default ''`,
    q`alter table ats_engagement_drafts add column if not exists primary_benefit text not null default ''`,
    q`alter table ats_engagement_drafts add column if not exists secondary_benefit text not null default ''`,

    q`create table if not exists ats_dialer_configs (
    id uuid primary key default gen_random_uuid(),
    owner_id uuid not null,
    name text not null,
    provider text not null default 'custom_rest',
    api_endpoint text not null default '',
    caller_id text not null default '',
    webhook_secret text not null default '',
    max_retry_attempts integer not null default 3,
    cooldown_minutes integer not null default 120,
    status text not null default 'active',
    last_heartbeat_at timestamptz,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
  )`,
    q`alter table ats_dialer_configs add column if not exists api_base_url text not null default ''`,
    q`alter table ats_dialer_configs add column if not exists api_endpoint text not null default ''`,
    q`alter table ats_dialer_configs add column if not exists caller_id text not null default ''`,
    q`alter table ats_dialer_configs add column if not exists max_retry_attempts integer not null default 3`,
    q`alter table ats_dialer_configs add column if not exists cooldown_minutes integer not null default 120`,
    q`alter table ats_dialer_configs add column if not exists last_heartbeat_at timestamptz`,
    q`alter table ats_dialer_configs add column if not exists updated_at timestamptz not null default now()`,
    q`update ats_dialer_configs set api_endpoint=api_base_url where api_endpoint='' and api_base_url<>''`,

    q`create table if not exists ats_agent_roster (
    id uuid primary key default gen_random_uuid(),
    owner_id uuid not null,
    agent_name text not null,
    agent_phone text not null default '',
    extension text not null default '',
    assigned_products jsonb not null default '[]'::jsonb,
    languages jsonb not null default '["English","Hindi"]'::jsonb,
    availability text not null default 'online',
    daily_call_target integer not null default 50,
    updated_at timestamptz not null default now(),
    unique(owner_id, agent_name)
  )`,
    q`alter table ats_agent_roster add column if not exists agent_code text not null default ''`,
    q`alter table ats_agent_roster add column if not exists name text not null default ''`,
    q`alter table ats_agent_roster add column if not exists phone text not null default ''`,
    q`alter table ats_agent_roster add column if not exists product_focus text not null default 'General'`,
    q`alter table ats_agent_roster add column if not exists status text not null default 'available'`,
    q`alter table ats_agent_roster add column if not exists agent_name text not null default ''`,
    q`alter table ats_agent_roster add column if not exists agent_phone text not null default ''`,
    q`alter table ats_agent_roster add column if not exists extension text not null default ''`,
    q`alter table ats_agent_roster add column if not exists assigned_products jsonb not null default '[]'::jsonb`,
    q`alter table ats_agent_roster add column if not exists languages jsonb not null default '["English","Hindi"]'::jsonb`,
    q`alter table ats_agent_roster add column if not exists availability text not null default 'online'`,
    q`alter table ats_agent_roster add column if not exists daily_call_target integer not null default 50`,
    q`alter table ats_agent_roster add column if not exists updated_at timestamptz not null default now()`,
    q`update ats_agent_roster set agent_name=coalesce(nullif(agent_name,''),nullif(name,''),nullif(agent_code,''),'Agent-'||id::text) where agent_name=''`,
    q`update ats_agent_roster a set agent_name=a.agent_name || ' (' || coalesce(nullif(a.agent_code,''),a.id::text) || ')' where exists (select 1 from ats_agent_roster b where b.owner_id=a.owner_id and b.agent_name=a.agent_name and b.id<a.id)`,
    q`update ats_agent_roster set agent_phone=phone where agent_phone='' and phone<>''`,
    q`create unique index if not exists ats_agent_roster_owner_name_unique on ats_agent_roster(owner_id,agent_name)`,

    q`create table if not exists ats_call_logs (
    id uuid primary key default gen_random_uuid(),
    owner_id uuid not null,
    lead_id uuid,
    dialer_config_id uuid,
    product text not null,
    agent_name text not null,
    customer_phone text not null,
    direction text not null default 'outbound',
    call_status text not null default 'completed',
    disposition text not null default '',
    duration_seconds integer not null default 0,
    recording_url text not null default '',
    notes text not null default '',
    callback_at timestamptz,
    created_at timestamptz not null default now()
  )`,
    // Align both the original migration schema and the current CRM schema.
    q`alter table ats_call_logs add column if not exists external_call_id text not null default ''`,
    q`alter table ats_call_logs add column if not exists provider_call_id text not null default ''`,
    q`alter table ats_call_logs add column if not exists lead_name text not null default ''`,
    q`alter table ats_call_logs add column if not exists phone text not null default ''`,
    q`alter table ats_call_logs add column if not exists customer_phone text not null default ''`,
    q`alter table ats_call_logs add column if not exists dialer_config_id uuid`,
    q`alter table ats_call_logs add column if not exists call_status text not null default 'completed'`,
    q`alter table ats_call_logs add column if not exists callback_at timestamptz`,
    q`alter table ats_call_logs add column if not exists started_at timestamptz not null default now()`,
    q`alter table ats_call_logs add column if not exists automation_job_id uuid`,
    q`alter table ats_call_logs add column if not exists call_intelligence_status text not null default 'awaiting_recording'`,
    q`alter table ats_call_logs add column if not exists call_intelligence_error text not null default ''`,
    q`alter table ats_call_logs add column if not exists transcript text not null default ''`,
    q`alter table ats_call_logs add column if not exists overall_score numeric(4,2)`,
    q`alter table ats_call_logs add column if not exists call_categorisation text not null default ''`,
    q`alter table ats_call_logs add column if not exists conversion_readiness text not null default ''`,
    q`alter table ats_call_logs add column if not exists engagement_draft_status text not null default 'not_requested'`,
    q`alter table ats_call_logs add column if not exists engagement_draft_error text not null default ''`,
    q`update ats_call_logs set customer_phone=phone where customer_phone='' and phone<>''`,
    q`update ats_call_logs set phone=customer_phone where phone='' and customer_phone<>''`,
    q`DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM (SELECT owner_id, external_call_id FROM ats_call_logs WHERE external_call_id <> '' GROUP BY owner_id, external_call_id HAVING COUNT(*) > 1) duplicates) THEN CREATE UNIQUE INDEX IF NOT EXISTS ats_call_logs_owner_external_unique ON ats_call_logs(owner_id, external_call_id) WHERE external_call_id <> ''; END IF; END $$`,
    q`create index if not exists ats_call_logs_owner_product_created_idx on ats_call_logs(owner_id, product, created_at desc)`,
    q`DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM (SELECT owner_id, provider_call_id FROM ats_call_logs WHERE provider_call_id <> '' GROUP BY owner_id, provider_call_id HAVING COUNT(*) > 1) duplicates) THEN CREATE UNIQUE INDEX IF NOT EXISTS ats_call_logs_owner_provider_call_unique ON ats_call_logs(owner_id, provider_call_id) WHERE provider_call_id <> ''; END IF; END $$`,

    q`create table if not exists ats_knowledge_base (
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
  )`,

    // Starter entries carry the same ids in every account, so an id is only
    // unique within its owner. With the id alone as key, the first account to
    // sign in owned the starter entries and nobody else could store them.
    q`DO $$ BEGIN IF (SELECT array_length(conkey, 1) FROM pg_constraint WHERE conrelid = 'ats_knowledge_base'::regclass AND contype = 'p') = 1 THEN ALTER TABLE ats_knowledge_base DROP CONSTRAINT ats_knowledge_base_pkey, ADD PRIMARY KEY (owner_id, id); END IF; END $$`,

    q`create table if not exists ats_activity_logs (
    id text primary key,
    owner_id uuid not null,
    agent_name text not null default '',
    module text not null,
    product text not null default 'General',
    details jsonb not null default '{}'::jsonb,
    created_at timestamptz not null default now()
  )`,
    q`create table if not exists ats_call_recordings (
    id uuid primary key default gen_random_uuid(),
    owner_id uuid not null,
    activity_id text not null,
    mime_type text not null,
    audio_data_uri text not null,
    byte_size bigint not null default 0,
    recording_scope text not null default 'full',
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    unique(owner_id, activity_id)
  )`,
    q`create index if not exists ats_call_recordings_owner_created_idx on ats_call_recordings(owner_id, created_at desc)`,

    q`create table if not exists ats_campaigns (
    id uuid primary key default gen_random_uuid(),
    owner_id uuid not null,
    name text not null,
    product text not null,
    cohort text not null default 'General',
    channel text not null default 'whatsapp',
    objective text not null default '',
    offer_code text not null default '',
    status text not null default 'draft',
    frequency_cap_24h integer not null default 2,
    scheduled_at timestamptz,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
  )`,

    q`create table if not exists ats_communication_ledger (
    id uuid primary key default gen_random_uuid(),
    owner_id uuid not null,
    lead_id uuid not null,
    campaign_id uuid,
    product text not null,
    channel text not null,
    purpose text not null default 'follow_up',
    content_hash text not null default '',
    body_preview text not null default '',
    approval_status text not null default 'pending_review',
    delivery_status text not null default 'draft',
    provider_message_id text not null default '',
    failure_reason text not null default '',
    sent_at timestamptz,
    created_at timestamptz not null default now()
  )`,

    q`create table if not exists ats_product_offers (
    id uuid primary key default gen_random_uuid(),
    owner_id uuid not null,
    product text not null,
    code text not null,
    title text not null,
    segment text not null default 'B2C',
    plan_tier text not null default '',
    discount_summary text not null default '',
    cohort_eligibility jsonb not null default '[]'::jsonb,
    b2b_min_seats integer,
    b2b_max_seats integer,
    valid_from date,
    valid_to date,
    checkout_url text not null default '',
    script_talking_point text not null default '',
    terms text not null default '',
    active boolean not null default true,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    unique(owner_id, product, code)
  )`,

    q`create table if not exists ats_crm_cases (
    id uuid primary key default gen_random_uuid(),
    owner_id uuid not null,
    lead_id uuid not null,
    product text not null,
    subject text not null,
    description text not null default '',
    severity text not null default 'medium',
    status text not null default 'open',
    assigned_agent text not null default '',
    resolution_notes text not null default '',
    sla_due_at timestamptz,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
  )`,

    q`create table if not exists ats_crm_db_links (
    id uuid primary key default gen_random_uuid(),
    owner_id uuid not null,
    name text not null,
    db_type text not null,
    connection_url text not null,
    api_key text not null default '',
    table_or_endpoint text not null default '',
    custom_query text not null default '',
    data_path text not null default '',
    column_mapping jsonb not null default '{}'::jsonb,
    default_product text not null default 'ET',
    default_source text not null default 'Database Sync',
    last_synced_at timestamptz,
    last_sync_count integer not null default 0,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
  )`,

    q`alter table ats_crm_db_links add column if not exists db_schema text not null default 'public'`,
    q`alter table ats_crm_db_links add column if not exists api_key_header text not null default 'Authorization'`,

    // Compatibility migration: older Post-call Engagement builds created a
    // different ledger shape. Add the canonical CRM columns without dropping
    // historical recipient, subject, body, direction or metadata fields.
    q`alter table ats_communication_ledger add column if not exists product text not null default 'General'`,
    q`alter table ats_communication_ledger add column if not exists purpose text not null default 'follow_up'`,
    q`alter table ats_communication_ledger add column if not exists content_hash text not null default ''`,
    q`alter table ats_communication_ledger add column if not exists body_preview text not null default ''`,
    q`alter table ats_communication_ledger add column if not exists approval_status text not null default 'pending_review'`,
    q`alter table ats_communication_ledger add column if not exists delivery_status text not null default 'draft'`,
    q`alter table ats_communication_ledger add column if not exists provider_message_id text not null default ''`,
    q`alter table ats_communication_ledger add column if not exists failure_reason text not null default ''`,
    q`alter table ats_communication_ledger add column if not exists sent_at timestamptz`,
    q`alter table ats_communication_ledger add column if not exists draft_id uuid`,
    q`create unique index if not exists ats_communication_ledger_owner_draft_content_unique on ats_communication_ledger(owner_id,draft_id,content_hash) where draft_id is not null and content_hash <> ''`,

    q`create table if not exists schema_migrations (
    version text primary key,
    applied_at timestamptz not null default now()
  )`,

    q`insert into schema_migrations (version) values ('0001_crm_dialer_kb_schema'), ('0002_activity_logs_and_rbac'), ('0003_campaigns_and_comm_ledger'), ('0004_crm_db_links'), ('0005_engagement_ledger_compatibility'), ('0006_engagement_drafts'), ('0007_engagement_cross_sell_context'), ('0008_engagement_primary_display_name'), ('0009_engagement_approval_idempotency'), ('0010_persistent_call_recordings'), ('0011_offers_and_cases') on conflict (version) do nothing`,

    q`create index if not exists ats_crm_leads_owner_updated_idx on ats_crm_leads(owner_id, updated_at desc)`,
    q`create index if not exists ats_crm_events_owner_lead_created_idx on ats_crm_events(owner_id, lead_id, created_at desc)`,
    q`create index if not exists ats_crm_tasks_owner_created_idx on ats_crm_tasks(owner_id, created_at desc)`,
    q`create index if not exists ats_automation_jobs_owner_created_idx on ats_automation_jobs(owner_id, created_at desc)`,
    q`create index if not exists ats_engagement_drafts_owner_created_idx on ats_engagement_drafts(owner_id, created_at desc)`,
    q`create index if not exists ats_crm_cases_owner_lead_idx on ats_crm_cases(owner_id, lead_id, status)`,
    q`create index if not exists ats_product_offers_owner_product_active_idx on ats_product_offers(owner_id, product, active)`,
];
