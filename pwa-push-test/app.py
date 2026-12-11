"""Small Chrome PWA push test. Run behind HTTPS with uvicorn."""

from __future__ import annotations

import base64
import hmac
import json
import os
import secrets
import sqlite3
import time
from contextlib import closing, contextmanager
from pathlib import Path
from urllib.parse import urlparse

from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import ec
from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pywebpush import WebPushException, webpush

ROOT = Path(__file__).resolve().parent
DATA = ROOT / "data"
DB_FILE = DATA / "subscriptions.sqlite3"
PRIVATE_KEY_FILE = DATA / "vapid_private.pem"
PUBLIC_KEY_FILE = DATA / "vapid_public.txt"
STATIC = ROOT / "static"
PUBLIC_BASE_PATH = "/pwa-test"
POST_URL = f"{PUBLIC_BASE_PATH}/post/demo"
TEST_COOLDOWN_SECONDS = 30

app = FastAPI(docs_url=None, redoc_url=None)
app.mount("/static", StaticFiles(directory=STATIC), name="static")


def ensure_storage() -> None:
    DATA.mkdir(mode=0o700, parents=True, exist_ok=True)
    with closing(sqlite3.connect(DB_FILE)) as db:
        db.execute(
            """CREATE TABLE IF NOT EXISTS subscriptions (
                id TEXT PRIMARY KEY,
                endpoint TEXT NOT NULL UNIQUE,
                subscription_json TEXT NOT NULL,
                created_at INTEGER NOT NULL,
                last_test_at INTEGER NOT NULL DEFAULT 0
            )"""
        )
        db.commit()
    if not PRIVATE_KEY_FILE.exists() or not PUBLIC_KEY_FILE.exists():
        if PRIVATE_KEY_FILE.exists() != PUBLIC_KEY_FILE.exists():
            raise RuntimeError("VAPID key pair is incomplete; restore both key files")
        key = ec.generate_private_key(ec.SECP256R1())
        private_bytes = key.private_bytes(
            encoding=serialization.Encoding.PEM,
            format=serialization.PrivateFormat.PKCS8,
            encryption_algorithm=serialization.NoEncryption(),
        )
        public_bytes = key.public_key().public_bytes(
            encoding=serialization.Encoding.X962,
            format=serialization.PublicFormat.UncompressedPoint,
        )
        PRIVATE_KEY_FILE.write_bytes(private_bytes)
        PRIVATE_KEY_FILE.chmod(0o600)
        PUBLIC_KEY_FILE.write_text(
            base64.urlsafe_b64encode(public_bytes).rstrip(b"=").decode("ascii"),
            encoding="ascii",
        )


@contextmanager
def connect():
    ensure_storage()
    db = sqlite3.connect(DB_FILE, timeout=10)
    db.row_factory = sqlite3.Row
    try:
        yield db
        db.commit()
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()


def validate_subscription(value: object) -> dict:
    if not isinstance(value, dict):
        raise HTTPException(400, "订阅格式错误")
    endpoint = value.get("endpoint")
    keys = value.get("keys")
    if not isinstance(endpoint, str) or len(endpoint) > 2048:
        raise HTTPException(400, "订阅地址无效")
    parsed = urlparse(endpoint)
    # This test deliberately supports Chrome's FCM push endpoint only.
    if parsed.scheme != "https" or parsed.hostname != "fcm.googleapis.com":
        raise HTTPException(400, "当前测试仅支持 Chrome 推送通道")
    if not isinstance(keys, dict) or not all(
        isinstance(keys.get(k), str) and 8 <= len(keys[k]) <= 256
        for k in ("p256dh", "auth")
    ):
        raise HTTPException(400, "订阅密钥无效")
    return {"endpoint": endpoint, "keys": {k: keys[k] for k in ("p256dh", "auth")}}


def vapid_subject() -> str:
    subject = os.environ.get("VAPID_SUBJECT", "")
    if not (subject.startswith("mailto:") and "@" in subject):
        raise RuntimeError("Set VAPID_SUBJECT=mailto:your-email@example.com")
    return subject


def check_access_code(request: Request) -> None:
    expected = os.environ.get("TEST_ACCESS_CODE", "")
    supplied = request.headers.get("X-Test-Code", "")
    if not expected or not hmac.compare_digest(supplied, expected):
        raise HTTPException(403, "测试口令不正确，请检查服务器配置和页面输入")


def send_push(subscription: dict, title: str, body: str) -> None:
    payload = json.dumps(
        {"title": title, "body": body, "url": POST_URL}, ensure_ascii=False
    )
    webpush(
        subscription_info=subscription,
        data=payload,
        vapid_private_key=str(PRIVATE_KEY_FILE),
        vapid_claims={"sub": vapid_subject()},
        ttl=3600,
        timeout=10,
    )


@app.get("/")
@app.get("/post/demo")
def home() -> FileResponse:
    return FileResponse(STATIC / "index.html", media_type="text/html")


@app.get("/manifest.webmanifest")
def manifest() -> FileResponse:
    return FileResponse(
        STATIC / "manifest.webmanifest", media_type="application/manifest+json"
    )


@app.get("/sw.js")
def service_worker() -> FileResponse:
    return FileResponse(
        STATIC / "sw.js",
        media_type="text/javascript",
        headers={"Service-Worker-Allowed": f"{PUBLIC_BASE_PATH}/", "Cache-Control": "no-cache"},
    )


@app.get("/api/config")
def config() -> dict:
    ensure_storage()
    return {"publicKey": PUBLIC_KEY_FILE.read_text(encoding="ascii").strip()}


@app.post("/api/subscribe")
async def subscribe(request: Request) -> dict:
    check_access_code(request)
    try:
        raw = await request.json()
    except (ValueError, json.JSONDecodeError):
        raise HTTPException(400, "请求格式错误") from None
    subscription = validate_subscription(raw)
    endpoint = subscription["endpoint"]
    with connect() as db:
        existing = db.execute(
            "SELECT id FROM subscriptions WHERE endpoint = ?", (endpoint,)
        ).fetchone()
        if existing:
            device_id = existing["id"]
            db.execute(
                "UPDATE subscriptions SET subscription_json = ? WHERE id = ?",
                (json.dumps(subscription), device_id),
            )
        else:
            device_id = secrets.token_urlsafe(24)
            db.execute(
                "INSERT INTO subscriptions (id, endpoint, subscription_json, created_at) "
                "VALUES (?, ?, ?, ?)",
                (device_id, endpoint, json.dumps(subscription), int(time.time())),
            )
    return {"deviceId": device_id}


@app.post("/api/test")
async def test_notification(request: Request) -> dict:
    check_access_code(request)
    try:
        raw = await request.json()
    except (ValueError, json.JSONDecodeError):
        raise HTTPException(400, "请求格式错误") from None
    device_id = raw.get("deviceId") if isinstance(raw, dict) else None
    if not isinstance(device_id, str) or len(device_id) > 100:
        raise HTTPException(400, "设备标识无效")
    now = int(time.time())
    with connect() as db:
        row = db.execute(
            "SELECT subscription_json, last_test_at FROM subscriptions WHERE id = ?",
            (device_id,),
        ).fetchone()
        if not row:
            raise HTTPException(404, "订阅已失效，请重新开启通知")
        if now - row["last_test_at"] < TEST_COOLDOWN_SECONDS:
            raise HTTPException(429, "请等 30 秒后再试")
        db.execute(
            "UPDATE subscriptions SET last_test_at = ? WHERE id = ?", (now, device_id)
        )
    try:
        send_push(
            json.loads(row["subscription_json"]),
            "晚报测试消息",
            "通知已送达？点击这里打开测试帖子。",
        )
    except RuntimeError as exc:
        raise HTTPException(503, str(exc)) from exc
    except WebPushException as exc:
        status = getattr(getattr(exc, "response", None), "status_code", None)
        if status in (404, 410):
            with connect() as db:
                db.execute("DELETE FROM subscriptions WHERE id = ?", (device_id,))
            raise HTTPException(410, "订阅已失效，请重新开启通知") from exc
        raise HTTPException(502, f"推送通道发送失败（{status or '未知状态'}）") from exc
    except Exception as exc:
        raise HTTPException(502, "无法连接 Chrome 推送通道，请检查服务器网络") from exc
    return {"ok": True, "message": "已交给 Chrome 推送通道，请查看手机通知"}
