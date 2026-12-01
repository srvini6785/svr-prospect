-- SVR Prospect: auth profile layer on top of Supabase Auth
-- user_profiles: local credential + MFA state (Supabase Auth handles identity)
-- auth_sessions: opaque session tokens for the internal API

create table if not exists user_profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  organization_id uuid references organizations(id) on delete set null,
  email text not null,
  password_hash text not null,
  mfa_enabled boolean not null default false,
  mfa_secret text,
  mfa_last_code text,
  failed_attempts int not null default 0,
  locked_until timestamptz,
  created_at timestamptz not null default now(),
  unique (user_id, organization_id)
);

create table if not exists auth_sessions (
  token text primary key,
  user_id uuid not null references users(id) on delete cascade,
  organization_id uuid not null references organizations(id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '8 hours',
  revoked boolean not null default false
);

create index if not exists idx_user_profiles_org on user_profiles(organization_id);
create index if not exists idx_auth_sessions_user on auth_sessions(user_id);
create index if not exists idx_auth_sessions_expires on auth_sessions(expires_at);

-- Existing memberships get a profile-less state; new users created via auth get profiles here.
alter table memberships enable row level security;
