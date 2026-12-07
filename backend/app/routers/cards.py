import re
from uuid import UUID

from fastapi import APIRouter, Depends, File, Query, UploadFile

from ..config import Settings, get_settings
from ..deps import CurrentUser, get_current_user, get_db
from ..errors import AppError, ok
from ..schemas import CardCreate, CardUpdate
from ..services import arasaac
from ..services.cards import fetch_editable, with_image_urls
from ..services.uploads import read_image, store_personal_image
from ..supabase import SupabaseUser

router = APIRouter(prefix="/cards", tags=["cards"])


def _clean_query(q: str) -> str:
    """Keep letters, digits, spaces and '-' so the text cannot alter the database filter."""
    return re.sub(r"[^\w\s-]|_", "", q).strip()


@router.get("")
async def list_cards(
    category_id: UUID | None = None,
    q: str | None = Query(None, max_length=60, description="Prefix search for the Keyboard tab"),
    limit: int = Query(100, ge=1, le=200),
    offset: int = Query(0, ge=0),
    db: SupabaseUser = Depends(get_db),
):
    """Built-in cards plus the caller's own cards (Child Mode and Parent Mode image tab)."""
    params = {
        "select": "*",
        "order": "sort_order.asc,label_en.asc",
        "limit": limit,
        "offset": offset,
    }
    if category_id:
        params["category_id"] = f"eq.{category_id}"
    if q:
        term = _clean_query(q)
        if term:
            params["or"] = f"(label_vi.ilike.{term}*,label_en.ilike.{term}*)"
    rows, total = await db.table("GET", "child_cards", params=params, count=True)
    return ok({"total": total, "limit": limit, "offset": offset, "cards": await with_image_urls(db, rows)})


@router.post("", status_code=201)
async def create_card(
    body: CardCreate,
    user: CurrentUser = Depends(get_current_user),
    db: SupabaseUser = Depends(get_db),
    settings: Settings = Depends(get_settings),
):
    payload = body.model_dump(exclude_none=True, mode="json")
    arasaac_id = payload.pop("arasaac_id", None)
    payload["owner_id"] = user.id
    if arasaac_id:
        payload.update(arasaac.card_image_fields(settings, arasaac_id))
    rows, _ = await db.table("POST", "cards", json=payload)
    return ok((await with_image_urls(db, rows))[0])


@router.patch("/{card_id}")
async def update_card(
    card_id: UUID,
    body: CardUpdate,
    db: SupabaseUser = Depends(get_db),
    settings: Settings = Depends(get_settings),
):
    changes = body.model_dump(exclude_unset=True, mode="json")
    if not changes:
        raise AppError(422, "VALIDATION_ERROR", "Nothing to update.")
    old = await fetch_editable(db, "cards", card_id, "CARD_NOT_FOUND")
    arasaac_id = changes.pop("arasaac_id", None)
    if arasaac_id:
        changes.update(arasaac.card_image_fields(settings, arasaac_id))
    rows, _ = await db.table("PATCH", "cards", params={"id": f"eq.{card_id}"}, json=changes)
    if not rows:
        raise AppError(404, "CARD_NOT_FOUND", "Card not found.")
    if arasaac_id and old.get("image_source") == "upload" and old.get("storage_path"):
        await db.remove("personal", [old["storage_path"]])  # the old photo is no longer used
    return ok((await with_image_urls(db, rows))[0])


@router.put("/{card_id}/image")
async def upload_card_image(
    card_id: UUID,
    file: UploadFile = File(...),
    user: CurrentUser = Depends(get_current_user),
    db: SupabaseUser = Depends(get_db),
    settings: Settings = Depends(get_settings),
):
    """Attach a caregiver photo (JPEG/PNG/WebP, max 2 MB) to one of the caller's cards."""
    data, mime, ext = await read_image(file, settings.max_upload_bytes)
    old = await fetch_editable(db, "cards", card_id, "CARD_NOT_FOUND")
    path = await store_personal_image(db, user.id, data, mime, ext)
    fields = {
        "image_source": "upload",
        "storage_bucket": "personal",
        "storage_path": path,
        "source_symbol_id": None,
        "source_repo": None,
        "source_image_url": None,
        "license": None,
        "license_url": None,
        "author": None,
        "author_url": None,
    }
    try:
        rows, _ = await db.table("PATCH", "cards", params={"id": f"eq.{card_id}"}, json=fields)
    except AppError:
        await db.remove("personal", [path])  # do not leave an orphan file behind
        raise
    if old.get("image_source") == "upload" and old.get("storage_path"):
        await db.remove("personal", [old["storage_path"]])
    return ok((await with_image_urls(db, rows))[0])


@router.delete("/{card_id}")
async def delete_card(card_id: UUID, db: SupabaseUser = Depends(get_db)):
    old = await fetch_editable(db, "cards", card_id, "CARD_NOT_FOUND")
    await db.table("DELETE", "cards", params={"id": f"eq.{card_id}"})
    if old.get("image_source") == "upload" and old.get("storage_path"):
        await db.remove("personal", [old["storage_path"]])
    return ok({"deleted": True})
