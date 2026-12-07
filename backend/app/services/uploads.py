"""Validation and storage of caregiver photos (card pictures and profile avatars)."""
from uuid import uuid4

from fastapi import UploadFile

from ..errors import AppError
from ..supabase import SupabaseUser


def sniff_image(data: bytes):
    """Decide the type from the file CONTENT, not from the client-supplied header."""
    if data.startswith(b"\xff\xd8\xff"):
        return "image/jpeg", "jpg"
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png", "png"
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "image/webp", "webp"
    return None


async def read_image(file: UploadFile, max_bytes: int):
    data = await file.read(max_bytes + 1)
    if len(data) > max_bytes:
        raise AppError(413, "IMAGE_TOO_LARGE", f"The image must be at most {max_bytes // 1024} KB.")
    kind = sniff_image(data)
    if kind is None:
        raise AppError(415, "IMAGE_TYPE_UNSUPPORTED", "Only JPEG, PNG or WebP images are allowed.")
    return data, kind[0], kind[1]


async def store_personal_image(db: SupabaseUser, user_id: str, data: bytes, mime: str, ext: str, prefix=""):
    """Saves under '<user-id>/...' (the folder the Storage policy allows) and returns the path."""
    path = f"{user_id}/{prefix}{uuid4()}.{ext}"
    await db.upload("personal", path, data, mime)
    return path
