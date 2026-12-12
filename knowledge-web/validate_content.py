"""Check editorial content before publishing it to the server."""

import json
from datetime import datetime
from pathlib import Path
from urllib.parse import urlparse


CONTENT = Path(__file__).resolve().parent / "content" / "library.json"


def validate(data: dict) -> list[str]:
    errors: list[str] = []
    reports = data.get("reports", [])
    cases = data.get("cases", [])
    concepts = data.get("concepts", [])
    case_ids = {item.get("slug") for item in cases}
    concept_ids = {item.get("slug") for item in concepts}

    for group, items, key in (("reports", reports, "id"), ("cases", cases, "slug"), ("concepts", concepts, "slug")):
        values = [item.get(key) for item in items]
        if None in values or len(values) != len(set(values)):
            errors.append(f"{group}: {key} 缺失或重复")
        for item in items:
            label = item.get(key, "?")
            if item.get("publish_at"):
                try:
                    datetime.fromisoformat(item["publish_at"])
                except ValueError:
                    errors.append(f"{group}/{label}: publish_at 日期格式错误")
            for source in item.get("sources", []):
                url = urlparse(source.get("url", ""))
                if url.scheme != "https" or not url.hostname or not source.get("title"):
                    errors.append(f"{group}/{label}: 来源需要标题和 HTTPS 链接")
            if group == "reports" and not item.get("demo") and not item.get("sources"):
                errors.append(f"reports/{label}: 正式早晚报必须注明来源")
            audio = item.get("audio_url")
            if audio and not audio.startswith("/knowledge/static/audio/"):
                errors.append(f"{group}/{label}: audio_url 应指向 /knowledge/static/audio/ 下的文件")

    for item in reports:
        for case_id in item.get("related_cases", []):
            if case_id not in case_ids:
                errors.append(f"reports/{item.get('id')}: 案例 {case_id} 不存在")
        for concept_id in item.get("related_concepts", []):
            if concept_id not in concept_ids:
                errors.append(f"reports/{item.get('id')}: 知识点 {concept_id} 不存在")
    for item in cases:
        for concept_id in item.get("concept_ids", []):
            if concept_id not in concept_ids:
                errors.append(f"cases/{item.get('slug')}: 知识点 {concept_id} 不存在")
    for item in concepts:
        for case_id in item.get("case_ids", []):
            if case_id not in case_ids:
                errors.append(f"concepts/{item.get('slug')}: 案例 {case_id} 不存在")
    return errors


if __name__ == "__main__":
    with CONTENT.open(encoding="utf-8") as file:
        issues = validate(json.load(file))
    if issues:
        raise SystemExit("\n".join(issues))
    print("内容检查通过")
