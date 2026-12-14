# MomoTalk backend (FastAPI + Supabase)

The API acts **as the signed-in user**:
each request forwards the caller's Supabase access token, so the Row Level Security policies in
your database decide what the user can see or change. Account Gemini keys are encrypted by the backend and restricted by RLS. A separate Supabase secret key is optional for durable shared-key disable status. Never put that key in the APK or repository.

## Set up the database

Run the scripts in [`db/`](db/README.md) in the Supabase SQL Editor, then create a test user in Supabase Auth.

## Run it

```bash
python -m venv .venv && source .venv/bin/activate      # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env                                    # fill SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY
uvicorn app.main:app --reload
```
For local shared Gemini suggestions, copy `gemini_keys.example.json` to the ignored `gemini_keys.json` and add a key. On Render, create the Secret File at `/etc/secrets/gemini_keys.json`. No Gemini key environment variable is needed.
`GEMINI_MODEL` defaults to `gemini/gemini-3.5-flash-lite`. Without a usable key or when Gemini is unavailable,
the endpoint returns no sentence suggestions.

### Shared and account-linked Gemini keys

Never commit `gemini_keys.json`: use the tracked `gemini_keys.example.json` only as a format template. The backend reads the local ignored file automatically at startup; on Render it reads `/etc/secrets/gemini_keys.json`. Each account can add up to ten private keys in Profile. The backend tries enabled account keys in order, then the shared JSON keys. On Gemini 429 or invalid credentials, it marks only the failing key disabled and tries the next one. A disabled key stays off until you replace it. Keys from one Google Cloud project share the same quota. Keep each shared key in a different project if you need independent project quotas. Never expose shared keys through the mobile app or Docker image.

Run migrations `005_gemini_key_state.sql`, `006_user_gemini_keys.sql`, `008_user_gemini_keys_rls.sql`, `009_multiple_user_gemini_keys.sql`, and `010_english_sentence_words.sql` in order. Migration `010` adds a few English grammar cards; suggestions still use only cards in the database. Set `GEMINI_KEY_ENCRYPTION_KEY` on the backend. Generate it with `python -c 'from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())'` and keep it unchanged on future deploys: changing it makes saved account keys unreadable. Keys entered in Profile by Parent or Child are encrypted before storage, tied to the signed-in account, and never returned to the app. Profile lists each saved key, its status, and a remove control. `SUPABASE_SECRET_KEY` is optional for persistent disabled status of shared keys.

Local and deployed backends using the same Supabase project must use the same `GEMINI_KEY_ENCRYPTION_KEY`. If an existing key appears as unreadable in Profile, entering a Gemini key replaces that unreadable entry with a fresh encrypted value; the account does not need to delete it first. A temporary Gemini service error tries the next key without permanently disabling the current one.
Interactive docs: http://127.0.0.1:8000/docs — click **Authorize** and paste a Supabase access token
(the smoke test script prints how to obtain one by signing in).

## Test it

```bash
pytest                      # Supabase and ARASAAC are mocked; no internet needed
python scripts/smoke_test.py  # against the REAL project (needs TEST_EMAIL / TEST_PASSWORD env vars)
```

## Endpoints (`/api/v1`, all except `health` need `Authorization: Bearer <access token>`)

| Method | Path | Purpose (report screen) |
|---|---|---|
| GET | `/health` | liveness check |
| GET / PATCH | `/me` | profile, language, grid size 3/4/6 (Profile, Settings) |
| PUT | `/me/avatar` | profile picture (multipart `file`) |
| GET / PUT / DELETE | `/me/gemini-key` | inspect, replace or remove the signed-in user's personal Gemini key |
| GET / POST | `/categories` | list built-in + own / create (Add New Category) |
| PATCH / DELETE | `/categories/{id}` | edit / delete own category |
| GET | `/cards?category_id=&q=&limit=&offset=` | cards for Child Mode, category filter, English-label prefix search in Keyboard mode |
| POST | `/cards` | create card (Add New Card); optional `arasaac_id` = suggested picture |
| PATCH / DELETE | `/cards/{id}` | edit / hide / delete own card |
| PUT | `/cards/{id}/image` | upload own photo (JPEG/PNG/WebP, max 2 MB, multipart `file`) |
| GET | `/images/suggestions?q=&lang=` | picture suggestions for a caption (ARASAAC) |
| POST | `/suggestions` | suggest existing cards for selected IDs or a Keyboard query in English; body `{ "selected_ids": [], "language": "en", "query": "" }` |

Responses: `{"success": true, "data": ...}` or `{"success": false, "error": {"code", "message"}}`.
Error codes: `AUTH_TOKEN_MISSING/INVALID/EXPIRED` (401), `ACCESS_DENIED`, `BUILTIN_READ_ONLY` (403),
`*_NOT_FOUND` (404), `DUPLICATE_NAME` (409), `IMAGE_TOO_LARGE` (413), `IMAGE_TYPE_UNSUPPORTED` (415),
`VALIDATION_ERROR`, `UNKNOWN_REFERENCE` (422), `DEPENDENCY_UNAVAILABLE`, `IMAGE_SEARCH_UNAVAILABLE` (503).

Not in the backend on purpose: sign-up, sign-in, forgot password, change e-mail/password. The mobile
app calls Supabase Auth directly for those.

## Deploy

The repository root contains `render.yaml` for a Render Web Service using `backend/Dockerfile`. After pushing the current code to GitHub:

1. Sign in to Render, choose **New → Blueprint**, connect this GitHub repository, and select `render.yaml`.
2. Enter `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`, and `GEMINI_KEY_ENCRYPTION_KEY` when prompted. Generate the encryption key with the Python command above and keep it unchanged on future deploys.
3. The Docker image includes `gemini_keys.json`, so no Gemini key setting is needed on Render. If you later add an override at **Environment → Secret Files** as `gemini_keys.json`, the backend uses that file instead. On Render Free, runtime file edits disappear after restart; migration 005 preserves disabled status in Supabase. To re-enable a shared key, set `disabled` to `false` in the active JSON file, set the matching `gemini_key_state.disabled` row to `false` in Supabase, and redeploy.
4. After deployment, open `https://<service>.onrender.com/health` and check for `{"success":true,"data":{"status":"ok"}}`.
5. Set that HTTPS origin (without `/api/v1` or `/health`) as the frontend's `EXPO_PUBLIC_API_URL` in the EAS `preview` environment, then build the APK as described in `frontend/README.md`.

The free Render service sleeps after inactivity, so the first request can take about a minute. Supabase stores the persistent data; the container does not need a persistent disk. Keep the Render service and Supabase project available during grading.
