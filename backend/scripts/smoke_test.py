"""Run this ON YOUR MACHINE against the real Supabase project and a running backend.

    python scripts/smoke_test.py

Needs these environment variables (or a .env file next to it):
    SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY   (public values)
    TEST_EMAIL, TEST_PASSWORD                (the Supabase test account)
    API_URL                                  (default http://127.0.0.1:8000/api/v1)
"""
import os
import sys

import httpx

try:  # optional: read .env if python-dotenv-like parsing is wanted
    for line in open(".env", encoding="utf-8"):
        if "=" in line and not line.strip().startswith("#"):
            k, v = line.strip().split("=", 1)
            os.environ.setdefault(k, v)
except FileNotFoundError:
    pass

SB = os.environ["SUPABASE_URL"].rstrip("/")
KEY = os.environ["SUPABASE_PUBLISHABLE_KEY"]
API = os.environ.get("API_URL", "http://127.0.0.1:8000/api/v1")
failures = 0


def check(name, ok, extra=""):
    global failures
    failures += 0 if ok else 1
    print(("PASS " if ok else "FAIL ") + name + (f"  -> {extra}" if extra else ""))


r = httpx.post(f"{SB}/auth/v1/token?grant_type=password", headers={"apikey": KEY},
               json={"email": os.environ["TEST_EMAIL"], "password": os.environ["TEST_PASSWORD"]})
check("sign in to Supabase", r.status_code == 200, r.text[:120] if r.status_code != 200 else "")
if r.status_code != 200:
    sys.exit(1)
H = {"Authorization": f"Bearer {r.json()['access_token']}"}
c = httpx.Client(base_url=API, headers=H, timeout=20)

check("health", httpx.get(f"{API}/health").status_code == 200)
check("no token -> 401", httpx.get(f"{API}/me").status_code == 401)

me = c.get("/me")
check("GET /me", me.status_code == 200, me.text[:100] if me.status_code != 200 else me.json()["data"]["email"])

cats = c.get("/categories")
check("GET /categories", cats.status_code == 200, f"{len(cats.json()['data']['categories'])} categories" if cats.status_code == 200 else cats.text[:100])

cards = c.get("/cards", params={"limit": 5})
check("GET /cards", cards.status_code == 200, f"total={cards.json()['data']['total']}" if cards.status_code == 200 else cards.text[:100])

sug = c.get("/images/suggestions", params={"q": "water", "lang": "en"})
check("GET /images/suggestions", sug.status_code == 200, sug.text[:100] if sug.status_code != 200 else f"{len(sug.json()['data']['suggestions'])} results")

# create -> edit -> delete a category and a card (cleans up after itself)
cat = c.post("/categories", json={"name_en": "Smoke test"})
check("POST /categories", cat.status_code in (201, 409), cat.text[:100])
if cat.status_code == 201:
    cid = cat.json()["data"]["id"]
    card = c.post("/cards", json={"label_en": "smoke card", "category_id": cid})
    check("POST /cards", card.status_code == 201, card.text[:100] if card.status_code != 201 else "")
    if card.status_code == 201:
        kid = card.json()["data"]["id"]
        check("PATCH /cards", c.patch(f"/cards/{kid}", json={"label_en": "smoke card 2"}).status_code == 200)
        check("DELETE /cards", c.delete(f"/cards/{kid}").status_code == 200)
    check("DELETE /categories", c.delete(f"/categories/{cid}").status_code == 200)

builtin = [x for x in cards.json()["data"]["cards"] if x["is_builtin"]] if cards.status_code == 200 else []
if builtin:
    check("built-in card is read-only (403)", c.patch(f"/cards/{builtin[0]['id']}", json={"sort_order": 1}).status_code == 403)

print("\nAll good." if not failures else f"\n{failures} check(s) failed.")
sys.exit(1 if failures else 0)
