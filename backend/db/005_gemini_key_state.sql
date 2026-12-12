-- Server-only status for Gemini keys. Never store the key values here.
create table if not exists public.gemini_key_state (
  key_id text primary key,
  disabled boolean not null default false,
  reason text,
  updated_at timestamptz not null default now()
);

alter table public.gemini_key_state enable row level security;
revoke all on public.gemini_key_state from anon, authenticated;
grant select, insert, update on public.gemini_key_state to service_role;
