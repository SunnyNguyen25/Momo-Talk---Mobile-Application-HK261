# Database scripts

Run these in the Supabase Dashboard -> SQL Editor, in order, on a new project:

1. `001_schema.sql`: tables (`profiles`, `categories`, `cards`), triggers, row level security, the `child_cards` view and the storage buckets (`symbols`, `personal`).
2. `003_switch_to_arasaac.sql`: renames the image columns from OpenSymbols to ARASAAC and recreates the `child_cards` view.
3. `004_category_arasaac_images.sql`: adds the selected ARASAAC pictogram ID and image URL to categories.
4. `005_gemini_key_state.sql`: stores disabled shared Gemini key IDs, never key values.
5. `006_user_gemini_keys.sql`: stores encrypted account-linked Gemini keys.
6. `007_english_default.sql`: sets English for existing and new profiles; it does not edit card or category labels.
7. `008_user_gemini_keys_rls.sql`: allows each signed-in account to manage only its own encrypted key.
8. `009_multiple_user_gemini_keys.sql`: keeps existing keys and allows up to ten encrypted keys per account. Run this before deploying the matching backend code.
9. `010_english_sentence_words.sql`: adds a few built-in English grammar cards so AI can form complete sentences while using only database cards; existing labels are unchanged.

The header of `003` says it runs "after 001 and 002", but there is no `002` file in this folder. If one exists (for example seed data for the built-in categories and cards), add it here as `002_*.sql`.

Never put the database password or the `sb_secret_...` key in the repo or APK. Account-linked Gemini keys use the user's access token and RLS; the backend encrypts them before writing to Supabase. A server-only secret key is optional for persistent shared-key disable status.
