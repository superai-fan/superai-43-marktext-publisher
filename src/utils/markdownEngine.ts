import { marked, Renderer, Tokens } from 'marked';
import DOMPurify from 'dompurify';
import {
  ArticleMetadata,
  ArticleStats,
  FootnoteItem,
  PlatformThemeId,
  TocItem,
} from '../types/article';

export interface ParsedDocument {
  metadata: ArticleMetadata;
  body: string;
}

const DEFAULT_META: ArticleMetadata = {
  title: '未命名文章',
  author: '',
  summary: '',
  tags: '',
  date: new Date().toISOString().slice(0, 10),
};

export function escapeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function sanitizeUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return '#';
  const lower = trimmed.toLowerCase();
  if (
    lower.startsWith('http://') ||
    lower.startsWith('https://') ||
    lower.startsWith('mailto:') ||
    lower.startsWith('#') ||
    lower.startsWith('/') ||
    lower.startsWith('./')
  ) {
    return trimmed;
  }
  return '#';
}

export function parseFrontmatter(raw: string): ParsedDocument {
  const normalized = raw.replace(/\r\n/g, '\n');
  const match = normalized.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  if (!match) {
    const firstHeading = normalized.match(/^#\s+(.+)$/m);
    return {
      metadata: {
        ...DEFAULT_META,
        title: firstHeading ? firstHeading[1].trim() : DEFAULT_META.title,
      },
      body: normalized,
    };
  }

  const yamlBlock = match[1];
  const body = match[2];
  const metadata: ArticleMetadata = { ...DEFAULT_META };

  for (const line of yamlBlock.split('\n')) {
    const idx = line.indexOf(':');
    if (idx <= 0) continue;
    const key = line.slice(0, idx).trim().toLowerCase();
    let val = line.slice(idx + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (key === 'title') metadata.title = val || DEFAULT_META.title;
    if (key === 'author') metadata.author = val;
    if (key === 'summary' || key === 'description') metadata.summary = val;
    if (key === 'tags') metadata.tags = val.replace(/^\[|\]$/g, '').trim();
    if (key === 'date') metadata.date = val;
  }

  return { metadata, body };
}

export function serializeFrontmatter(meta: ArticleMetadata, body: string): string {
  const clean = (v: string) => v.replace(/\r?\n/g, ' ').replace(/"/g, '\\"').trim();
  const lines = [
    '---',
    `title: "${clean(meta.title || '未命名文章')}"`,
    `author: "${clean(meta.author)}"`,
    `summary: "${clean(meta.summary)}"`,
    `tags: "${clean(meta.tags)}"`,
    `date: "${clean(meta.date)}"`,
    '---',
    '',
  ];
  return `${lines.join('\n')}${body.replace(/^\n+/, '')}`;
}

/**
 * Optimizes spacing between Chinese characters and Latin letters/digits,
 * while strictly preserving fenced code blocks, inline code, and Markdown URLs.
 */
export function optimizeCjkSpacing(markdown: string): {
  text: string;
  fixesCount: number;
} {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  let inCodeFence = false;
  let fixesCount = 0;

  const transformSegment = (segment: string): string => {
    let out = segment;
    // CJK followed by ASCII alphanumeric
    out = out.replace(/([\u4e00-\u9fff])([A-Za-z0-9])/g, (_m, a, b) => {
      fixesCount += 1;
      return `${a} ${b}`;
    });
    // ASCII alphanumeric followed by CJK
    out = out.replace(/([A-Za-z0-9])([\u4e00-\u9fff])/g, (_m, a, b) => {
      fixesCount += 1;
      return `${a} ${b}`;
    });
    // Remove extra spaces before Chinese full-width punctuation
    out = out.replace(/([\u4e00-\u9fffA-Za-z0-9]) +([，。！？；：、）】》])/g, (_m, a, b) => {
      fixesCount += 1;
      return `${a}${b}`;
    });
    return out;
  };

  const processedLines = lines.map((line) => {
    if (/^\s*(```|~~~)/.test(line)) {
      inCodeFence = !inCodeFence;
      return line;
    }
    if (inCodeFence) {
      return line;
    }

    // Protect inline code spans and markdown link/image URL targets
    const protectedTokens: string[] = [];
    const masked = line.replace(
      /(`[^`]+`|\]\([^)]+\)|https?:\/\/\S+)/g,
      (match) => {
        const key = `\uE000${protectedTokens.length}\uE001`;
        protectedTokens.push(match);
        return key;
      },
    );

    const spaced = transformSegment(masked);
    return spaced.replace(/\uE000(\d+)\uE001/g, (_m, idx) => protectedTokens[Number(idx)] ?? '');
  });

  return {
    text: processedLines.join('\n'),
    fixesCount,
  };
}

export function extractToc(markdown: string): TocItem[] {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  let inCodeFence = false;
  const items: TocItem[] = [];
  let seq = 0;

  lines.forEach((line, lineIndex) => {
    if (/^\s*(```|~~~)/.test(line)) {
      inCodeFence = !inCodeFence;
      return;
    }
    if (inCodeFence) return;

    const match = line.match(/^(#{1,4})\s+(.+?)\s*#*$/);
    if (match) {
      seq += 1;
      const cleanText = match[2]
        .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
        .replace(/[*_`~]/g, '')
        .trim();
      items.push({
        id: `sec-${seq}`,
        level: match[1].length,
        text: cleanText,
        lineIndex,
      });
    }
  });

  return items;
}

export function computeArticleStats(markdown: string): ArticleStats {
  const normalized = markdown.replace(/\r\n/g, '\n');
  const codeBlockMatches = normalized.match(/```[\s\S]*?```/g) ?? [];
  const codeBlockCount = codeBlockMatches.length;

  const withoutCode = normalized
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`[^`]+`/g, ' ');

  const cjkMatches = withoutCode.match(/[\u4e00-\u9fff]/g) ?? [];
  const latinMatches = withoutCode.match(/[A-Za-z0-9]+(?:[-_'][A-Za-z0-9]+)*/g) ?? [];

  const cjkChars = cjkMatches.length;
  const latinWords = latinMatches.length;
  const totalWords = cjkChars + latinWords;

  const paragraphs = normalized
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter((p) => p.length > 0 && !/^#{1,6}\s/.test(p) && !/^```/.test(p) && !/^---+$/.test(p));

  const toc = extractToc(normalized);
  const linkMatches = withoutCode.match(/(?<!!)\[[^\]]+\]\(https?:\/\/[^)]+\)/g) ?? [];

  const readingTimeMinutes = Math.max(1, Math.ceil(totalWords / 360));

  const suggestions: string[] = [];
  if (totalWords === 0) {
    suggestions.push('开始输入正文，右侧将实时生成多平台排版效果。');
  } else {
    if (toc.length === 0) {
      suggestions.push('建议添加二级标题（##）拆分章节，提升长文可读性。');
    }
    if (/[\u4e00-\u9fff][A-Za-z0-9]|[A-Za-z0-9][\u4e00-\u9fff]/.test(withoutCode)) {
      suggestions.push('检测到中英文紧贴排列，可点击「智能中英排版」一键优化。');
    }
    if (linkMatches.length > 0) {
      suggestions.push(`包含 ${linkMatches.length} 处外部链接，公众号发布建议开启「外链转文末脚注」。`);
    }
    if (paragraphs.some((p) => p.length > 260)) {
      suggestions.push('存在超过 260 字的长自然段，手机阅读建议拆分为更短段落。');
    }
    if (suggestions.length === 0) {
      suggestions.push('文章结构清晰、节奏良好，可直接复制或导出发布。');
    }
  }

  return {
    totalWords,
    cjkChars,
    latinWords,
    paragraphCount: paragraphs.length,
    headingCount: toc.length,
    codeBlockCount,
    externalLinkCount: linkMatches.length,
    readingTimeMinutes,
    suggestions,
  };
}

export function extractFootnotes(markdown: string): {
  processedMarkdown: string;
  footnotes: FootnoteItem[];
} {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  let inCodeFence = false;
  const footnotes: FootnoteItem[] = [];
  const urlToIndex = new Map<string, number>();

  const processedLines = lines.map((line) => {
    if (/^\s*(```|~~~)/.test(line)) {
      inCodeFence = !inCodeFence;
      return line;
    }
    if (inCodeFence) return line;

    // Preserve inline code
    const codeTokens: string[] = [];
    const masked = line.replace(/`[^`]+`/g, (m) => {
      const k = `\uE002${codeTokens.length}\uE003`;
      codeTokens.push(m);
      return k;
    });

    const replaced = masked.replace(
      /(?<!!)\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g,
      (_m, label: string, url: string) => {
        let index = urlToIndex.get(url);
        if (!index) {
          index = footnotes.length + 1;
          urlToIndex.set(url, index);
          footnotes.push({ index, label: label.trim(), url: url.trim() });
        }
        return `${label}<sup>[${index}]</sup>`;
      },
    );

    return replaced.replace(/\uE002(\d+)\uE003/g, (_m, idx) => codeTokens[Number(idx)] ?? '');
  });

  return {
    processedMarkdown: processedLines.join('\n'),
    footnotes,
  };
}

interface ThemeStyleMap {
  container: string;
  metaCard: string;
  metaTitle: string;
  metaSub: string;
  h1: string;
  h2: string;
  h3: string;
  h4: string;
  p: string;
  blockquote: string;
  codeInline: string;
  pre: string;
  preCode: string;
  ul: string;
  ol: string;
  li: string;
  hr: string;
  a: string;
  strong: string;
  em: string;
  table: string;
  th: string;
  td: string;
  img: string;
  sup: string;
  footnoteBox: string;
  footnoteTitle: string;
  footnoteItem: string;
}

const FONT_SANS =
  "-apple-system, BlinkMacSystemFont, 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', 'Helvetica Neue', sans-serif";
const FONT_SERIF =
  "'Songti SC', 'Noto Serif SC', Georgia, 'Times New Roman', serif";
const FONT_MONO =
  "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', monospace";

const THEME_STYLES: Record<PlatformThemeId, ThemeStyleMap> = {
  wechat: {
    container: `font-family: ${FONT_SANS}; font-size: 15px; line-height: 1.85; color: #1E293B; letter-spacing: 0.03em; word-break: break-word; background-color: #FFFFFF; padding: 8px 4px;`,
    metaCard: `margin: 0 0 24px 0; padding: 0 0 16px 0; border-bottom: 1px solid #E5E7EB;`,
    metaTitle: `margin: 0 0 8px 0; font-size: 22px; font-weight: 700; line-height: 1.4; color: #0F172A;`,
    metaSub: `margin: 0; font-size: 13px; color: #64748B; line-height: 1.6;`,
    h1: `margin: 28px 0 14px 0; font-size: 21px; font-weight: 700; line-height: 1.4; color: #0F172A; padding-bottom: 8px; border-bottom: 2px solid #0F172A;`,
    h2: `margin: 26px 0 12px 0; font-size: 18px; font-weight: 700; line-height: 1.45; color: #0F172A; padding-left: 10px; border-left: 4px solid #16A34A;`,
    h3: `margin: 20px 0 10px 0; font-size: 16px; font-weight: 700; line-height: 1.45; color: #0F172A;`,
    h4: `margin: 16px 0 8px 0; font-size: 15px; font-weight: 600; line-height: 1.45; color: #334155;`,
    p: `margin: 0 0 16px 0; font-size: 15px; line-height: 1.85; color: #1E293B; text-align: left;`,
    blockquote: `margin: 18px 0; padding: 12px 16px; background-color: #F8FAFC; border-left: 3px solid #0F172A; color: #475569; font-size: 14px; line-height: 1.75; border-radius: 0 6px 6px 0;`,
    codeInline: `font-family: ${FONT_MONO}; font-size: 13px; color: #0F172A; background-color: #F1F5F9; padding: 2px 6px; border-radius: 4px; border: 1px solid #E2E8F0;`,
    pre: `margin: 18px 0; padding: 14px 16px; background-color: #F8FAFC; border: 1px solid #E5E7EB; border-radius: 8px; overflow-x: auto; line-height: 1.6;`,
    preCode: `font-family: ${FONT_MONO}; font-size: 13px; color: #0F172A; background: transparent; padding: 0; border: none;`,
    ul: `margin: 0 0 16px 0; padding-left: 22px; list-style-type: disc;`,
    ol: `margin: 0 0 16px 0; padding-left: 22px; list-style-type: decimal;`,
    li: `margin: 6px 0; font-size: 15px; line-height: 1.8; color: #1E293B;`,
    hr: `margin: 26px 0; border: none; border-top: 1px solid #E5E7EB;`,
    a: `color: #0F172A; text-decoration: underline; text-underline-offset: 3px; font-weight: 500;`,
    strong: `font-weight: 700; color: #0F172A;`,
    em: `font-style: italic; color: #334155;`,
    table: `width: 100%; border-collapse: collapse; margin: 18px 0; font-size: 14px;`,
    th: `text-align: left; padding: 10px 12px; background-color: #F8FAFC; border: 1px solid #E5E7EB; font-weight: 600; color: #0F172A;`,
    td: `padding: 10px 12px; border: 1px solid #E5E7EB; color: #334155; line-height: 1.65;`,
    img: `max-width: 100%; height: auto; display: block; margin: 16px auto; border-radius: 6px; border: 1px solid #E5E7EB;`,
    sup: `font-size: 11px; color: #16A34A; font-weight: 600; margin-left: 2px;`,
    footnoteBox: `margin-top: 30px; padding-top: 16px; border-top: 1px dashed #CBD5E1;`,
    footnoteTitle: `margin: 0 0 10px 0; font-size: 13px; font-weight: 700; color: #0F172A; letter-spacing: 0.05em;`,
    footnoteItem: `margin: 4px 0; font-size: 12px; line-height: 1.65; color: #64748B; word-break: break-all;`,
  },
  zhihu: {
    container: `font-family: ${FONT_SANS}; font-size: 16px; line-height: 1.75; color: #121212; word-break: break-word; background-color: #FFFFFF; padding: 8px 4px;`,
    metaCard: `margin: 0 0 24px 0; padding-bottom: 16px; border-bottom: 1px solid #EBEBEB;`,
    metaTitle: `margin: 0 0 8px 0; font-size: 24px; font-weight: 700; line-height: 1.35; color: #121212;`,
    metaSub: `margin: 0; font-size: 13px; color: #646464; line-height: 1.6;`,
    h1: `margin: 28px 0 14px 0; font-size: 22px; font-weight: 700; line-height: 1.4; color: #121212;`,
    h2: `margin: 26px 0 12px 0; font-size: 19px; font-weight: 700; line-height: 1.45; color: #121212; padding-bottom: 6px; border-bottom: 1px solid #EBEBEB;`,
    h3: `margin: 20px 0 10px 0; font-size: 17px; font-weight: 600; line-height: 1.45; color: #121212;`,
    h4: `margin: 16px 0 8px 0; font-size: 15px; font-weight: 600; color: #444444;`,
    p: `margin: 0 0 18px 0; font-size: 16px; line-height: 1.75; color: #121212;`,
    blockquote: `margin: 18px 0; padding: 8px 16px; border-left: 3px solid #94A3B8; color: #52525B; font-size: 15px; line-height: 1.7; background-color: #FAFAFA;`,
    codeInline: `font-family: ${FONT_MONO}; font-size: 13.5px; color: #0F172A; background-color: #F4F4F5; padding: 2px 5px; border-radius: 4px;`,
    pre: `margin: 18px 0; padding: 14px 16px; background-color: #F6F6F6; border: 1px solid #E5E7EB; border-radius: 6px; overflow-x: auto; line-height: 1.6;`,
    preCode: `font-family: ${FONT_MONO}; font-size: 13px; color: #18181B; background: transparent; padding: 0;`,
    ul: `margin: 0 0 16px 0; padding-left: 22px; list-style-type: disc;`,
    ol: `margin: 0 0 16px 0; padding-left: 22px; list-style-type: decimal;`,
    li: `margin: 6px 0; font-size: 16px; line-height: 1.75; color: #121212;`,
    hr: `margin: 28px 0; border: none; border-top: 1px solid #EBEBEB;`,
    a: `color: #0F172A; border-bottom: 1px solid #94A3B8; text-decoration: none;`,
    strong: `font-weight: 700; color: #0F172A;`,
    em: `font-style: italic; color: #444444;`,
    table: `width: 100%; border-collapse: collapse; margin: 18px 0; font-size: 14px;`,
    th: `text-align: left; padding: 10px 12px; background-color: #F9FAFB; border: 1px solid #E5E7EB; font-weight: 600; color: #121212;`,
    td: `padding: 10px 12px; border: 1px solid #E5E7EB; color: #27272A;`,
    img: `max-width: 100%; height: auto; display: block; margin: 16px auto; border-radius: 4px;`,
    sup: `font-size: 11px; color: #475569; font-weight: 600; margin-left: 2px;`,
    footnoteBox: `margin-top: 28px; padding-top: 14px; border-top: 1px solid #E5E7EB;`,
    footnoteTitle: `margin: 0 0 8px 0; font-size: 13px; font-weight: 700; color: #475569;`,
    footnoteItem: `margin: 4px 0; font-size: 12px; line-height: 1.6; color: #64748B; word-break: break-all;`,
  },
  juejin: {
    container: `font-family: ${FONT_SANS}; font-size: 15px; line-height: 1.8; color: #1F2937; word-break: break-word; background-color: #FFFFFF; padding: 8px 4px;`,
    metaCard: `margin: 0 0 24px 0; padding: 14px 16px; background-color: #F9FAFB; border: 1px solid #E5E7EB; border-radius: 8px;`,
    metaTitle: `margin: 0 0 6px 0; font-size: 22px; font-weight: 700; line-height: 1.4; color: #0F172A;`,
    metaSub: `margin: 0; font-size: 13px; color: #64748B;`,
    h1: `margin: 28px 0 14px 0; font-size: 22px; font-weight: 700; color: #0F172A; padding-bottom: 8px; border-bottom: 1px solid #E5E7EB;`,
    h2: `margin: 26px 0 12px 0; font-size: 18px; font-weight: 700; color: #0F172A; padding-bottom: 6px; border-bottom: 2px solid #E5E7EB;`,
    h3: `margin: 20px 0 10px 0; font-size: 16px; font-weight: 700; color: #0F172A;`,
    h4: `margin: 16px 0 8px 0; font-size: 15px; font-weight: 600; color: #334155;`,
    p: `margin: 0 0 15px 0; font-size: 15px; line-height: 1.8; color: #1F2937;`,
    blockquote: `margin: 16px 0; padding: 10px 14px; background-color: #F9FAFB; border-left: 4px solid #0F172A; color: #475569; font-size: 14px;`,
    codeInline: `font-family: ${FONT_MONO}; font-size: 13px; color: #0F172A; background-color: #F3F4F6; padding: 2px 6px; border-radius: 4px;`,
    pre: `margin: 16px 0; padding: 14px 16px; background-color: #F8FAFC; border: 1px solid #E2E8F0; border-radius: 8px; overflow-x: auto; line-height: 1.65;`,
    preCode: `font-family: ${FONT_MONO}; font-size: 13px; color: #0F172A; background: transparent; padding: 0;`,
    ul: `margin: 0 0 15px 0; padding-left: 22px; list-style-type: disc;`,
    ol: `margin: 0 0 15px 0; padding-left: 22px; list-style-type: decimal;`,
    li: `margin: 5px 0; font-size: 15px; line-height: 1.75; color: #1F2937;`,
    hr: `margin: 24px 0; border: none; border-top: 1px solid #E5E7EB;`,
    a: `color: #0F172A; text-decoration: underline; text-underline-offset: 2px;`,
    strong: `font-weight: 700; color: #0F172A;`,
    em: `font-style: italic; color: #475569;`,
    table: `width: 100%; border-collapse: collapse; margin: 16px 0; font-size: 13.5px;`,
    th: `text-align: left; padding: 9px 12px; background-color: #F1F5F9; border: 1px solid #CBD5E1; font-weight: 600; color: #0F172A;`,
    td: `padding: 9px 12px; border: 1px solid #E2E8F0; color: #334155;`,
    img: `max-width: 100%; height: auto; display: block; margin: 16px auto; border-radius: 6px;`,
    sup: `font-size: 11px; color: #0F172A; font-weight: 600; margin-left: 2px;`,
    footnoteBox: `margin-top: 28px; padding: 14px 16px; background-color: #F9FAFB; border: 1px solid #E5E7EB; border-radius: 8px;`,
    footnoteTitle: `margin: 0 0 8px 0; font-size: 13px; font-weight: 700; color: #0F172A;`,
    footnoteItem: `margin: 4px 0; font-size: 12px; line-height: 1.6; color: #475569; word-break: break-all;`,
  },
  magazine: {
    container: `font-family: ${FONT_SERIF}; font-size: 16px; line-height: 1.95; color: #0F172A; letter-spacing: 0.04em; word-break: break-word; background-color: #FFFFFF; padding: 12px 6px;`,
    metaCard: `margin: 0 0 30px 0; padding-bottom: 20px; border-bottom: 2px solid #0F172A; text-align: center;`,
    metaTitle: `margin: 0 0 10px 0; font-size: 25px; font-weight: 700; line-height: 1.35; color: #0F172A; letter-spacing: 0.02em;`,
    metaSub: `margin: 0; font-family: ${FONT_SANS}; font-size: 12.5px; color: #64748B; letter-spacing: 0.04em;`,
    h1: `margin: 34px 0 16px 0; font-size: 22px; font-weight: 700; line-height: 1.4; color: #0F172A; text-align: center;`,
    h2: `margin: 30px 0 14px 0; font-size: 18px; font-weight: 700; line-height: 1.45; color: #0F172A; border-bottom: 1px solid #E5E7EB; padding-bottom: 8px;`,
    h3: `margin: 22px 0 10px 0; font-size: 16px; font-weight: 700; color: #1E293B;`,
    h4: `margin: 18px 0 8px 0; font-size: 15px; font-weight: 600; color: #475569;`,
    p: `margin: 0 0 18px 0; font-size: 16px; line-height: 1.95; color: #1E293B;`,
    blockquote: `margin: 24px 0; padding: 14px 20px; border-left: 2px solid #0F172A; color: #475569; font-style: italic; font-size: 15px; line-height: 1.85; background-color: #FAFAFA;`,
    codeInline: `font-family: ${FONT_MONO}; font-size: 13px; color: #0F172A; background-color: #F3F4F6; padding: 2px 5px; border-radius: 3px;`,
    pre: `margin: 20px 0; padding: 16px; background-color: #F9FAFB; border: 1px solid #E5E7EB; border-radius: 4px; overflow-x: auto; line-height: 1.6;`,
    preCode: `font-family: ${FONT_MONO}; font-size: 13px; color: #0F172A; background: transparent; padding: 0;`,
    ul: `margin: 0 0 18px 0; padding-left: 22px; list-style-type: disc;`,
    ol: `margin: 0 0 18px 0; padding-left: 22px; list-style-type: decimal;`,
    li: `margin: 6px 0; font-size: 16px; line-height: 1.9; color: #1E293B;`,
    hr: `margin: 32px auto; width: 40%; border: none; border-top: 1px solid #CBD5E1;`,
    a: `color: #0F172A; text-decoration: underline; text-underline-offset: 4px;`,
    strong: `font-weight: 700; color: #0F172A;`,
    em: `font-style: italic; color: #334155;`,
    table: `width: 100%; border-collapse: collapse; margin: 22px 0; font-family: ${FONT_SANS}; font-size: 13.5px;`,
    th: `text-align: left; padding: 10px 12px; border-top: 2px solid #0F172A; border-bottom: 1px solid #0F172A; font-weight: 600; color: #0F172A;`,
    td: `padding: 10px 12px; border-bottom: 1px solid #E5E7EB; color: #334155;`,
    img: `max-width: 100%; height: auto; display: block; margin: 20px auto;`,
    sup: `font-family: ${FONT_SANS}; font-size: 11px; color: #0F172A; font-weight: 600; margin-left: 2px;`,
    footnoteBox: `margin-top: 36px; padding-top: 16px; border-top: 1px solid #0F172A;`,
    footnoteTitle: `margin: 0 0 10px 0; font-family: ${FONT_SANS}; font-size: 12px; font-weight: 700; color: #0F172A; letter-spacing: 0.1em;`,
    footnoteItem: `margin: 4px 0; font-family: ${FONT_SANS}; font-size: 12px; line-height: 1.65; color: #64748B; word-break: break-all;`,
  },
};

export interface RenderedPlatformOutput {
  html: string;
  footnotes: FootnoteItem[];
}

export function renderPlatformHtml(
  markdown: string,
  meta: ArticleMetadata,
  themeId: PlatformThemeId,
  options: { convertFootnotes: boolean; includeHeaderMeta?: boolean } = {
    convertFootnotes: true,
    includeHeaderMeta: true,
  },
): RenderedPlatformOutput {
  const styles = THEME_STYLES[themeId];
  const { processedMarkdown, footnotes } = options.convertFootnotes
    ? extractFootnotes(markdown)
    : { processedMarkdown: markdown, footnotes: [] };

  let headingSeq = 0;
  const renderer = new Renderer();

  renderer.heading = function (this: Renderer, { tokens, depth }: Tokens.Heading): string {
    const inner = this.parser.parseInline(tokens);
    headingSeq += 1;
    const idAttr = depth <= 4 ? ` id="sec-${headingSeq}"` : '';
    const style =
      depth === 1
        ? styles.h1
        : depth === 2
          ? styles.h2
          : depth === 3
            ? styles.h3
            : styles.h4;
    return `<h${depth}${idAttr} style="${style}">${inner}</h${depth}>\n`;
  };

  renderer.paragraph = function (this: Renderer, { tokens }: Tokens.Paragraph): string {
    const inner = this.parser.parseInline(tokens);
    return `<p style="${styles.p}">${inner}</p>\n`;
  };

  renderer.blockquote = function (this: Renderer, { tokens }: Tokens.Blockquote): string {
    const inner = this.parser.parse(tokens);
    return `<blockquote style="${styles.blockquote}">${inner}</blockquote>\n`;
  };

  renderer.code = function ({ text }: Tokens.Code): string {
    const escaped = escapeHtml(text);
    return `<pre style="${styles.pre}"><code style="${styles.preCode}">${escaped}</code></pre>\n`;
  };

  renderer.codespan = function ({ text }: Tokens.Codespan): string {
    return `<code style="${styles.codeInline}">${escapeHtml(text)}</code>`;
  };

  renderer.list = function (this: Renderer, { items, ordered }: Tokens.List): string {
    const tag = ordered ? 'ol' : 'ul';
    const style = ordered ? styles.ol : styles.ul;
    const body = items.map((item) => this.listitem(item)).join('');
    return `<${tag} style="${style}">${body}</${tag}>\n`;
  };

  renderer.listitem = function (this: Renderer, item: Tokens.ListItem): string {
    const content = this.parser.parse(item.tokens);
    const compact = content.replace(/^<p style="[^"]*">([\s\S]*?)<\/p>\n?$/, '$1');
    return `<li style="${styles.li}">${compact}</li>\n`;
  };

  renderer.hr = function (): string {
    return `<hr style="${styles.hr}" />\n`;
  };

  renderer.link = function (this: Renderer, { href, tokens }: Tokens.Link): string {
    const text = this.parser.parseInline(tokens);
    const safeHref = escapeHtml(sanitizeUrl(href));
    return `<a href="${safeHref}" style="${styles.a}" target="_blank" rel="noopener noreferrer">${text}</a>`;
  };

  renderer.strong = function (this: Renderer, { tokens }: Tokens.Strong): string {
    const text = this.parser.parseInline(tokens);
    return `<strong style="${styles.strong}">${text}</strong>`;
  };

  renderer.em = function (this: Renderer, { tokens }: Tokens.Em): string {
    const text = this.parser.parseInline(tokens);
    return `<em style="${styles.em}">${text}</em>`;
  };

  renderer.image = function ({ href, text }: Tokens.Image): string {
    const safeSrc = escapeHtml(sanitizeUrl(href));
    const safeAlt = escapeHtml(text || '');
    return `<img src="${safeSrc}" alt="${safeAlt}" style="${styles.img}" />`;
  };

  renderer.table = function (this: Renderer, token: Tokens.Table): string {
    const headerCells = token.header
      .map((cell) => `<th style="${styles.th}">${this.parser.parseInline(cell.tokens)}</th>`)
      .join('');
    const rows = token.rows
      .map((row) => {
        const cols = row
          .map((cell) => `<td style="${styles.td}">${this.parser.parseInline(cell.tokens)}</td>`)
          .join('');
        return `<tr>${cols}</tr>`;
      })
      .join('');
    return `<table style="${styles.table}"><thead><tr>${headerCells}</tr></thead><tbody>${rows}</tbody></table>\n`;
  };

  const bodyHtml = marked.parse(processedMarkdown, {
    renderer,
    gfm: true,
    breaks: false,
    async: false,
  }) as string;

  // Apply inline style to <sup> tags produced by footnotes
  const styledBodyHtml = bodyHtml.replace(
    /<sup>(\[\d+\])<\/sup>/g,
    `<sup style="${styles.sup}">$1</sup>`,
  );

  let headerBlock = '';
  if (options.includeHeaderMeta !== false && meta.title.trim()) {
    const metaParts: string[] = [];
    if (meta.author.trim()) metaParts.push(`作者：${escapeHtml(meta.author.trim())}`);
    if (meta.date.trim()) metaParts.push(escapeHtml(meta.date.trim()));
    if (meta.tags.trim()) metaParts.push(`标签：${escapeHtml(meta.tags.trim())}`);
    headerBlock = `
      <header style="${styles.metaCard}">
        <div style="${styles.metaTitle}">${escapeHtml(meta.title.trim())}</div>
        ${metaParts.length > 0 ? `<div style="${styles.metaSub}">${metaParts.join(' · ')}</div>` : ''}
        ${meta.summary.trim() ? `<p style="${styles.metaSub}; margin-top: 8px;">${escapeHtml(meta.summary.trim())}</p>` : ''}
      </header>
    `;
  }

  let footnoteBlock = '';
  if (options.convertFootnotes && footnotes.length > 0) {
    const itemsHtml = footnotes
      .map(
        (fn) =>
          `<p style="${styles.footnoteItem}">[${fn.index}] ${escapeHtml(fn.label)}：${escapeHtml(fn.url)}</p>`,
      )
      .join('');
    footnoteBlock = `
      <section style="${styles.footnoteBox}">
        <div style="${styles.footnoteTitle}">参考链接</div>
        ${itemsHtml}
      </section>
    `;
  }

  const rawWrapped = `<section style="${styles.container}">${headerBlock}${styledBodyHtml}${footnoteBlock}</section>`;

  const sanitized = DOMPurify.sanitize(rawWrapped, {
    ALLOWED_TAGS: [
      'section',
      'header',
      'h1',
      'h2',
      'h3',
      'h4',
      'h5',
      'h6',
      'p',
      'div',
      'span',
      'blockquote',
      'pre',
      'code',
      'ul',
      'ol',
      'li',
      'hr',
      'a',
      'strong',
      'em',
      'del',
      'table',
      'thead',
      'tbody',
      'tr',
      'th',
      'td',
      'img',
      'sup',
      'br',
    ],
    ALLOWED_ATTR: ['style', 'id', 'href', 'src', 'alt', 'target', 'rel'],
    FORBID_TAGS: ['script', 'iframe', 'object', 'embed', 'style', 'form'],
  });

  return {
    html: sanitized,
    footnotes,
  };
}

export function buildStandaloneHtmlDocument(innerHtml: string, title: string): string {
  const safeTitle = escapeHtml(title || 'SuperAI 写作发布台导出文章');
  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeTitle}</title>
</head>
<body style="margin:0; padding:32px 16px; background-color:#F9FAFB;">
  <main style="max-width:740px; margin:0 auto; background-color:#FFFFFF; border:1px solid #E5E7EB; border-radius:12px; padding:32px 36px;">
    ${innerHtml}
  </main>
</body>
</html>
`;
}
