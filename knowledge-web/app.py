"""A small, content-first learning PWA served behind an HTTPS reverse proxy."""

from __future__ import annotations

import json
from datetime import datetime, timedelta, timezone
from pathlib import Path

from fastapi import FastAPI
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles


ROOT = Path(__file__).resolve().parent
STATIC = ROOT / "static"
CONTENT = ROOT / "content" / "library.json"
BASE_PATH = "/knowledge"
TIMEZONE = timezone(timedelta(hours=8), name="Asia/Shanghai")

app = FastAPI(title="Knowledge Web", docs_url=None, redoc_url=None)
app.mount("/static", StaticFiles(directory=STATIC), name="static")

# Local preview keeps the same /knowledge/ URLs used after reverse proxying.
local_app = FastAPI(docs_url=None, redoc_url=None)
local_app.mount(BASE_PATH, app)


def library(now: datetime | None = None) -> dict:
    """Return public content only; future scheduled items stay on the server."""
    now = now or datetime.now(TIMEZONE)
    with CONTENT.open(encoding="utf-8") as file:
        data = json.load(file)

    def published(item: dict) -> bool:
        value = item.get("publish_at")
        if not value:
            return True
        when = datetime.fromisoformat(value)
        if when.tzinfo is None:
            when = when.replace(tzinfo=TIMEZONE)
        return when <= now

    data["reports"] = [item for item in data["reports"] if published(item)]
    data["cases"] = [item for item in data["cases"] if published(item)]
    data["concepts"] = [item for item in data["concepts"] if published(item)]
    return data


@app.get("/api/library")
def get_library() -> JSONResponse:
    return JSONResponse(library(), headers={"Cache-Control": "no-store"})


@app.get("/manifest.webmanifest")
def manifest() -> JSONResponse:
    return JSONResponse(
        {
            "name": "情景知识库",
            "short_name": "知识库",
            "description": "用真实资料、情景案例和多角度解读学习知识",
            "start_url": f"{BASE_PATH}/",
            "scope": f"{BASE_PATH}/",
            "display": "standalone",
            "background_color": "#f6f4ee",
            "theme_color": "#16342f",
            "icons": [
                {"src": f"{BASE_PATH}/static/icon-192.png", "sizes": "192x192", "type": "image/png", "purpose": "any maskable"},
                {"src": f"{BASE_PATH}/static/icon-512.png", "sizes": "512x512", "type": "image/png", "purpose": "any maskable"},
            ],
        },
        media_type="application/manifest+json",
    )


@app.get("/sw.js")
def service_worker() -> FileResponse:
    return FileResponse(
        STATIC / "sw.js",
        media_type="text/javascript",
        headers={"Service-Worker-Allowed": f"{BASE_PATH}/", "Cache-Control": "no-cache"},
    )


@app.get("/")
@app.get("/report/{kind}")
@app.get("/report/{kind}/{slug}")
@app.get("/case/{slug}")
@app.get("/concept/{slug}")
def page(kind: str | None = None, slug: str | None = None) -> FileResponse:
    return FileResponse(STATIC / "index.html", media_type="text/html")
