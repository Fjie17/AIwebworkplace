import os
import base64
import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from fastapi import HTTPException
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import ec
from requests import Response
from pywebpush import webpush

import app as push_app


class FakeRequest:
    def __init__(self, data, code=""):
        self.data = data
        self.headers = {"X-Test-Code": code}

    async def json(self):
        return self.data


def run_immediate(coroutine):
    """Drive these handlers without an event loop; FakeRequest never suspends."""
    try:
        coroutine.send(None)
    except StopIteration as done:
        return done.value
    raise AssertionError("Handler unexpectedly yielded")


class PushAppTest(unittest.TestCase):
    def setUp(self):
        self.temp_dir = tempfile.TemporaryDirectory()
        self.data = Path(self.temp_dir.name)
        self.patches = [
            patch.object(push_app, "DATA", self.data),
            patch.object(push_app, "DB_FILE", self.data / "subscriptions.sqlite3"),
            patch.object(push_app, "PRIVATE_KEY_FILE", self.data / "vapid_private.pem"),
            patch.object(push_app, "PUBLIC_KEY_FILE", self.data / "vapid_public.txt"),
            patch.dict(os.environ, {"TEST_ACCESS_CODE": "test-code", "VAPID_SUBJECT": "mailto:test@example.com"}),
        ]
        for item in self.patches:
            item.start()

    def tearDown(self):
        for item in reversed(self.patches):
            item.stop()
        self.temp_dir.cleanup()

    def test_pages_manifest_and_vapid_key(self):
        self.assertTrue(str(push_app.home().path).endswith("index.html"))
        self.assertTrue(str(push_app.service_worker().path).endswith("sw.js"))
        self.assertTrue(str(push_app.manifest().path).endswith("manifest.webmanifest"))
        public_key = push_app.config()["publicKey"]
        self.assertGreater(len(public_key), 80)
        self.assertTrue((self.data / "vapid_private.pem").exists())

    def test_public_paths_stay_under_pwa_prefix(self):
        self.assertEqual(push_app.POST_URL, "/pwa-test/post/demo")
        manifest = json.loads((push_app.STATIC / "manifest.webmanifest").read_text(encoding="utf-8"))
        self.assertEqual(manifest["start_url"], "/pwa-test/")
        self.assertEqual(manifest["scope"], "/pwa-test/")
        self.assertTrue(all(icon["src"].startswith("/pwa-test/") for icon in manifest["icons"]))
        html = (push_app.STATIC / "index.html").read_text(encoding="utf-8")
        self.assertIn('href="/pwa-test/post/demo"', html)
        self.assertNotIn('href="/"', html)

    def test_subscription_access_validation_and_cooldown(self):
        subscription = {
            "endpoint": "https://fcm.googleapis.com/fcm/send/test",
            "keys": {"p256dh": "abcdefgh", "auth": "abcdefgh"},
        }
        with self.assertRaises(HTTPException) as denied:
            run_immediate(push_app.subscribe(FakeRequest(subscription)))
        self.assertEqual(denied.exception.status_code, 403)
        device_id = run_immediate(push_app.subscribe(FakeRequest(subscription, "test-code")))["deviceId"]
        self.assertEqual(
            run_immediate(push_app.subscribe(FakeRequest(subscription, "test-code")))["deviceId"],
            device_id,
        )
        with patch.object(push_app, "send_push") as send:
            result = run_immediate(push_app.test_notification(FakeRequest({"deviceId": device_id}, "test-code")))
            self.assertTrue(result["ok"])
            send.assert_called_once()
            with self.assertRaises(HTTPException) as cooldown:
                run_immediate(push_app.test_notification(FakeRequest({"deviceId": device_id}, "test-code")))
            self.assertEqual(cooldown.exception.status_code, 429)
        bad = dict(subscription, endpoint="https://127.0.0.1/private")
        with self.assertRaises(HTTPException) as rejected:
            run_immediate(push_app.subscribe(FakeRequest(bad, "test-code")))
        self.assertEqual(rejected.exception.status_code, 400)

    def test_vapid_key_can_encrypt_and_sign_without_network(self):
        push_app.ensure_storage()
        client_key = ec.generate_private_key(ec.SECP256R1())
        public_bytes = client_key.public_key().public_bytes(
            serialization.Encoding.X962,
            serialization.PublicFormat.UncompressedPoint,
        )
        encode = lambda value: base64.urlsafe_b64encode(value).rstrip(b"=").decode("ascii")
        subscription = {
            "endpoint": "https://fcm.googleapis.com/fcm/send/test",
            "keys": {"p256dh": encode(public_bytes), "auth": encode(os.urandom(16))},
        }

        class FakeSession:
            def post(self, url, **kwargs):
                self.url = url
                self.payload = kwargs["data"]
                response = Response()
                response.status_code = 201
                response._content = b""
                return response

        session = FakeSession()
        result = webpush(
            subscription_info=subscription,
            data='{"title":"晚报测试"}',
            vapid_private_key=str(push_app.PRIVATE_KEY_FILE),
            vapid_claims={"sub": "mailto:test@example.com"},
            requests_session=session,
            timeout=10,
        )
        self.assertEqual(result.status_code, 201)
        self.assertTrue(session.payload)
        self.assertEqual(session.url, subscription["endpoint"])


if __name__ == "__main__":
    unittest.main()
