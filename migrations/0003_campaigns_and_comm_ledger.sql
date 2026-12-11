-- 0003_campaigns_and_comm_ledger.sql
-- Product-specific campaigns and unified omnichannel communication ledger.

create table if not exists ats_campaigns (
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
);

create table if not exists ats_communication_ledger (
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
);

create index if not exists idx_ats_comm_ledger_lead
  on ats_communication_ledger (owner_id, lead_id, created_at desc);

insert into schema_migrations (version) values ('0003_campaigns_and_comm_ledger')
on conflict (version) do nothing;
