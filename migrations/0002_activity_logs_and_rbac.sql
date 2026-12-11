-- 0002_activity_logs_and_rbac.sql
-- Server-side activity audit log and role-based access control columns.

create table if not exists ats_activity_logs (
  id text primary key,
  owner_id uuid not null,
  agent_name text not null default '',
  module text not null,
  product text not null default 'General',
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_ats_activity_logs_owner_created
  on ats_activity_logs (owner_id, created_at desc);

alter table if exists auth_users
  add column if not exists role text not null default 'agent';

insert into schema_migrations (version) values ('0002_activity_logs_and_rbac')
on conflict (version) do nothing;
