-- SVR Prospect initial schema (multi-tenant, RLS deny-by-default)
create extension if not exists "uuid-ossp";
create extension if not exists "pgcrypto";

create table organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text unique not null,
  plan text not null default 'free',
  created_at timestamptz not null default now()
);

create table users (
  id uuid primary key,
  email text unique not null,
  created_at timestamptz not null default now()
);

create table memberships (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  user_id uuid not null references users(id) on delete cascade,
  role text not null,
  created_at timestamptz not null default now(),
  unique (organization_id, user_id)
);

create table businesses (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  legal_name text not null,
  trade_name text,
  country text not null default 'BR',
  state text,
  city text,
  neighborhood text,
  address text,
  phone text,
  email text,
  website text,
  cnae text,
  segment text,
  size text,
  status text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_businesses_org on businesses(organization_id);
create index idx_businesses_org_status on businesses(organization_id, status, created_at);

create table business_sources (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  business_id uuid not null references businesses(id) on delete cascade,
  source text not null,
  source_ref text,
  license text,
  fetched_at timestamptz not null default now(),
  confidence numeric not null default 0.5
);

create table contacts (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  business_id uuid not null references businesses(id) on delete cascade,
  name text,
  role text,
  email text,
  phone text,
  channel text,
  consent_status text not null default 'unknown',
  created_at timestamptz not null default now()
);

create table contact_permissions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  contact_id uuid not null references contacts(id) on delete cascade,
  scope text not null,
  granted_at timestamptz,
  revoked_at timestamptz,
  evidence_ref text
);

create table website_audits (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  business_id uuid not null references businesses(id) on delete cascade,
  url text,
  status text not null,
  http_status int,
  lighthouse jsonb,
  responsiveness_score int,
  accessibility_score int,
  evidence jsonb not null default '{}',
  checked_at timestamptz not null default now()
);

create table lead_scores (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  business_id uuid not null references businesses(id) on delete cascade,
  commercial_score int not null,
  confidence int not null,
  reasons jsonb not null default '[]',
  version text not null,
  created_at timestamptz not null default now()
);

create table leads (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  business_id uuid not null references businesses(id) on delete cascade,
  stage text not null default 'discovered',
  owner_id uuid references users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, business_id)
);

create table campaigns (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  name text not null,
  channel text not null,
  status text not null default 'draft',
  idempotency_key text,
  created_at timestamptz not null default now(),
  unique (organization_id, idempotency_key)
);

create table messages (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  campaign_id uuid references campaigns(id),
  contact_id uuid references contacts(id),
  body text not null,
  status text not null default 'draft',
  external_id text,
  created_at timestamptz not null default now()
);

create table conversations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  contact_id uuid references contacts(id),
  channel text not null,
  status text not null default 'open',
  created_at timestamptz not null default now()
);

create table integrations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  provider text not null,
  status text not null default 'disconnected',
  scopes text[] not null default '{}',
  encrypted_tokens bytea,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table workflows (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  name text not null,
  definition jsonb not null,
  version int not null default 1,
  status text not null default 'draft',
  created_at timestamptz not null default now()
);

create table workflow_runs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  workflow_id uuid not null references workflows(id) on delete cascade,
  status text not null default 'pending',
  started_at timestamptz,
  finished_at timestamptz,
  error text
);

create table jobs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  type text not null,
  status text not null default 'pending',
  progress int not null default 0,
  error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table proposals (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  lead_id uuid references leads(id),
  title text not null,
  amount numeric,
  status text not null default 'draft',
  created_at timestamptz not null default now()
);

create table deals (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  proposal_id uuid references proposals(id),
  stage text not null default 'open',
  value numeric,
  closed_at timestamptz,
  created_at timestamptz not null default now()
);

create table subscriptions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  plan text not null,
  status text not null default 'active',
  created_at timestamptz not null default now()
);

create table usage_records (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  metric text not null,
  value int not null,
  recorded_at timestamptz not null default now()
);

create table audit_logs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid,
  actor_id uuid,
  action text not null,
  resource text,
  metadata jsonb not null default '{}',
  created_at timestamptz not null default now()
);

create table security_events (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid,
  type text not null,
  severity text not null,
  details jsonb not null default '{}',
  created_at timestamptz not null default now()
);

create table suppression_list (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  contact_ref text not null,
  reason text not null,
  created_at timestamptz not null default now(),
  unique (organization_id, contact_ref)
);

-- extra tables from caderno
create table search_runs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  filters jsonb not null,
  status text not null default 'pending',
  created_at timestamptz not null default now()
);

create table workflow_versions (
  id uuid primary key default gen_random_uuid(),
  workflow_id uuid not null references workflows(id) on delete cascade,
  version int not null,
  definition jsonb not null,
  created_at timestamptz not null default now()
);

create table message_attempts (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null references messages(id) on delete cascade,
  attempt int not null,
  status text not null,
  error text,
  created_at timestamptz not null default now()
);

create table webhook_events (
  id uuid primary key default gen_random_uuid(),
  provider text not null,
  external_id text not null,
  payload jsonb not null,
  received_at timestamptz not null default now(),
  unique (provider, external_id)
);

create table consent_evidence (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  contact_id uuid references contacts(id),
  type text not null,
  evidence jsonb not null,
  recorded_at timestamptz not null default now()
);

create table retention_jobs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  target text not null,
  status text not null default 'pending',
  created_at timestamptz not null default now()
);

create table feature_flags (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid,
  key text not null,
  enabled boolean not null default false,
  created_at timestamptz not null default now()
);

-- RLS deny-by-default
alter table organizations enable row level security;
alter table memberships enable row level security;
alter table businesses enable row level security;
alter table business_sources enable row level security;
alter table contacts enable row level security;
alter table contact_permissions enable row level security;
alter table website_audits enable row level security;
alter table lead_scores enable row level security;
alter table leads enable row level security;
alter table campaigns enable row level security;
alter table messages enable row level security;
alter table conversations enable row level security;
alter table integrations enable row level security;
alter table workflows enable row level security;
alter table workflow_runs enable row level security;
alter table jobs enable row level security;
alter table proposals enable row level security;
alter table deals enable row level security;
alter table subscriptions enable row level security;
alter table usage_records enable row level security;
alter table audit_logs enable row level security;
alter table security_events enable row level security;
alter table suppression_list enable row level security;
alter table search_runs enable row level security;
alter table workflow_versions enable row level security;
alter table message_attempts enable row level security;
alter table webhook_events enable row level security;
alter table consent_evidence enable row level security;
alter table retention_jobs enable row level security;
alter table feature_flags enable row level security;

-- helper: organization ids for current user
create or replace function current_org_ids() returns setof uuid as $$
  select organization_id from memberships where user_id = auth.uid();
$$ language sql stable security definer;

-- deny-by-default policies (read only own org)
do $$
declare t text;
begin
  for t in select unnest(array['businesses','business_sources','contacts','contact_permissions','website_audits','lead_scores','leads','campaigns','messages','conversations','integrations','workflows','workflow_runs','jobs','proposals','deals','subscriptions','usage_records','audit_logs','security_events','suppression_list','search_runs','consent_evidence','retention_jobs']) loop
    execute format('create policy %I_org on %I for all using (organization_id in (select current_org_ids())) with check (organization_id in (select current_org_ids()))', t, t);
  end loop;
end $$;

create policy memberships_org on memberships for all using (organization_id in (select current_org_ids())) with check (organization_id in (select current_org_ids()));
create policy feature_flags_org on feature_flags for all using (organization_id is null or organization_id in (select current_org_ids())) with check (organization_id is null or organization_id in (select current_org_ids()));
