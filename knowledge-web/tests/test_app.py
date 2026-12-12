import asyncio
import json
import tempfile
import unittest
from datetime import datetime, timezone, timedelta
from pathlib import Path
from unittest.mock import patch

import app


async def request(path: str):
    """Exercise the ASGI app directly, without depending on local TCP access."""
    messages = []
    scope = {
        "type": "http",
        "asgi": {"version": "3.0"},
        "method": "GET",
        "scheme": "http",
        "path": path,
        "raw_path": path.encode(),
        "root_path": "",
        "query_string": b"",
        "headers": [],
        "client": ("127.0.0.1", 12345),
        "server": ("127.0.0.1", 8767),
    }

    received = False

    async def receive():
        nonlocal received
        if not received:
            received = True
            return {"type": "http.request", "body": b"", "more_body": False}
        return {"type": "http.disconnect"}

    async def send(message):
        messages.append(message)

    await app.local_app(scope, receive, send)
    status = next(message["status"] for message in messages if message["type"] == "http.response.start")
    body = b"".join(message.get("body", b"") for message in messages if message["type"] == "http.response.body")
    return status, body


class KnowledgeWebTests(unittest.TestCase):
    def test_routes_and_content(self):
        for path in ("/knowledge/", "/knowledge/report/morning", "/knowledge/case/shared-bikes"):
            status, _ = asyncio.run(request(path))
            self.assertEqual(status, 200, path)

        status, body = asyncio.run(request("/knowledge/api/library"))
        self.assertEqual(status, 200)
        data = json.loads(body)
        self.assertEqual(data["concepts"][0]["slug"], "externality")

        status, body = asyncio.run(request("/knowledge/manifest.webmanifest"))
        self.assertEqual(status, 200)
        self.assertEqual(json.loads(body)["start_url"], "/knowledge/")

    def test_future_report_is_not_published_early(self):
        now = datetime(2026, 12, 12, 8, 0, tzinfo=timezone(timedelta(hours=8)))
        content = {
            "site": {},
            "reports": [
                {"id": "ready", "publish_at": "2026-12-12T07:30:00+08:00"},
                {"id": "later", "publish_at": "2026-12-12T19:00:00+08:00"},
            ],
            "cases": [],
            "concepts": [],
        }
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "library.json"
            path.write_text(json.dumps(content), encoding="utf-8")
            with patch.object(app, "CONTENT", path):
                published = app.library(now)
        self.assertEqual([item["id"] for item in published["reports"]], ["ready"])


if __name__ == "__main__":
    unittest.main()
