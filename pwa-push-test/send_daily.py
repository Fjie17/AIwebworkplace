"""Send the demo daily digest to all subscribed test devices."""

import json

from pywebpush import WebPushException

from app import connect, send_push


def main() -> None:
    with connect() as db:
        rows = db.execute("SELECT id, subscription_json FROM subscriptions").fetchall()
    sent = failed = expired = 0
    for row in rows:
        try:
            send_push(
                json.loads(row["subscription_json"]),
                "晚报｜每日测试",
                "这是一条定时发送的测试晚报，点击查看详情。",
            )
            sent += 1
        except WebPushException as exc:
            status = getattr(getattr(exc, "response", None), "status_code", None)
            if status in (404, 410):
                with connect() as db:
                    db.execute("DELETE FROM subscriptions WHERE id = ?", (row["id"],))
                expired += 1
            else:
                failed += 1
                print(f"Push failed: status={status or 'unknown'}")
        except Exception as exc:
            failed += 1
            print(f"Push failed: {type(exc).__name__}")
    print(f"sent={sent} failed={failed} expired={expired}")


if __name__ == "__main__":
    main()
