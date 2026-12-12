-- Gemini API keys supplied in Profile, encrypted by the backend before storage.
-- Run 008_user_gemini_keys_rls.sql afterward to allow each account to use its own row.
create table if not exists public.user_gemini_keys (
  owner_id uuid primary key references auth.users (id) on delete cascade,
  encrypted_key text not null,
  disabled boolean not null default false,
  reason text,
  updated_at timestamptz not null default now()
);

alter table public.user_gemini_keys enable row level security;
revoke all on public.user_gemini_keys from anon, authenticated;
grant select, insert, update, delete on public.user_gemini_keys to service_role;
