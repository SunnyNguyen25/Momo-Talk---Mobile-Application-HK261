from fastapi import APIRouter, Depends, Query, Request

from ..config import Settings, get_settings
from ..deps import get_current_user
from ..errors import ok
from ..services import arasaac

router = APIRouter(prefix="/images", tags=["images"], dependencies=[Depends(get_current_user)])


@router.get("/suggestions")
async def suggest_images(
    request: Request,
    q: str = Query(..., min_length=1, max_length=60, description="Card caption"),
    lang: str = Query("vi", pattern="^(vi|en)$"),
    limit: int = Query(8, ge=1, le=20),
    settings: Settings = Depends(get_settings),
):
    """Pictures suggested for a caption in the Add New Card popup."""
    results = await arasaac.search(request.app.state.http, settings, q.strip(), lang, limit)
    return ok({"suggestions": results})
