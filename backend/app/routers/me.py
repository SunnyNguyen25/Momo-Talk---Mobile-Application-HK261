from fastapi import APIRouter, Depends, File, Request, UploadFile
from pydantic import BaseModel, Field, SecretStr
from uuid import UUID

from ..config import Settings, get_settings
from ..deps import CurrentUser, get_current_user, get_db
from ..errors import AppError, ok
from ..schemas import ProfileUpdate
from ..services.uploads import read_image, store_personal_image
from ..services.user_gemini_keys import UserGeminiKeys
from ..supabase import SupabaseUser

router = APIRouter(prefix="/me", tags=["profile"])


class GeminiKeyInput(BaseModel):
    api_key: SecretStr = Field(min_length=8, max_length=512)


async def _profile_out(db: SupabaseUser, row: dict) -> dict:
    avatar_url = None
    if row.get("avatar_path"):
        avatar_url = (await db.sign("personal", [row["avatar_path"]])).get(row["avatar_path"])
    return {
        "id": row["id"],
        "email": row.get("email"),
        "full_name": row.get("full_name"),
        "avatar_url": avatar_url,
        "language": row["language"],
        "grid_columns": row["grid_columns"],
    }


async def _get_profile(db: SupabaseUser, user_id: str) -> dict:
    rows, _ = await db.table("GET", "profiles", params={"select": "*", "id": f"eq.{user_id}"})
    if not rows:
        raise AppError(404, "PROFILE_NOT_FOUND", "Profile not found.")
    return rows[0]


@router.get("")
async def get_me(user: CurrentUser = Depends(get_current_user), db: SupabaseUser = Depends(get_db)):
    return ok(await _profile_out(db, await _get_profile(db, user.id)))


@router.patch("")
async def update_me(
    body: ProfileUpdate,
    user: CurrentUser = Depends(get_current_user),
    db: SupabaseUser = Depends(get_db),
):
    changes = body.model_dump(exclude_unset=True)
    if not changes:
        raise AppError(422, "VALIDATION_ERROR", "Nothing to update.")
    rows, _ = await db.table("PATCH", "profiles", params={"id": f"eq.{user.id}"}, json=changes)
    if not rows:
        raise AppError(404, "PROFILE_NOT_FOUND", "Profile not found.")
    return ok(await _profile_out(db, rows[0]))


@router.put("/avatar")
async def upload_avatar(
    file: UploadFile = File(...),
    user: CurrentUser = Depends(get_current_user),
    db: SupabaseUser = Depends(get_db),
    settings: Settings = Depends(get_settings),
):
    data, mime, ext = await read_image(file, settings.max_upload_bytes)
    old = (await _get_profile(db, user.id)).get("avatar_path")
    path = await store_personal_image(db, user.id, data, mime, ext, prefix="avatar-")
    try:
        rows, _ = await db.table("PATCH", "profiles", params={"id": f"eq.{user.id}"}, json={"avatar_path": path})
    except AppError:
        await db.remove("personal", [path])
        raise
    if old:
        await db.remove("personal", [old])
    return ok(await _profile_out(db, rows[0]))


@router.get("/gemini-key")
async def get_gemini_key_status(
    request: Request, user: CurrentUser = Depends(get_current_user), settings: Settings = Depends(get_settings),
):
    return ok(await UserGeminiKeys(request.app.state.http, settings, user.token).legacy_status(user.id))


@router.put("/gemini-key")
async def save_gemini_key(
    body: GeminiKeyInput, request: Request,
    user: CurrentUser = Depends(get_current_user), settings: Settings = Depends(get_settings),
):
    value = body.api_key.get_secret_value().strip()
    if len(value) < 8:
        raise AppError(422, "VALIDATION_ERROR", "Gemini API key is too short.")
    await UserGeminiKeys(request.app.state.http, settings, user.token).save(user.id, value)
    return ok({"configured": True, "disabled": False, "reason": None})


@router.delete("/gemini-key")
async def delete_gemini_key(
    request: Request, user: CurrentUser = Depends(get_current_user), settings: Settings = Depends(get_settings),
):
    store = UserGeminiKeys(request.app.state.http, settings, user.token)
    await store.remove_first(user.id)
    return ok(await store.legacy_status(user.id))


@router.get("/gemini-keys")
async def list_gemini_keys(
    request: Request, user: CurrentUser = Depends(get_current_user), settings: Settings = Depends(get_settings),
):
    return ok(await UserGeminiKeys(request.app.state.http, settings, user.token).status(user.id))


@router.post("/gemini-keys")
async def add_gemini_key(
    body: GeminiKeyInput, request: Request,
    user: CurrentUser = Depends(get_current_user), settings: Settings = Depends(get_settings),
):
    value = body.api_key.get_secret_value().strip()
    if len(value) < 8:
        raise AppError(422, "VALIDATION_ERROR", "Gemini API key is too short.")
    return ok(await UserGeminiKeys(request.app.state.http, settings, user.token).save(user.id, value))


@router.delete("/gemini-keys/{key_id}")
async def remove_gemini_key(
    key_id: UUID, request: Request,
    user: CurrentUser = Depends(get_current_user), settings: Settings = Depends(get_settings),
):
    await UserGeminiKeys(request.app.state.http, settings, user.token).remove(user.id, str(key_id))
    return ok({"deleted": True})
