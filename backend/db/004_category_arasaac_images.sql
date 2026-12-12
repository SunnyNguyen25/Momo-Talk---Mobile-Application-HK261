-- Store the selected ARASAAC pictogram for each category.
-- Run once after 003_switch_to_arasaac.sql.
begin;

alter table public.categories
  add column arasaac_id integer,
  add column image_url text;

alter table public.categories
  add constraint categories_arasaac_image_consistent check (
    (arasaac_id is null and image_url is null)
    or (arasaac_id > 0 and image_url is not null)
  );

-- Built-in categories. Caregiver examples such as vidu and vidu1 are untouched.
update public.categories as category
set arasaac_id = picture.arasaac_id,
    image_url = 'https://static.arasaac.org/pictograms/' || picture.arasaac_id || '/' || picture.arasaac_id || '_500.png'
from (values
  ('10000000-0000-0000-0000-000000000001'::uuid, 37160), -- Cần thiết / Needs
  ('10000000-0000-0000-0000-000000000002'::uuid, 4610),  -- Đồ ăn / Food
  ('10000000-0000-0000-0000-000000000003'::uuid, 4575),  -- Đồ uống / Drinks
  ('10000000-0000-0000-0000-000000000004'::uuid, 12359), -- Cảm xúc / Feelings
  ('10000000-0000-0000-0000-000000000005'::uuid, 7116),  -- Người / People
  ('10000000-0000-0000-0000-000000000006'::uuid, 8008),  -- Hoạt động / Activities
  ('10000000-0000-0000-0000-000000000007'::uuid, 32598), -- Nơi chốn / Places
  ('10000000-0000-0000-0000-000000000008'::uuid, 11318)  -- Đồ vật / Things
) as picture(category_id, arasaac_id)
where category.id = picture.category_id
  and category.owner_id is null;

commit;
