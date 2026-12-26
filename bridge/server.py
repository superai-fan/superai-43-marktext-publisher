from __future__ import annotations

import html
import math
import re
import uuid
from datetime import datetime, timezone
from typing import Dict, List, Literal, Optional, Tuple

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

PlatformType = Literal["wechat", "zhihu", "juejin", "magazine"]

app = FastAPI(
    title="SuperAI 写作发布台本地排版引擎",
    version="1.0.0",
    description="提供中英文混排规范化、外链转文末脚注、多平台内联 HTML 生成与批量排版任务。",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


class PresetCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=80)
    platform: PlatformType = "wechat"
    auto_spacing: bool = True
    convert_footnotes: bool = True
    font_size: int = Field(default=15, ge=12, le=22)


class PresetItem(PresetCreate):
    id: str
    created_at: str


class FormatRequest(BaseModel):
    title: str = Field(default="未命名文章", max_length=200)
    author: str = Field(default="", max_length=80)
    summary: str = Field(default="", max_length=500)
    markdown: str = Field(..., min_length=0)
    platform: PlatformType = "wechat"
    auto_spacing: bool = True
    convert_footnotes: bool = True


class FootnoteEntry(BaseModel):
    index: int
    label: str
    url: str


class TocEntry(BaseModel):
    id: str
    level: int
    text: str


class ArticleReport(BaseModel):
    word_count: int
    cjk_chars: int
    latin_words: int
    paragraph_count: int
    heading_count: int
    code_block_count: int
    external_link_count: int
    reading_time_minutes: int
    spacing_fixes: int
    toc: List[TocEntry]
    suggestions: List[str]


class FormatResponse(BaseModel):
    platform: PlatformType
    normalized_markdown: str
    inline_html: str
    footnotes: List[FootnoteEntry]
    report: ArticleReport


class JobCreateRequest(BaseModel):
    title: str = Field(default="未命名文章", max_length=200)
    markdown: str = Field(...)
    platform: PlatformType = "wechat"
    auto_spacing: bool = True
    convert_footnotes: bool = True


class JobRecord(BaseModel):
    id: str
    title: str
    platform: PlatformType
    status: Literal["queued", "running", "completed", "cancelled"]
    created_at: str
    updated_at: str
    stages: List[str]
    result: Optional[FormatResponse] = None


class BatchRequest(BaseModel):
    items: List[JobCreateRequest] = Field(..., min_length=1, max_length=50)


class BatchResponse(BaseModel):
    batch_id: str
    total: int
    completed: int
    jobs: List[JobRecord]


def _utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def _safe_url(raw_url: str) -> str:
    trimmed = raw_url.strip()
    lower = trimmed.lower()
    if (
        lower.startswith("http://")
        or lower.startswith("https://")
        or lower.startswith("mailto:")
        or lower.startswith("#")
        or lower.startswith("/")
        or lower.startswith("./")
    ):
        return trimmed
    return "#"


def normalize_cjk_spacing(markdown: str) -> Tuple[str, int]:
    """Insert proper spaces between Chinese characters and Latin letters/digits
    while preserving fenced code blocks, inline code spans, and URLs."""
    lines = markdown.replace("\r\n", "\n").split("\n")
    in_fence = False
    fixes = 0
    out_lines: List[str] = []

    token_pattern = re.compile(r"(`[^`]+`|\]\([^)]+\)|https?://\S+)")
    cjk_latin = re.compile(r"([\u4e00-\u9fff])([A-Za-z0-9])")
    latin_cjk = re.compile(r"([A-Za-z0-9])([\u4e00-\u9fff])")
    punct_space = re.compile(r"([\u4e00-\u9fffA-Za-z0-9]) +([，。！？；：、）】》])")

    for line in lines:
        if re.match(r"^\s*(```|~~~)", line):
            in_fence = not in_fence
            out_lines.append(line)
            continue
        if in_fence:
            out_lines.append(line)
            continue

        protected: List[str] = []

        def _mask(match: re.Match[str]) -> str:
            idx = len(protected)
            protected.append(match.group(0))
            return f"\ue000{idx}\ue001"

        masked = token_pattern.sub(_mask, line)

        masked, n1 = cjk_latin.subn(r"\1 \2", masked)
        masked, n2 = latin_cjk.subn(r"\1 \2", masked)
        masked, n3 = punct_space.subn(r"\1\2", masked)
        fixes += n1 + n2 + n3

        def _unmask(match: re.Match[str]) -> str:
            idx = int(match.group(1))
            return protected[idx] if idx < len(protected) else ""

        restored = re.sub(r"\ue000(\d+)\ue001", _unmask, masked)
        out_lines.append(restored)

    return "\n".join(out_lines), fixes


def extract_toc(markdown: str) -> List[TocEntry]:
    lines = markdown.replace("\r\n", "\n").split("\n")
    in_fence = False
    toc: List[TocEntry] = []
    seq = 0
    for line in lines:
        if re.match(r"^\s*(```|~~~)", line):
            in_fence = not in_fence
            continue
        if in_fence:
            continue
        m = re.match(r"^(#{1,4})\s+(.+?)\s*#*$", line)
        if m:
            seq += 1
            text = re.sub(r"\[([^\]]+)\]\([^)]+\)", r"\1", m.group(2))
            text = re.sub(r"[*_`~]", "", text).strip()
            toc.append(TocEntry(id=f"sec-{seq}", level=len(m.group(1)), text=text))
    return toc


def convert_links_to_footnotes(markdown: str) -> Tuple[str, List[FootnoteEntry]]:
    lines = markdown.replace("\r\n", "\n").split("\n")
    in_fence = False
    footnotes: List[FootnoteEntry] = []
    url_to_index: Dict[str, int] = {}
    out_lines: List[str] = []
    link_re = re.compile(r"(?<!!)\[([^\]]+)\]\((https?://[^)\s]+)\)")

    for line in lines:
        if re.match(r"^\s*(```|~~~)", line):
            in_fence = not in_fence
            out_lines.append(line)
            continue
        if in_fence:
            out_lines.append(line)
            continue

        protected: List[str] = []

        def _mask_code(m: re.Match[str]) -> str:
            idx = len(protected)
            protected.append(m.group(0))
            return f"\ue002{idx}\ue003"

        masked = re.sub(r"`[^`]+`", _mask_code, line)

        def _replace_link(m: re.Match[str]) -> str:
            label = m.group(1).strip()
            url = m.group(2).strip()
            if url not in url_to_index:
                idx = len(footnotes) + 1
                url_to_index[url] = idx
                footnotes.append(FootnoteEntry(index=idx, label=label, url=url))
            idx = url_to_index[url]
            return f"{label}[[FN:{idx}]]"

        replaced = link_re.sub(_replace_link, masked)
        restored = re.sub(
            r"\ue002(\d+)\ue003",
            lambda m: protected[int(m.group(1))],
            replaced,
        )
        out_lines.append(restored)

    return "\n".join(out_lines), footnotes


THEME_CSS: Dict[PlatformType, Dict[str, str]] = {
    "wechat": {
        "container": "font-family: -apple-system, BlinkMacSystemFont, 'PingFang SC', 'Microsoft YaHei', sans-serif; font-size: 15px; line-height: 1.85; color: #1E293B; background-color: #FFFFFF;",
        "h1": "margin: 24px 0 12px 0; font-size: 21px; font-weight: 700; color: #0F172A; padding-bottom: 8px; border-bottom: 2px solid #0F172A;",
        "h2": "margin: 22px 0 10px 0; font-size: 18px; font-weight: 700; color: #0F172A; padding-left: 10px; border-left: 4px solid #16A34A;",
        "h3": "margin: 18px 0 8px 0; font-size: 16px; font-weight: 700; color: #0F172A;",
        "h4": "margin: 14px 0 6px 0; font-size: 15px; font-weight: 600; color: #334155;",
        "p": "margin: 0 0 16px 0; font-size: 15px; line-height: 1.85; color: #1E293B;",
        "blockquote": "margin: 16px 0; padding: 12px 16px; background-color: #F8FAFC; border-left: 3px solid #0F172A; color: #475569; font-size: 14px;",
        "pre": "margin: 16px 0; padding: 14px 16px; background-color: #F8FAFC; border: 1px solid #E5E7EB; border-radius: 8px; overflow-x: auto;",
        "code": "font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 13px; color: #0F172A; background-color: #F1F5F9; padding: 2px 6px; border-radius: 4px;",
        "pre_code": "font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 13px; color: #0F172A;",
        "ul": "margin: 0 0 16px 0; padding-left: 22px;",
        "ol": "margin: 0 0 16px 0; padding-left: 22px;",
        "li": "margin: 5px 0; line-height: 1.8; color: #1E293B;",
        "a": "color: #0F172A; text-decoration: underline;",
        "strong": "font-weight: 700; color: #0F172A;",
        "em": "font-style: italic; color: #334155;",
        "hr": "margin: 24px 0; border: none; border-top: 1px solid #E5E7EB;",
        "sup": "font-size: 11px; color: #16A34A; font-weight: 600; margin-left: 2px;",
        "footnote_box": "margin-top: 28px; padding-top: 14px; border-top: 1px dashed #CBD5E1;",
        "footnote_title": "margin: 0 0 8px 0; font-size: 13px; font-weight: 700; color: #0F172A;",
        "footnote_item": "margin: 4px 0; font-size: 12px; color: #64748B; word-break: break-all;",
    },
    "zhihu": {
        "container": "font-family: -apple-system, BlinkMacSystemFont, 'PingFang SC', 'Microsoft YaHei', sans-serif; font-size: 16px; line-height: 1.75; color: #121212; background-color: #FFFFFF;",
        "h1": "margin: 24px 0 12px 0; font-size: 22px; font-weight: 700; color: #121212;",
        "h2": "margin: 22px 0 10px 0; font-size: 19px; font-weight: 700; color: #121212; padding-bottom: 6px; border-bottom: 1px solid #EBEBEB;",
        "h3": "margin: 18px 0 8px 0; font-size: 17px; font-weight: 600; color: #121212;",
        "h4": "margin: 14px 0 6px 0; font-size: 15px; font-weight: 600; color: #444444;",
        "p": "margin: 0 0 18px 0; font-size: 16px; line-height: 1.75; color: #121212;",
        "blockquote": "margin: 16px 0; padding: 8px 16px; border-left: 3px solid #94A3B8; color: #52525B; background-color: #FAFAFA;",
        "pre": "margin: 16px 0; padding: 14px 16px; background-color: #F6F6F6; border: 1px solid #E5E7EB; border-radius: 6px; overflow-x: auto;",
        "code": "font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 13.5px; color: #0F172A; background-color: #F4F4F5; padding: 2px 5px; border-radius: 4px;",
        "pre_code": "font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 13px; color: #18181B;",
        "ul": "margin: 0 0 16px 0; padding-left: 22px;",
        "ol": "margin: 0 0 16px 0; padding-left: 22px;",
        "li": "margin: 5px 0; line-height: 1.75; color: #121212;",
        "a": "color: #0F172A; border-bottom: 1px solid #94A3B8; text-decoration: none;",
        "strong": "font-weight: 700; color: #0F172A;",
        "em": "font-style: italic; color: #444444;",
        "hr": "margin: 26px 0; border: none; border-top: 1px solid #EBEBEB;",
        "sup": "font-size: 11px; color: #475569; font-weight: 600; margin-left: 2px;",
        "footnote_box": "margin-top: 26px; padding-top: 14px; border-top: 1px solid #E5E7EB;",
        "footnote_title": "margin: 0 0 8px 0; font-size: 13px; font-weight: 700; color: #475569;",
        "footnote_item": "margin: 4px 0; font-size: 12px; color: #64748B; word-break: break-all;",
    },
    "juejin": {
        "container": "font-family: -apple-system, BlinkMacSystemFont, 'PingFang SC', 'Microsoft YaHei', sans-serif; font-size: 15px; line-height: 1.8; color: #1F2937; background-color: #FFFFFF;",
        "h1": "margin: 24px 0 12px 0; font-size: 22px; font-weight: 700; color: #0F172A; padding-bottom: 8px; border-bottom: 1px solid #E5E7EB;",
        "h2": "margin: 22px 0 10px 0; font-size: 18px; font-weight: 700; color: #0F172A; padding-bottom: 6px; border-bottom: 2px solid #E5E7EB;",
        "h3": "margin: 18px 0 8px 0; font-size: 16px; font-weight: 700; color: #0F172A;",
        "h4": "margin: 14px 0 6px 0; font-size: 15px; font-weight: 600; color: #334155;",
        "p": "margin: 0 0 15px 0; font-size: 15px; line-height: 1.8; color: #1F2937;",
        "blockquote": "margin: 16px 0; padding: 10px 14px; background-color: #F9FAFB; border-left: 4px solid #0F172A; color: #475569;",
        "pre": "margin: 16px 0; padding: 14px 16px; background-color: #F8FAFC; border: 1px solid #E2E8F0; border-radius: 8px; overflow-x: auto;",
        "code": "font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 13px; color: #0F172A; background-color: #F3F4F6; padding: 2px 6px; border-radius: 4px;",
        "pre_code": "font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 13px; color: #0F172A;",
        "ul": "margin: 0 0 15px 0; padding-left: 22px;",
        "ol": "margin: 0 0 15px 0; padding-left: 22px;",
        "li": "margin: 5px 0; line-height: 1.75; color: #1F2937;",
        "a": "color: #0F172A; text-decoration: underline;",
        "strong": "font-weight: 700; color: #0F172A;",
        "em": "font-style: italic; color: #475569;",
        "hr": "margin: 24px 0; border: none; border-top: 1px solid #E5E7EB;",
        "sup": "font-size: 11px; color: #0F172A; font-weight: 600; margin-left: 2px;",
        "footnote_box": "margin-top: 26px; padding: 14px 16px; background-color: #F9FAFB; border: 1px solid #E5E7EB; border-radius: 8px;",
        "footnote_title": "margin: 0 0 8px 0; font-size: 13px; font-weight: 700; color: #0F172A;",
        "footnote_item": "margin: 4px 0; font-size: 12px; color: #475569; word-break: break-all;",
    },
    "magazine": {
        "container": "font-family: 'Songti SC', Georgia, 'Times New Roman', serif; font-size: 16px; line-height: 1.95; color: #0F172A; background-color: #FFFFFF;",
        "h1": "margin: 30px 0 14px 0; font-size: 22px; font-weight: 700; color: #0F172A; text-align: center;",
        "h2": "margin: 26px 0 12px 0; font-size: 18px; font-weight: 700; color: #0F172A; border-bottom: 1px solid #E5E7EB; padding-bottom: 6px;",
        "h3": "margin: 20px 0 10px 0; font-size: 16px; font-weight: 700; color: #1E293B;",
        "h4": "margin: 16px 0 8px 0; font-size: 15px; font-weight: 600; color: #475569;",
        "p": "margin: 0 0 18px 0; font-size: 16px; line-height: 1.95; color: #1E293B;",
        "blockquote": "margin: 22px 0; padding: 14px 20px; border-left: 2px solid #0F172A; color: #475569; font-style: italic; background-color: #FAFAFA;",
        "pre": "margin: 18px 0; padding: 16px; background-color: #F9FAFB; border: 1px solid #E5E7EB; border-radius: 4px; overflow-x: auto;",
        "code": "font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 13px; color: #0F172A; background-color: #F3F4F6; padding: 2px 5px; border-radius: 3px;",
        "pre_code": "font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 13px; color: #0F172A;",
        "ul": "margin: 0 0 18px 0; padding-left: 22px;",
        "ol": "margin: 0 0 18px 0; padding-left: 22px;",
        "li": "margin: 6px 0; line-height: 1.9; color: #1E293B;",
        "a": "color: #0F172A; text-decoration: underline;",
        "strong": "font-weight: 700; color: #0F172A;",
        "em": "font-style: italic; color: #334155;",
        "hr": "margin: 30px auto; width: 40%; border: none; border-top: 1px solid #CBD5E1;",
        "sup": "font-size: 11px; color: #0F172A; font-weight: 600; margin-left: 2px;",
        "footnote_box": "margin-top: 32px; padding-top: 14px; border-top: 1px solid #0F172A;",
        "footnote_title": "margin: 0 0 8px 0; font-size: 12px; font-weight: 700; color: #0F172A;",
        "footnote_item": "margin: 4px 0; font-size: 12px; color: #64748B; word-break: break-all;",
    },
}


def _render_inline_markdown(text: str, styles: Dict[str, str]) -> str:
    escaped = html.escape(text, quote=True)

    # Inline code
    escaped = re.sub(
        r"`([^`]+)`",
        lambda m: f'<code style="{styles["code"]}">{m.group(1)}</code>',
        escaped,
    )
    # Footnote markers
    escaped = re.sub(
        r"\[\[FN:(\d+)\]\]",
        lambda m: f'<sup style="{styles["sup"]}">[{m.group(1)}]</sup>',
        escaped,
    )
    # Standard links (when footnote conversion is disabled)
    escaped = re.sub(
        r"(?<!!)\[([^\]]+)\]\(([^)\s]+)\)",
        lambda m: (
            f'<a href="{html.escape(_safe_url(html.unescape(m.group(2))), quote=True)}" '
            f'style="{styles["a"]}" target="_blank" rel="noopener noreferrer">{m.group(1)}</a>'
        ),
        escaped,
    )
    # Bold & italic
    escaped = re.sub(
        r"\*\*([^*]+)\*\*",
        lambda m: f'<strong style="{styles["strong"]}">{m.group(1)}</strong>',
        escaped,
    )
    escaped = re.sub(
        r"\*([^*]+)\*",
        lambda m: f'<em style="{styles["em"]}">{m.group(1)}</em>',
        escaped,
    )
    return escaped


def render_inline_html(
    markdown: str,
    title: str,
    platform: PlatformType,
    footnotes: List[FootnoteEntry],
) -> str:
    styles = THEME_CSS[platform]
    lines = markdown.replace("\r\n", "\n").split("\n")
    parts: List[str] = []

    if title.strip():
        parts.append(f'<h1 style="{styles["h1"]}">{html.escape(title.strip())}</h1>')

    in_code = False
    code_buf: List[str] = []
    list_type: Optional[str] = None
    list_buf: List[str] = []
    heading_seq = 0

    def _flush_list() -> None:
        nonlocal list_type, list_buf
        if list_type and list_buf:
            tag = list_type
            items = "".join(f'<li style="{styles["li"]}">{item}</li>' for item in list_buf)
            parts.append(f'<{tag} style="{styles[tag]}">{items}</{tag}>')
        list_type = None
        list_buf = []

    for line in lines:
        if re.match(r"^\s*```", line):
            _flush_list()
            if in_code:
                code_text = html.escape("\n".join(code_buf))
                parts.append(
                    f'<pre style="{styles["pre"]}"><code style="{styles["pre_code"]}">{code_text}</code></pre>'
                )
                code_buf = []
                in_code = False
            else:
                in_code = True
            continue

        if in_code:
            code_buf.append(line)
            continue

        stripped = line.strip()
        if not stripped:
            _flush_list()
            continue

        if re.match(r"^---+$", stripped):
            _flush_list()
            parts.append(f'<hr style="{styles["hr"]}" />')
            continue

        h_match = re.match(r"^(#{1,4})\s+(.+?)\s*#*$", stripped)
        if h_match:
            _flush_list()
            heading_seq += 1
            lvl = len(h_match.group(1))
            tag = f"h{lvl}"
            inner = _render_inline_markdown(h_match.group(2), styles)
            parts.append(f'<{tag} id="sec-{heading_seq}" style="{styles[tag]}">{inner}</{tag}>')
            continue

        if stripped.startswith(">"):
            _flush_list()
            quote_text = _render_inline_markdown(stripped.lstrip(">").strip(), styles)
            parts.append(f'<blockquote style="{styles["blockquote"]}">{quote_text}</blockquote>')
            continue

        ul_match = re.match(r"^[-*+]\s+(.+)$", stripped)
        if ul_match:
            if list_type != "ul":
                _flush_list()
                list_type = "ul"
            list_buf.append(_render_inline_markdown(ul_match.group(1), styles))
            continue

        ol_match = re.match(r"^\d+\.\s+(.+)$", stripped)
        if ol_match:
            if list_type != "ol":
                _flush_list()
                list_type = "ol"
            list_buf.append(_render_inline_markdown(ol_match.group(1), styles))
            continue

        _flush_list()
        parts.append(f'<p style="{styles["p"]}">{_render_inline_markdown(stripped, styles)}</p>')

    _flush_list()
    if in_code and code_buf:
        code_text = html.escape("\n".join(code_buf))
        parts.append(
            f'<pre style="{styles["pre"]}"><code style="{styles["pre_code"]}">{code_text}</code></pre>'
        )

    if footnotes:
        fn_items = "".join(
            f'<p style="{styles["footnote_item"]}">[{fn.index}] '
            f'{html.escape(fn.label)}：{html.escape(fn.url)}</p>'
            for fn in footnotes
        )
        parts.append(
            f'<section style="{styles["footnote_box"]}">'
            f'<div style="{styles["footnote_title"]}">参考链接</div>'
            f"{fn_items}</section>"
        )

    return f'<section style="{styles["container"]}">{"".join(parts)}</section>'


def analyze_article(markdown: str, spacing_fixes: int) -> ArticleReport:
    normalized = markdown.replace("\r\n", "\n")
    code_blocks = re.findall(r"```[\s\S]*?```", normalized)
    without_code = re.sub(r"```[\s\S]*?```", " ", normalized)
    without_code = re.sub(r"`[^`]+`", " ", without_code)

    cjk_chars = len(re.findall(r"[\u4e00-\u9fff]", without_code))
    latin_words = len(re.findall(r"[A-Za-z0-9]+(?:[-_'][A-Za-z0-9]+)*", without_code))
    word_count = cjk_chars + latin_words

    paragraphs = [
        p.strip()
        for p in re.split(r"\n\s*\n", normalized)
        if p.strip()
        and not re.match(r"^#{1,6}\s", p.strip())
        and not p.strip().startswith("```")
        and not re.match(r"^---+$", p.strip())
    ]

    toc = extract_toc(normalized)
    external_links = re.findall(r"(?<!!)\[[^\]]+\]\(https?://[^)\s]+\)", without_code)
    reading_minutes = max(1, math.ceil(word_count / 360))

    suggestions: List[str] = []
    if word_count == 0:
        suggestions.append("正文为空，请补充内容后再进行排版发布。")
    else:
        if len(toc) == 0:
            suggestions.append("建议增加二级标题划分章节，提升长文阅读层次。")
        if len(external_links) > 0:
            suggestions.append(f"检测到 {len(external_links)} 处外链，公众号发布建议开启文末脚注转换。")
        if any(len(p) > 260 for p in paragraphs):
            suggestions.append("存在超过 260 字的长段落，建议拆分以优化手机阅读体验。")
        if not suggestions:
            suggestions.append("文章结构均衡、字数节奏良好，适合多平台发布。")

    return ArticleReport(
        word_count=word_count,
        cjk_chars=cjk_chars,
        latin_words=latin_words,
        paragraph_count=len(paragraphs),
        heading_count=len(toc),
        code_block_count=len(code_blocks),
        external_link_count=len(external_links),
        reading_time_minutes=reading_minutes,
        spacing_fixes=spacing_fixes,
        toc=toc,
        suggestions=suggestions,
    )


def execute_format(req: FormatRequest) -> FormatResponse:
    text = req.markdown
    spacing_fixes = 0
    if req.auto_spacing:
        text, spacing_fixes = normalize_cjk_spacing(text)

    if req.convert_footnotes:
        processed_md, footnotes = convert_links_to_footnotes(text)
    else:
        processed_md, footnotes = text, []

    inline_html = render_inline_html(
        markdown=processed_md,
        title=req.title,
        platform=req.platform,
        footnotes=footnotes,
    )
    report = analyze_article(text, spacing_fixes)

    return FormatResponse(
        platform=req.platform,
        normalized_markdown=text,
        inline_html=inline_html,
        footnotes=footnotes,
        report=report,
    )


# In-memory stores
_PRESETS: Dict[str, PresetItem] = {
    "preset-wechat-default": PresetItem(
        id="preset-wechat-default",
        name="公众号极简清雅",
        platform="wechat",
        auto_spacing=True,
        convert_footnotes=True,
        font_size=15,
        created_at=_utc_now(),
    ),
    "preset-zhihu-default": PresetItem(
        id="preset-zhihu-default",
        name="知乎专栏深度长文",
        platform="zhihu",
        auto_spacing=True,
        convert_footnotes=False,
        font_size=16,
        created_at=_utc_now(),
    ),
}

_JOBS: Dict[str, JobRecord] = {}


@app.get("/api/health")
def get_health() -> Dict[str, object]:
    return {
        "status": "ok",
        "service": "superai-marktext-publisher-bridge",
        "version": "1.0.0",
        "platforms": ["wechat", "zhihu", "juejin", "magazine"],
        "presets_count": len(_PRESETS),
        "jobs_count": len(_JOBS),
    }


@app.get("/api/presets", response_model=List[PresetItem])
def list_presets() -> List[PresetItem]:
    return list(_PRESETS.values())


@app.post("/api/presets", response_model=PresetItem, status_code=201)
def create_preset(payload: PresetCreate) -> PresetItem:
    preset_id = f"preset-{uuid.uuid4().hex[:8]}"
    item = PresetItem(
        id=preset_id,
        name=payload.name,
        platform=payload.platform,
        auto_spacing=payload.auto_spacing,
        convert_footnotes=payload.convert_footnotes,
        font_size=payload.font_size,
        created_at=_utc_now(),
    )
    _PRESETS[preset_id] = item
    return item


@app.delete("/api/presets/{preset_id}")
def delete_preset(preset_id: str) -> Dict[str, object]:
    if preset_id not in _PRESETS:
        raise HTTPException(status_code=404, detail="Preset not found")
    del _PRESETS[preset_id]
    return {"deleted": True, "id": preset_id}


@app.post("/api/publish/format", response_model=FormatResponse)
def publish_format(payload: FormatRequest) -> FormatResponse:
    return execute_format(payload)


@app.post("/api/jobs", response_model=JobRecord, status_code=201)
def create_job(payload: JobCreateRequest) -> JobRecord:
    job_id = f"job-{uuid.uuid4().hex[:10]}"
    now = _utc_now()
    result = execute_format(
        FormatRequest(
            title=payload.title,
            markdown=payload.markdown,
            platform=payload.platform,
            auto_spacing=payload.auto_spacing,
            convert_footnotes=payload.convert_footnotes,
        )
    )
    job = JobRecord(
        id=job_id,
        title=payload.title,
        platform=payload.platform,
        status="completed",
        created_at=now,
        updated_at=_utc_now(),
        stages=[
            "parse_markdown",
            "normalize_cjk_spacing",
            "convert_footnotes",
            "inline_channel_css",
            "completed",
        ],
        result=result,
    )
    _JOBS[job_id] = job
    return job


@app.get("/api/jobs", response_model=List[JobRecord])
def list_jobs() -> List[JobRecord]:
    return list(_JOBS.values())


@app.get("/api/jobs/{job_id}", response_model=JobRecord)
def get_job(job_id: str) -> JobRecord:
    job = _JOBS.get(job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")
    return job


@app.post("/api/jobs/{job_id}/cancel", response_model=JobRecord)
def cancel_job(job_id: str) -> JobRecord:
    job = _JOBS.get(job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")
    updated = job.model_copy(update={"status": "cancelled", "updated_at": _utc_now()})
    _JOBS[job_id] = updated
    return updated


@app.post("/api/batch", response_model=BatchResponse, status_code=201)
def create_batch(payload: BatchRequest) -> BatchResponse:
    batch_id = f"batch-{uuid.uuid4().hex[:8]}"
    created_jobs: List[JobRecord] = []
    for item in payload.items:
        created_jobs.append(create_job(item))
    return BatchResponse(
        batch_id=batch_id,
        total=len(created_jobs),
        completed=sum(1 for j in created_jobs if j.status == "completed"),
        jobs=created_jobs,
    )
