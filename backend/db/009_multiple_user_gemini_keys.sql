-- Keep the existing encrypted key while allowing more than one key per account.
-- Run after 008_user_gemini_keys_rls.sql.
alter table public.user_gemini_keys
  add column if not exists id uuid default gen_random_uuid(),
  add column if not exists created_at timestamptz not null default now();

update public.user_gemini_keys set id = gen_random_uuid() where id is null;
alter table public.user_gemini_keys alter column id set not null;

alter table public.user_gemini_keys
  drop constraint if exists user_gemini_keys_pkey;
alter table public.user_gemini_keys
  add constraint user_gemini_keys_pkey primary key (id);

create index if not exists user_gemini_keys_owner_created_idx
  on public.user_gemini_keys (owner_id, created_at, id);
