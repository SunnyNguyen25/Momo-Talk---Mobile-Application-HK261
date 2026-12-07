"""Picture suggestions for the Add New Card popup (ARASAAC public API, no key needed)."""
from urllib.parse import quote

import httpx

from ..config import Settings
from ..errors import AppError

LICENSE = "CC BY-NC-SA 4.0"
LICENSE_URL = "https://arasaac.org/terms-of-use"
AUTHOR = "ARASAAC (Government of Aragon), author Sergio Palao"
AUTHOR_URL = "https://arasaac.org"


def pictogram_url(settings: Settings, arasaac_id: int) -> str:
    return f"{settings.arasaac_static_url}/{arasaac_id}/{arasaac_id}_500.png"


def card_image_fields(settings: Settings, arasaac_id: int) -> dict:
    """Database columns for a card whose picture is an ARASAAC pictogram."""
    return {
        "image_source": "arasaac",
        "storage_bucket": None,
        "storage_path": None,
        "source_symbol_id": arasaac_id,
        "source_repo": "arasaac",
        "source_image_url": pictogram_url(settings, arasaac_id),
        "license": LICENSE,
        "license_url": LICENSE_URL,
        "author": AUTHOR,
        "author_url": AUTHOR_URL,
    }


async def search(http: httpx.AsyncClient, settings: Settings, query: str, lang: str, limit: int):
    languages = [lang] + (["en"] if lang != "en" else [])  # fall back to English
    for lg in languages:
        url = f"{settings.arasaac_api_url}/pictograms/{lg}/search/{quote(query, safe='')}"
        try:
            r = await http.get(url)
        except httpx.HTTPError as exc:
            raise AppError(503, "IMAGE_SEARCH_UNAVAILABLE", "Picture search is unavailable.") from exc
        if r.status_code in (400, 404):
            continue
        if r.status_code != 200:
            raise AppError(503, "IMAGE_SEARCH_UNAVAILABLE", "Picture search is unavailable.")
        items = r.json()
        if not isinstance(items, list) or not items:
            continue
        results = []
        for it in items[:limit]:
            pid = it.get("_id")
            if pid is None:
                continue
            kws = [k.get("keyword") for k in it.get("keywords", []) if k.get("keyword")]
            results.append(
                {
                    "arasaac_id": pid,
                    "keywords": kws[:3],
                    "image_url": pictogram_url(settings, pid),
                    "language": lg,
                }
            )
        if results:
            return results
    return []
