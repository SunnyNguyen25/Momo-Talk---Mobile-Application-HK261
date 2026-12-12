import json

import httpx

from tests.conftest import GOOD, SB, USER_ID

CARD_ID = "22222222-2222-2222-2222-222222222222"
CAT_ID = "33333333-3333-3333-3333-333333333333"
PNG = b"\x89PNG\r\n\x1a\n" + b"0" * 64


def sent_json(route):
    return json.loads(route.calls.last.request.content)


# ------------------------------------------------------------------ system / auth
def test_health_needs_no_token(api):
    for path in ("/health", "/api/v1/health"):
        r = api.get(path)
        assert r.status_code == 200 and r.json() == {"success": True, "data": {"status": "ok"}}


def test_missing_token(api):
    r = api.get("/api/v1/me")
    assert r.status_code == 401
    assert r.json()["error"]["code"] == "AUTH_TOKEN_MISSING"


def test_expired_and_invalid_token(api):
    r = api.get("/api/v1/me", headers={"Authorization": "Bearer expired"})
    assert r.json()["error"]["code"] == "AUTH_TOKEN_EXPIRED"
    r = api.get("/api/v1/me", headers={"Authorization": "Bearer nonsense"})
    assert r.status_code == 401 and r.json()["error"]["code"] == "AUTH_TOKEN_INVALID"


def test_supabase_down_gives_503(api):
    api.mock.get(f"{SB}/rest/v1/profiles").mock(side_effect=httpx.ConnectError("down"))
    r = api.get("/api/v1/me", headers=GOOD)
    assert r.status_code == 503 and r.json()["error"]["code"] == "DEPENDENCY_UNAVAILABLE"


def test_unknown_route_uses_error_format(api):
    r = api.get("/api/v1/nope", headers=GOOD)
    assert r.status_code == 404 and r.json()["success"] is False


# ------------------------------------------------------------------ profile
PROFILE = {"id": USER_ID, "email": "u@example.com", "full_name": "Anh", "avatar_path": None,
           "language": "vi", "grid_columns": 4}


def test_get_me(api):
    api.mock.get(f"{SB}/rest/v1/profiles").respond(200, json=[PROFILE])
    r = api.get("/api/v1/me", headers=GOOD)
    assert r.status_code == 200
    assert r.json()["data"]["grid_columns"] == 4 and r.json()["data"]["avatar_url"] is None


def test_update_me_validates_grid(api):
    r = api.patch("/api/v1/me", json={"grid_columns": 5}, headers=GOOD)
    assert r.status_code == 422 and r.json()["error"]["code"] == "VALIDATION_ERROR"


def test_update_me_sends_only_changed_fields(api):
    route = api.mock.patch(f"{SB}/rest/v1/profiles").respond(200, json=[{**PROFILE, "grid_columns": 6}])
    r = api.patch("/api/v1/me", json={"grid_columns": 6}, headers=GOOD)
    assert r.status_code == 200 and sent_json(route) == {"grid_columns": 6}
    # the request to Supabase carries the USER's token (so RLS applies)
    assert route.calls.last.request.headers["authorization"] == "Bearer good"


# ------------------------------------------------------------------ categories
def test_list_categories_includes_saved_arasaac_image(api):
    image_url = "https://static.arasaac.org/pictograms/1234/1234_500.png"
    api.mock.get(f"{SB}/rest/v1/categories").respond(200, json=[
        {"id": CAT_ID, "owner_id": None, "name_vi": "Đồ ăn", "name_en": "Food",
         "sort_order": 1, "arasaac_id": 1234, "image_url": image_url},
    ])
    r = api.get("/api/v1/categories", headers=GOOD)
    assert r.status_code == 200
    assert r.json()["data"]["categories"][0]["image_url"] == image_url


def test_duplicate_category_is_409(api):
    api.mock.post(f"{SB}/rest/v1/categories").respond(409, json={"code": "23505", "message": "dup"})
    r = api.post("/api/v1/categories", json={"name_en": "Breakfast"}, headers=GOOD)
    assert r.status_code == 409 and r.json()["error"]["code"] == "DUPLICATE_NAME"


def test_create_category_needs_a_name(api):
    r = api.post("/api/v1/categories", json={"sort_order": 1}, headers=GOOD)
    assert r.status_code == 422


def test_create_category_sets_owner(api):
    route = api.mock.post(f"{SB}/rest/v1/categories").respond(
        201, json=[{"id": CAT_ID, "owner_id": USER_ID, "name_en": "Zoo", "name_vi": None, "sort_order": 0}])
    r = api.post("/api/v1/categories", json={"name_en": "Zoo"}, headers=GOOD)
    assert r.status_code == 201 and r.json()["data"]["is_builtin"] is False
    assert sent_json(route)["owner_id"] == USER_ID


def test_cannot_delete_builtin_category(api):
    api.mock.get(f"{SB}/rest/v1/categories").respond(200, json=[{"id": CAT_ID, "owner_id": None}])
    r = api.delete(f"/api/v1/categories/{CAT_ID}", headers=GOOD)
    assert r.status_code == 403 and r.json()["error"]["code"] == "BUILTIN_READ_ONLY"


def test_delete_own_category(api):
    api.mock.get(f"{SB}/rest/v1/categories").respond(200, json=[{"id": CAT_ID, "owner_id": USER_ID}])
    deleted = api.mock.delete(f"{SB}/rest/v1/categories").respond(204)
    response = api.delete(f"/api/v1/categories/{CAT_ID}", headers=GOOD)
    assert response.status_code == 200
    assert response.json()["data"] == {"deleted": True}
    assert deleted.calls.last.request.url.params["id"] == f"eq.{CAT_ID}"


# ------------------------------------------------------------------ cards
def test_list_cards_resolves_image_urls_and_search(api):
    rows = [
        {"id": "a", "owner_id": None, "label_vi": "nước", "label_en": "water", "word_type": "object",
         "image_source": "arasaac", "storage_bucket": "symbols", "storage_path": "arasaac/water.png",
         "source_image_url": None, "sort_order": 1},
        {"id": "b", "owner_id": USER_ID, "label_vi": "mẹ", "label_en": "mum", "word_type": "person",
         "image_source": "upload", "storage_bucket": "personal", "storage_path": f"{USER_ID}/x.jpg",
         "source_image_url": None, "sort_order": 2},
    ]
    route = api.mock.get(f"{SB}/rest/v1/child_cards").respond(
        200, json=rows, headers={"content-range": "0-1/42"})
    sign = api.mock.post(f"{SB}/storage/v1/object/sign/personal").respond(
        200, json=[{"error": None, "path": f"{USER_ID}/x.jpg", "signedURL": "/object/sign/personal/x.jpg?token=t"}])
    r = api.get(f"/api/v1/cards?q=wat&category_id={CAT_ID}&limit=10", headers=GOOD)
    data = r.json()["data"]
    assert r.status_code == 200 and data["total"] == 42
    assert data["cards"][0]["image_url"].endswith("/object/public/symbols/arasaac/water.png")
    assert data["cards"][0]["is_builtin"] is True
    assert data["cards"][1]["image_url"] == f"{SB}/storage/v1/object/sign/personal/x.jpg?token=t"
    p = route.calls.last.request.url.params
    assert p["label_en"] == "ilike.wat*"
    assert p["category_id"] == f"eq.{CAT_ID}" and p["limit"] == "10"
    assert sent_json(sign)["paths"] == [f"{USER_ID}/x.jpg"]


def test_search_text_cannot_inject_filters(api):
    route = api.mock.get(f"{SB}/rest/v1/child_cards").respond(200, json=[])
    api.get("/api/v1/cards", params={"q": "a),(owner_id.is.null"}, headers=GOOD)
    assert route.calls.last.request.url.params["label_en"] == "ilike.aowneridisnull*"


def test_create_card_with_suggested_picture(api):
    route = api.mock.post(f"{SB}/rest/v1/cards").respond(201, json=[{
        "id": CARD_ID, "owner_id": USER_ID, "label_en": "water", "word_type": None, "image_source": "arasaac",
        "storage_bucket": None, "storage_path": None,
        "source_image_url": "https://static.arasaac.org/pictograms/2248/2248_500.png", "sort_order": 0}])
    r = api.post("/api/v1/cards", json={"label_en": "water", "category_id": CAT_ID, "arasaac_id": 2248}, headers=GOOD)
    assert r.status_code == 201
    body = sent_json(route)
    assert body["owner_id"] == USER_ID and body["image_source"] == "arasaac"
    assert body["source_image_url"].endswith("/2248/2248_500.png") and "arasaac_id" not in body
    out = r.json()["data"]
    assert out["image_url"].endswith("2248_500.png") and out["word_type"] == "object"


def test_create_card_needs_a_caption(api):
    r = api.post("/api/v1/cards", json={"category_id": CAT_ID}, headers=GOOD)
    assert r.status_code == 422


def test_unknown_category_is_422(api):
    api.mock.post(f"{SB}/rest/v1/cards").respond(409, json={"code": "23503", "message": "fk"})
    r = api.post("/api/v1/cards", json={"label_en": "x", "category_id": CAT_ID}, headers=GOOD)
    assert r.status_code == 422 and r.json()["error"]["code"] == "UNKNOWN_REFERENCE"


def test_other_users_category_is_403(api):
    api.mock.post(f"{SB}/rest/v1/cards").respond(403, json={"code": "42501", "message": "denied"})
    r = api.post("/api/v1/cards", json={"label_en": "x", "category_id": CAT_ID}, headers=GOOD)
    assert r.status_code == 403 and r.json()["error"]["code"] == "ACCESS_DENIED"


def test_cannot_edit_builtin_card(api):
    api.mock.get(f"{SB}/rest/v1/cards").respond(200, json=[{"id": CARD_ID, "owner_id": None}])
    r = api.patch(f"/api/v1/cards/{CARD_ID}", json={"label_en": "x"}, headers=GOOD)
    assert r.status_code == 403 and r.json()["error"]["code"] == "BUILTIN_READ_ONLY"


def test_edit_missing_or_foreign_card_is_404(api):
    api.mock.get(f"{SB}/rest/v1/cards").respond(200, json=[])
    r = api.patch(f"/api/v1/cards/{CARD_ID}", json={"label_en": "x"}, headers=GOOD)
    assert r.status_code == 404 and r.json()["error"]["code"] == "CARD_NOT_FOUND"


def test_bad_uuid_is_422(api):
    r = api.delete("/api/v1/cards/not-a-uuid", headers=GOOD)
    assert r.status_code == 422


def test_upload_rejects_wrong_type_and_big_files(api):
    r = api.put(f"/api/v1/cards/{CARD_ID}/image", files={"file": ("a.gif", b"GIF89a....", "image/gif")}, headers=GOOD)
    assert r.status_code == 415 and r.json()["error"]["code"] == "IMAGE_TYPE_UNSUPPORTED"
    big = b"\x89PNG\r\n\x1a\n" + b"0" * (2 * 1024 * 1024)
    r = api.put(f"/api/v1/cards/{CARD_ID}/image", files={"file": ("a.png", big, "image/png")}, headers=GOOD)
    assert r.status_code == 413 and r.json()["error"]["code"] == "IMAGE_TOO_LARGE"


def test_upload_card_photo_replaces_old_one(api):
    old_path = f"{USER_ID}/old.jpg"
    api.mock.get(f"{SB}/rest/v1/cards").respond(200, json=[
        {"id": CARD_ID, "owner_id": USER_ID, "image_source": "upload", "storage_path": old_path}])
    up = api.mock.post(url__regex=rf"{SB}/storage/v1/object/personal/.+").respond(200, json={"Key": "k"})
    patch = api.mock.patch(f"{SB}/rest/v1/cards").respond(200, json=[{
        "id": CARD_ID, "owner_id": USER_ID, "label_en": "mum", "image_source": "upload",
        "storage_bucket": "personal", "storage_path": f"{USER_ID}/new.png"}])
    api.mock.post(f"{SB}/storage/v1/object/sign/personal").respond(200, json=[
        {"error": None, "path": f"{USER_ID}/new.png", "signedURL": "/object/sign/personal/new.png?token=t"}])
    rm = api.mock.delete(f"{SB}/storage/v1/object/personal").respond(200, json=[])
    r = api.put(f"/api/v1/cards/{CARD_ID}/image", files={"file": ("p.png", PNG, "image/png")}, headers=GOOD)
    assert r.status_code == 200
    assert up.calls.last.request.url.path.split("/object/personal/")[1].startswith(USER_ID + "/")
    assert up.calls.last.request.headers["content-type"] == "image/png"
    assert sent_json(patch)["image_source"] == "upload" and sent_json(patch)["source_image_url"] is None
    assert sent_json(rm) == {"prefixes": [old_path]}


def test_failed_save_removes_uploaded_file(api):
    api.mock.get(f"{SB}/rest/v1/cards").respond(200, json=[{"id": CARD_ID, "owner_id": USER_ID, "image_source": "none"}])
    api.mock.post(url__regex=rf"{SB}/storage/v1/object/personal/.+").respond(200, json={})
    api.mock.patch(f"{SB}/rest/v1/cards").respond(400, json={"code": "23514", "message": "check"})
    rm = api.mock.delete(f"{SB}/storage/v1/object/personal").respond(200, json=[])
    r = api.put(f"/api/v1/cards/{CARD_ID}/image", files={"file": ("p.png", PNG, "image/png")}, headers=GOOD)
    assert r.status_code == 422 and rm.called


def test_delete_card_removes_its_photo(api):
    path = f"{USER_ID}/p.jpg"
    api.mock.get(f"{SB}/rest/v1/cards").respond(200, json=[
        {"id": CARD_ID, "owner_id": USER_ID, "image_source": "upload", "storage_path": path}])
    api.mock.delete(f"{SB}/rest/v1/cards").respond(200, json=[{"id": CARD_ID}])
    rm = api.mock.delete(f"{SB}/storage/v1/object/personal").respond(200, json=[])
    r = api.delete(f"/api/v1/cards/{CARD_ID}", headers=GOOD)
    assert r.status_code == 200 and sent_json(rm) == {"prefixes": [path]}


# ------------------------------------------------------------------ picture suggestions
def test_picture_suggestions_fall_back_to_english(api):
    api.mock.get("https://api.arasaac.org/v1/pictograms/vi/search/water").respond(404)
    api.mock.get("https://api.arasaac.org/v1/pictograms/en/search/water").respond(200, json=[
        {"_id": 2248, "keywords": [{"keyword": "water"}, {"keyword": "drink"}]}])
    r = api.get("/api/v1/images/suggestions?q=water&lang=vi", headers=GOOD)
    s = r.json()["data"]["suggestions"]
    assert r.status_code == 200 and s[0]["arasaac_id"] == 2248 and s[0]["language"] == "en"
    assert s[0]["image_url"].endswith("/2248/2248_500.png")


def test_picture_suggestions_need_login(api):
    assert api.get("/api/v1/images/suggestions?q=water").status_code == 401
