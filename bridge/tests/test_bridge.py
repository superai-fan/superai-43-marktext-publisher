from __future__ import annotations

import sys
from pathlib import Path

from fastapi.testclient import TestClient

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from server import app  # noqa: E402

client = TestClient(app)


def test_health_endpoint() -> None:
    resp = client.get("/api/health")
    assert resp.status_code == 200
    data = resp.json()
    assert data["status"] == "ok"
    assert "wechat" in data["platforms"]
    assert "zhihu" in data["platforms"]
    assert "juejin" in data["platforms"]
    assert "magazine" in data["platforms"]


def test_presets_crud() -> None:
    initial = client.get("/api/presets")
    assert initial.status_code == 200
    assert len(initial.json()) >= 1

    created = client.post(
        "/api/presets",
        json={
            "name": "掘金极简技术风格",
            "platform": "juejin",
            "auto_spacing": True,
            "convert_footnotes": True,
            "font_size": 15,
        },
    )
    assert created.status_code == 201
    preset = created.json()
    assert preset["name"] == "掘金极简技术风格"
    assert preset["platform"] == "juejin"

    deleted = client.delete(f"/api/presets/{preset['id']}")
    assert deleted.status_code == 200
    assert deleted.json()["deleted"] is True

    missing = client.delete("/api/presets/preset-not-exist")
    assert missing.status_code == 404


def test_publish_format_spacing_footnotes_and_inline_html() -> None:
    sample_md = "\n".join(
        [
            "## 第一章：高效写作",
            "",
            "在2026年使用Markdown进行创作，请参考[排版手册](https://example.com/manual)与`code2026中文`。",
            "",
            "> 清晰的层次比花哨的装饰更重要。",
            "",
            "```python",
            'msg = "代码块2026不加空格"',
            "```",
            "",
            "<script>alert('xss')</script>",
        ]
    )

    resp = client.post(
        "/api/publish/format",
        json={
            "title": "极简写作指南",
            "markdown": sample_md,
            "platform": "wechat",
            "auto_spacing": True,
            "convert_footnotes": True,
        },
    )
    assert resp.status_code == 200
    data = resp.json()

    # CJK-Latin spacing normalized while preserving code & URLs
    assert "在 2026 年使用 Markdown 进行创作" in data["normalized_markdown"]
    assert "`code2026中文`" in data["normalized_markdown"]
    assert 'msg = "代码块2026不加空格"' in data["normalized_markdown"]
    assert "https://example.com/manual" in data["normalized_markdown"]

    # External links converted to footnotes
    assert len(data["footnotes"]) == 1
    assert data["footnotes"][0]["index"] == 1
    assert data["footnotes"][0]["label"] == "排版手册"
    assert data["footnotes"][0]["url"] == "https://example.com/manual"

    # Inline styled HTML generated and raw script escaped
    html_out = data["inline_html"]
    assert 'style="' in html_out
    assert "参考链接" in html_out
    assert "https://example.com/manual" in html_out
    assert "<script>" not in html_out

    # Structural health report assertions
    report = data["report"]
    assert report["word_count"] > 10
    assert report["heading_count"] == 1
    assert report["code_block_count"] == 1
    assert report["external_link_count"] == 1
    assert report["spacing_fixes"] >= 3
    assert report["toc"][0]["text"] == "第一章：高效写作"


def test_publish_format_multiple_platforms_and_no_footnotes() -> None:
    for platform in ("zhihu", "juejin", "magazine"):
        resp = client.post(
            "/api/publish/format",
            json={
                "title": f"{platform} 排版测试",
                "markdown": "请访问[示例站点](https://example.com/site)。",
                "platform": platform,
                "auto_spacing": True,
                "convert_footnotes": False,
            },
        )
        assert resp.status_code == 200
        payload = resp.json()
        assert payload["platform"] == platform
        assert payload["footnotes"] == []
        assert 'href="https://example.com/site"' in payload["inline_html"]
        assert 'style="' in payload["inline_html"]


def test_jobs_and_batch_endpoints() -> None:
    job_resp = client.post(
        "/api/jobs",
        json={
            "title": "单篇发布任务",
            "markdown": "## 概述\n\n使用Python3.12快速排版。",
            "platform": "wechat",
        },
    )
    assert job_resp.status_code == 201
    job = job_resp.json()
    assert job["status"] == "completed"
    assert "使用 Python3.12 快速排版" in job["result"]["normalized_markdown"]

    get_resp = client.get(f"/api/jobs/{job['id']}")
    assert get_resp.status_code == 200
    assert get_resp.json()["id"] == job["id"]

    cancel_resp = client.post(f"/api/jobs/{job['id']}/cancel")
    assert cancel_resp.status_code == 200
    assert cancel_resp.json()["status"] == "cancelled"

    list_resp = client.get("/api/jobs")
    assert list_resp.status_code == 200
    assert any(j["id"] == job["id"] for j in list_resp.json())

    batch_resp = client.post(
        "/api/batch",
        json={
            "items": [
                {
                    "title": "文章一",
                    "markdown": "测试Batch1排版。",
                    "platform": "wechat",
                },
                {
                    "title": "文章二",
                    "markdown": "测试Batch2排版。",
                    "platform": "zhihu",
                },
            ]
        },
    )
    assert batch_resp.status_code == 201
    batch = batch_resp.json()
    assert batch["total"] == 2
    assert batch["completed"] == 2
    assert len(batch["jobs"]) == 2
