-- =====================================================================
-- MomoTalk - switch the image source from OpenSymbols to ARASAAC.
-- Run once in the SQL Editor, after 001 and 002.
-- Renames the OpenSymbols-specific columns to neutral names.
-- =====================================================================
alter table public.cards rename column os_symbol_id to source_symbol_id;  -- ARASAAC pictogram _id
alter table public.cards rename column os_repo_key  to source_repo;       -- 'arasaac'
alter table public.cards rename column os_image_url to source_image_url;  -- original ARASAAC URL
-- Allow 'arasaac' as an image source (keep 'opensymbols' in case you add it later).
alter table public.cards drop constraint cards_image_source_check;
alter table public.cards add constraint cards_image_source_check
  check (image_source in ('arasaac', 'opensymbols', 'upload', 'none'));
alter table public.cards drop constraint cards_image_consistent;
alter table public.cards add constraint cards_image_consistent check (
     (image_source = 'none'   and storage_path is null)
  or (image_source = 'upload' and storage_bucket = 'personal' and storage_path is not null)
  or (image_source in ('arasaac', 'opensymbols')
      and (storage_path is not null or source_image_url is not null))
);
-- Recreate the Child Mode view with the new column name.
drop view public.child_cards;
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
  c.source_image_url,
  c.license,
  c.author,
  c.sort_order
from public.cards c
left join public.categories cat on cat.id = c.category_id
where not c.is_hidden;
