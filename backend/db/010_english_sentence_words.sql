-- Small built-in words needed to turn card fragments into complete English sentences.
-- Existing card labels are untouched. Safe to run more than once.
insert into public.cards (id, label_en, word_type, sort_order)
select additions.id, additions.label_en, additions.word_type, additions.sort_order
from (values
  ('35be3a7b-e99c-5c6d-9488-3703c55376dd'::uuid, 'the',  'descriptor', 10001),
  ('fbac23f2-632b-5f9f-8ef1-6e765ccd80ae'::uuid, 'a',    'descriptor', 10002),
  ('2c73eb2c-69d1-5e77-a4fd-1ce5eea558f3'::uuid, 'has',  'action',     10003),
  ('829941c0-f711-5637-9327-dad2ce8cb5fb'::uuid, 'is',   'action',     10004),
  ('2bd71d99-3bca-5817-b396-6513c43095ea'::uuid, 'am',   'action',     10005),
  ('f9247a14-c3c8-5d0b-ab6d-0d4129f8d059'::uuid, 'with', 'descriptor', 10006),
  ('8450d4a4-03cd-582c-a948-9ce2be2efb53'::uuid, 'to',   'descriptor', 10007),
  ('78a22c46-d1cd-572b-a314-6ccd2d34be80'::uuid, 'have', 'action',     10008),
  ('8f6064f2-250d-51ee-9504-7f275c2a6526'::uuid, 'see',  'action',     10009)
) as additions(id, label_en, word_type, sort_order)
where not exists (
  select 1 from public.cards existing
  where existing.owner_id is null and lower(existing.label_en) = additions.label_en
)
on conflict (id) do nothing;
