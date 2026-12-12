from uuid import UUID

from fastapi import APIRouter, Depends

from ..deps import CurrentUser, get_current_user, get_db
from ..errors import AppError, ok
from ..schemas import CategoryCreate, CategoryUpdate
from ..services.cards import fetch_editable
from ..supabase import SupabaseUser

router = APIRouter(prefix="/categories", tags=["categories"])


def to_category(row: dict) -> dict:
    return {
        "id": row["id"],
        "name_vi": row.get("name_vi"),
        "name_en": row.get("name_en") or row.get("name_vi"),
        "arasaac_id": row.get("arasaac_id"),
        "image_url": row.get("image_url"),
        "is_builtin": row.get("owner_id") is None,
        "sort_order": row.get("sort_order", 0),
    }


@router.get("")
async def list_categories(db: SupabaseUser = Depends(get_db)):
    rows, _ = await db.table(
        "GET", "categories", params={"select": "*", "order": "sort_order.asc,created_at.asc"}
    )
    return ok({"categories": [to_category(r) for r in rows]})


@router.post("", status_code=201)
async def create_category(
    body: CategoryCreate,
    user: CurrentUser = Depends(get_current_user),
    db: SupabaseUser = Depends(get_db),
):
    payload = body.model_dump(exclude_none=True) | {"owner_id": user.id}
    rows, _ = await db.table("POST", "categories", json=payload)
    return ok(to_category(rows[0]))


@router.patch("/{category_id}")
async def update_category(category_id: UUID, body: CategoryUpdate, db: SupabaseUser = Depends(get_db)):
    changes = body.model_dump(exclude_unset=True)
    if not changes:
        raise AppError(422, "VALIDATION_ERROR", "Nothing to update.")
    await fetch_editable(db, "categories", category_id, "CATEGORY_NOT_FOUND")
    rows, _ = await db.table("PATCH", "categories", params={"id": f"eq.{category_id}"}, json=changes)
    if not rows:
        raise AppError(404, "CATEGORY_NOT_FOUND", "Category not found.")
    return ok(to_category(rows[0]))


@router.delete("/{category_id}")
async def delete_category(category_id: UUID, db: SupabaseUser = Depends(get_db)):
    """Cards in the category are kept and become 'uncategorised' (ON DELETE SET NULL)."""
    await fetch_editable(db, "categories", category_id, "CATEGORY_NOT_FOUND")
    await db.table("DELETE", "categories", params={"id": f"eq.{category_id}"})
    return ok({"deleted": True})
