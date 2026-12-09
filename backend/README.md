# MomoTalk backend (FastAPI + Supabase)

The API acts **as the signed-in user**:
each request forwards the caller's Supabase access token, so the Row Level Security policies in
your database decide what the user can see or change. The backend needs **only the public
(publishable) key** — never put the secret key or the database password in this project.

## Set up the database

Run the scripts in [`db/`](db/README.md) in the Supabase SQL Editor, then create a test user in Supabase Auth.

## Run it

```bash
python -m venv .venv && source .venv/bin/activate      # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env                                    # fill SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY
uvicorn app.main:app --reload
```
To enable Gemini suggestions, add `GEMINI_API_KEY` or `GEMINI_API` to `backend/.env` and restart the backend.
`GEMINI_MODEL` defaults to `gemini/gemini-3.6-flash`. Without a key or when Gemini is unavailable,
the endpoint returns no sentence suggestions.
Interactive docs: http://127.0.0.1:8000/docs — click **Authorize** and paste a Supabase access token
(the smoke test script prints how to obtain one by signing in).

## Test it

```bash
pytest                      # 27 tests, Supabase and ARASAAC are mocked, no internet needed
python scripts/smoke_test.py  # against the REAL project (needs TEST_EMAIL / TEST_PASSWORD env vars)
```

## Endpoints (`/api/v1`, all except `health` need `Authorization: Bearer <access token>`)

| Method | Path | Purpose (report screen) |
|---|---|---|
| GET | `/health` | liveness check |
| GET / PATCH | `/me` | profile, language, grid size 3/4/6 (Profile, Settings) |
| PUT | `/me/avatar` | profile picture (multipart `file`) |
| GET / POST | `/categories` | list built-in + own / create (Add New Category) |
| PATCH / DELETE | `/categories/{id}` | edit / delete own category |
| GET | `/cards?category_id=&q=&limit=&offset=` | cards for Child Mode, category filter, Keyboard-tab prefix search |
| POST | `/cards` | create card (Add New Card); optional `arasaac_id` = suggested picture |
| PATCH / DELETE | `/cards/{id}` | edit / hide / delete own card |
| PUT | `/cards/{id}/image` | upload own photo (JPEG/PNG/WebP, max 2 MB, multipart `file`) |
| GET | `/images/suggestions?q=&lang=` | picture suggestions for a caption (ARASAAC) |
| POST | `/suggestions` | suggest existing cards for selected IDs or a Keyboard query; body `{ "selected_ids": [], "language": "vi", "query": "" }` |

Responses: `{"success": true, "data": ...}` or `{"success": false, "error": {"code", "message"}}`.
Error codes: `AUTH_TOKEN_MISSING/INVALID/EXPIRED` (401), `ACCESS_DENIED`, `BUILTIN_READ_ONLY` (403),
`*_NOT_FOUND` (404), `DUPLICATE_NAME` (409), `IMAGE_TOO_LARGE` (413), `IMAGE_TYPE_UNSUPPORTED` (415),
`VALIDATION_ERROR`, `UNKNOWN_REFERENCE` (422), `DEPENDENCY_UNAVAILABLE`, `IMAGE_SEARCH_UNAVAILABLE` (503).

Not in the backend on purpose: sign-up, sign-in, forgot password, change e-mail/password. The mobile
app calls Supabase Auth directly for those.

## Deploy
`docker build -t momotalk-api .` then run with `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` set as
environment variables on the host (Render, Railway, Fly.io, ...). Do not commit `.env`.
