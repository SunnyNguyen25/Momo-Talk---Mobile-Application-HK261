-- Let each signed-in account manage only its own encrypted Gemini key.
-- The backend encrypts/decrypts the value; the client never receives it.
grant select, insert, update, delete on public.user_gemini_keys to authenticated;

drop policy if exists "user_gemini_keys: own" on public.user_gemini_keys;
create policy "user_gemini_keys: own" on public.user_gemini_keys
  for all to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));
