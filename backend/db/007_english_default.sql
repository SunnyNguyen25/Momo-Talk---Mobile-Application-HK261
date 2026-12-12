-- Existing projects: make English the default without changing any card or category labels.
alter table public.profiles alter column language set default 'en';
update public.profiles set language = 'en' where language <> 'en';
