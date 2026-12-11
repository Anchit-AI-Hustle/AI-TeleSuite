-- 0004_crm_db_links.sql
-- External database connections for direct CRM lead syncing & import.

create table if not exists ats_crm_db_links (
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
);

create index if not exists idx_ats_crm_db_links_owner
  on ats_crm_db_links (owner_id, updated_at desc);

insert into schema_migrations (version) values ('0004_crm_db_links')
on conflict (version) do nothing;
