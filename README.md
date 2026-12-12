# MomoTalk

Mobile app for children with autism who communicate with picture cards (an Avaz-like AAC app). A child picks symbol cards to build a sentence, and a caregiver manages categories and cards. Built for the Mobile Application Development course (HK261).

The app uses English labels and English speech (`en-US`) throughout. Existing card and category labels remain in Supabase; items without an English label show their existing label.

This repository holds the whole project:

| Folder | What it is |
| --- | --- |
| [`frontend/`](frontend/README.md) | Mobile app: Expo, React Native, TypeScript. |
| [`backend/`](backend/README.md) | REST API: FastAPI + Supabase (Auth, PostgreSQL, Storage). |
| [`backend/db/`](backend/db/README.md) | SQL scripts that create the Supabase database. |

The app signs users in with Supabase directly, then calls the backend with the user's access token. The backend forwards that token to Supabase, so the database's row level security decides what each user can see or change. Sentence suggestions use Gemini through LiteLLM when the account has a saved key or the backend has shared keys.

## Quick start

You need Node.js (24 LTS recommended), Python 3.12 and a Supabase project.

1. **Database:** run the scripts in `backend/db/` in the Supabase SQL Editor, then create a test user in Supabase Auth.
2. **Backend:**
   ```bash
   cd backend
   python -m venv .venv && source .venv/bin/activate     # Windows: .venv\Scripts\activate
   pip install -r requirements.txt
   cp .env.example .env                                  # fill SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY
   uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
   ```
3. **Frontend** (in a second terminal):
   ```bash
   cd frontend
   npm install
   cp .env.example .env.local        # fill the two Supabase EXPO_PUBLIC_* values
   npx expo start
   ```
   Press `w` for the browser, or scan the QR code with Expo Go. During development, the app uses the Expo host for the backend on port 8000.

## Environment files

| File | Holds | Committed? |
| --- | --- | --- |
| `backend/.env` | Supabase URL/keys and the encryption key for personal Gemini keys | No |
| `backend/gemini_keys.json` | Shared Gemini API keys, read directly by the backend | Yes |
| `frontend/.env.local` | `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_KEY`; `EXPO_PUBLIC_API_URL` for deployed apps | No |
| `*/.env.example` | placeholders for the files above | Yes |

Only `EXPO_PUBLIC_*` values are embedded in the app. The shared Gemini keys are in `backend/gemini_keys.json` so a source checkout and backend build can use them. Keep `SUPABASE_SECRET_KEY` on the backend only. Never commit `.env` files, the database password, or the `sb_secret_...` key.

## APK and hosted backend

An APK contains the mobile app, not the FastAPI server. For an APK that works outside the development Wi-Fi network, deploy the backend using the root [`render.yaml`](render.yaml) and keep its HTTPS URL available during grading. Follow [`backend/README.md`](backend/README.md#deploy) to set up Render, then [`frontend/README.md`](frontend/README.md#tạo-apk-để-nộp-và-cài-trực-tiếp-trên-android) to build an installable APK with that URL.

## Checks

```bash
cd backend  && pytest                          # API tests, Supabase and ARASAAC are mocked
cd frontend && npx tsc --noEmit && npm run lint
```
