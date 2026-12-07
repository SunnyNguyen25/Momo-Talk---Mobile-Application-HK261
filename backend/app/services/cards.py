from ..errors import AppError
from ..supabase import SupabaseUser


async def fetch_editable(db: SupabaseUser, table: str, row_id, not_found_code: str) -> dict:
    """Load a row the caller may change. RLS hides other people's rows (-> 404);
    built-in rows are visible but read-only (-> 403)."""
    rows, _ = await db.table("GET", table, params={"select": "*", "id": f"eq.{row_id}"})
    if not rows:
        raise AppError(404, not_found_code, "Item not found.")
    if rows[0].get("owner_id") is None:
        raise AppError(403, "BUILTIN_READ_ONLY", "Built-in items cannot be changed.")
    return rows[0]


def to_card(row: dict, image_url: str | None) -> dict:
    return {
        "id": row["id"],
        "is_builtin": row.get("owner_id") is None,
        "category_id": row.get("category_id"),
        "category_name_vi": row.get("category_name_vi"),
        "category_name_en": row.get("category_name_en"),
        "label_vi": row.get("label_vi") or row.get("label_en"),
        "label_en": row.get("label_en") or row.get("label_vi"),
        "word_type": row.get("word_type") or "object",
        "image_source": row.get("image_source"),
        "image_url": image_url,
        "license": row.get("license"),
        "author": row.get("author"),
        "sort_order": row.get("sort_order", 0),
        "is_hidden": row.get("is_hidden", False),
    }


async def with_image_urls(db: SupabaseUser, rows: list[dict]) -> list[dict]:
    """Attach a displayable image URL to every card (one batch call for private photos)."""
    private = [r["storage_path"] for r in rows if r.get("storage_bucket") == "personal" and r.get("storage_path")]
    signed = await db.sign("personal", private)
    out = []
    for r in rows:
        url = None
        if r.get("storage_bucket") == "personal" and r.get("storage_path"):
            url = signed.get(r["storage_path"])
        elif r.get("storage_bucket") == "symbols" and r.get("storage_path"):
            url = db.public_url("symbols", r["storage_path"])
        elif r.get("source_image_url"):
            url = r["source_image_url"]
        out.append(to_card(r, url))
    return out
