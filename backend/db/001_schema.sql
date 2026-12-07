-- =====================================================================
-- MomoTalk - database schema (child side: categories + communication cards)
-- Paste into Supabase Dashboard -> SQL Editor -> Run.
--
-- Model (follows the UI in Section 6 of the report):
--   profiles    1 row per account (linked to Supabase Auth's auth.users)
--   categories  built-in (owner_id IS NULL) or created by a caregiver
--   cards       built-in (owner_id IS NULL) or created by a caregiver
--
-- Images:
--   * Built-in cards: images found on OpenSymbols, downloaded once into the
--     public "symbols" bucket (scripts/fetch_opensymbols.py does this).
--   * Custom cards: either an OpenSymbols image (suggested by the backend)
--     or a photo uploaded by the caregiver to the private "personal" bucket.
-- =====================================================================
create extension if not exists pgcrypto;  -- gen_random_uuid()
-- ---------------------------------------------------------------------
-- 1. PROFILES  (the "users" table; passwords live in auth.users, not here)
-- ---------------------------------------------------------------------
create table public.profiles (
  id            uuid primary key references auth.users (id) on delete cascade,
  email         text,
  full_name     text check (char_length(full_name) <= 100),
  avatar_path   text,                                    -- path in "personal" bucket
  language      text not null default 'vi' check (language in ('vi', 'en')),
  grid_columns  smallint not null default 4 check (grid_columns in (3, 4, 6)),  -- Settings screen
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
-- ---------------------------------------------------------------------
-- 2. CATEGORIES
-- ---------------------------------------------------------------------
create table public.categories (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid references public.profiles (id) on delete cascade,  -- NULL = built-in
  name_vi     text check (char_length(name_vi) between 1 and 40),
  name_en     text check (char_length(name_en) between 1 and 40),
  sort_order  integer not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint categories_has_name check (name_vi is not null or name_en is not null)
);
-- A caregiver can't create two categories with the same name.
create unique index categories_owner_name_vi_uniq
  on public.categories (coalesce(owner_id, '00000000-0000-0000-0000-000000000000'::uuid), lower(name_vi))
  where name_vi is not null;
create unique index categories_owner_name_en_uniq
  on public.categories (coalesce(owner_id, '00000000-0000-0000-0000-000000000000'::uuid), lower(name_en))
  where name_en is not null;
-- ---------------------------------------------------------------------
-- 3. CARDS  (communication cards / symbols)
-- ---------------------------------------------------------------------
create table public.cards (
  id            uuid primary key default gen_random_uuid(),
  owner_id      uuid references public.profiles (id) on delete cascade,     -- NULL = built-in
  category_id   uuid references public.categories (id) on delete set null,  -- NULL = "uncategorised"
  -- Caption shown on the card, spoken by TTS, sent to the AI.
  label_vi      text check (char_length(label_vi) between 1 and 60),
  label_en      text check (char_length(label_en) between 1 and 60),
  -- Used by the local clarity rules (report Section 4.2.4).
  -- NULL for custom cards (the Add New Card popup doesn't ask) -> treat as 'object'.
  word_type     text check (word_type in
                  ('person', 'action', 'object', 'feeling', 'place', 'descriptor', 'expression')),
  -- ---- image ----
  image_source  text not null default 'none'
                  check (image_source in ('opensymbols', 'upload', 'none')),
  storage_bucket text check (storage_bucket in ('symbols', 'personal')),
  storage_path  text,          -- e.g. 'opensymbols/water.png' or '<user-id>/<uuid>.jpg'
  -- OpenSymbols metadata (kept for attribution + licence checks)
  os_symbol_id  bigint,        -- "id" from the OpenSymbols API
  os_repo_key   text,          -- e.g. 'arasaac', 'mulberry', 'twemoji'
  os_image_url  text,          -- original OpenSymbols URL (backup / re-download)
  license       text,          -- e.g. 'CC BY-NC-SA'
  license_url   text,
  author        text,
  author_url    text,
  sort_order    integer not null default 0,
  is_hidden     boolean not null default false,   -- caregiver can hide own cards without deleting
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint cards_has_label check (label_vi is not null or label_en is not null),
  constraint cards_image_consistent check (
       (image_source = 'none'        and storage_path is null)
    or (image_source = 'upload'      and storage_bucket = 'personal' and storage_path is not null)
    or (image_source = 'opensymbols' and (storage_path is not null or os_image_url is not null))
  ),
  constraint cards_storage_pair check ((storage_bucket is null) = (storage_path is null))
);
create index cards_owner_idx    on public.cards (owner_id);
create index cards_category_idx on public.cards (category_id);
create index categories_owner_idx on public.categories (owner_id);
-- ---------------------------------------------------------------------
-- 4. INTEGRITY TRIGGERS
-- ---------------------------------------------------------------------
-- 4a. Keep updated_at fresh.
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;
create trigger profiles_updated_at   before update on public.profiles
  for each row execute function public.set_updated_at();
create trigger categories_updated_at before update on public.categories
  for each row execute function public.set_updated_at();
create trigger cards_updated_at      before update on public.cards
  for each row execute function public.set_updated_at();
-- 4b. A card may only go in a built-in category or one owned by the card's owner.
--     (Built-in cards may only go in built-in categories.)
-- security definer: must see ALL categories, otherwise RLS hides other users'
-- categories from this lookup and the check silently passes.
create or replace function public.check_card_category()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  cat_owner uuid;
  cat_found boolean;
begin
  if new.category_id is null then
    return new;
  end if;
  select true, owner_id into cat_found, cat_owner from public.categories where id = new.category_id;
  if not found then
    return new;  -- the foreign key will reject an unknown id
  end if;
  if cat_owner is not null and cat_owner is distinct from new.owner_id then
    raise exception 'Card cannot use a category owned by another user'
      using errcode = '42501';
  end if;
  return new;
end $$;
create trigger cards_check_category before insert or update of category_id, owner_id
  on public.cards for each row execute function public.check_card_category();
-- 4c. Create a profile automatically when someone signs up (email, Google, Facebook).
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, full_name)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name')
  );
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();
-- ---------------------------------------------------------------------
-- 5. ROW LEVEL SECURITY
--    Read: built-in rows + your own rows.  Write: only your own rows.
--    Built-in rows can only be changed from the SQL editor / service role.
-- ---------------------------------------------------------------------
alter table public.profiles   enable row level security;
alter table public.categories enable row level security;
alter table public.cards      enable row level security;
create policy "profiles: read own"   on public.profiles for select to authenticated
  using (id = auth.uid());
create policy "profiles: update own" on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());
create policy "categories: read built-in and own" on public.categories for select to authenticated
  using (owner_id is null or owner_id = auth.uid());
create policy "categories: insert own" on public.categories for insert to authenticated
  with check (owner_id = auth.uid());
create policy "categories: update own" on public.categories for update to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy "categories: delete own" on public.categories for delete to authenticated
  using (owner_id = auth.uid());
create policy "cards: read built-in and own" on public.cards for select to authenticated
  using (owner_id is null or owner_id = auth.uid());
create policy "cards: insert own" on public.cards for insert to authenticated
  with check (owner_id = auth.uid());
create policy "cards: update own" on public.cards for update to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy "cards: delete own" on public.cards for delete to authenticated
  using (owner_id = auth.uid());
-- ---------------------------------------------------------------------
-- 6. CONVENIENCE VIEW for Child Mode: one query gets everything to show.
--    security_invoker = true -> the view obeys the RLS policies above.
-- ---------------------------------------------------------------------
create view public.child_cards with (security_invoker = true) as
select
  c.id,
  c.owner_id,
  c.owner_id is null                       as is_builtin,
  c.category_id,
  coalesce(cat.name_vi, cat.name_en)       as category_name_vi,
  coalesce(cat.name_en, cat.name_vi)       as category_name_en,
  coalesce(c.label_vi, c.label_en)         as label_vi,
  coalesce(c.label_en, c.label_vi)         as label_en,
  coalesce(c.word_type, 'object')          as word_type,
  c.image_source,
  c.storage_bucket,
  c.storage_path,
  c.os_image_url,
  c.license,
  c.author,
  c.sort_order
from public.cards c
left join public.categories cat on cat.id = c.category_id
where not c.is_hidden;
-- ---------------------------------------------------------------------
-- 7. STORAGE BUCKETS + POLICIES
--    symbols  : public, read-only for apps (built-in OpenSymbols images)
--    personal : private, each user only touches files under "<their-id>/..."
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('symbols',  'symbols',  true,  2097152, array['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml']),
  ('personal', 'personal', false, 2097152, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do nothing;
create policy "personal: read own files" on storage.objects for select to authenticated
  using (bucket_id = 'personal' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "personal: upload own files" on storage.objects for insert to authenticated
  with check (bucket_id = 'personal' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "personal: update own files" on storage.objects for update to authenticated
  using (bucket_id = 'personal' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "personal: delete own files" on storage.objects for delete to authenticated
  using (bucket_id = 'personal' and (storage.foldername(name))[1] = auth.uid()::text);
-- (No write policies on "symbols": only the service-role script can upload there.)
