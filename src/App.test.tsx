import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import App from './App';
import {
  optimizeCjkSpacing,
  extractFootnotes,
  extractToc,
  renderPlatformHtml,
  parseFrontmatter,
  serializeFrontmatter,
} from './utils/markdownEngine';

describe('SuperAI 写作发布台核心引擎', () => {
  it('中英文智能排版会补齐空格且不破坏代码块与链接', () => {
    const input = [
      '使用Markdown管理2026年度文档，参考[指南](https://example.com/doc2026)和`code2026中文`。',
      '```ts',
      'const msg = "测试2026不改动";',
      '```',
    ].join('\n');

    const { text, fixesCount } = optimizeCjkSpacing(input);
    expect(fixesCount).toBeGreaterThan(0);
    expect(text).toContain('使用 Markdown 管理 2026 年度文档');
    expect(text).toContain('https://example.com/doc2026');
    expect(text).toContain('`code2026中文`');
    expect(text).toContain('const msg = "测试2026不改动";');
  });

  it('外链自动转文末脚注并生成带内联样式的公众号 HTML（过滤 XSS）', () => {
    const md =
      '# 测试标题\n\n请查看[官方文档](https://example.com/guide)与<script>alert(1)</script>正文。';
    const { footnotes } = extractFootnotes(md);
    expect(footnotes).toHaveLength(1);
    expect(footnotes[0].url).toBe('https://example.com/guide');

    const rendered = renderPlatformHtml(
      md,
      {
        title: '测试文章',
        author: '作者甲',
        summary: '摘要',
        tags: '写作',
        date: '2026-12-26',
      },
      'wechat',
      { convertFootnotes: true, includeHeaderMeta: true },
    );

    expect(rendered.html).toContain('style="');
    expect(rendered.html).toContain('参考链接');
    expect(rendered.html).toContain('https://example.com/guide');
    expect(rendered.html).not.toContain('<script');
  });

  it('准确提取大纲目录并支持元数据解析与序列化', () => {
    const md = '# 第一章\n\n正文\n\n## 第一节\n\n### 小节\n';
    const toc = extractToc(md);
    expect(toc).toHaveLength(3);
    expect(toc[0]).toMatchObject({ id: 'sec-1', level: 1, text: '第一章' });
    expect(toc[1]).toMatchObject({ id: 'sec-2', level: 2, text: '第一节' });

    const serialized = serializeFrontmatter(
      {
        title: '归档测试',
        author: '林知微',
        summary: '测试摘要',
        tags: '排版',
        date: '2026-12-26',
      },
      md,
    );
    const parsed = parseFrontmatter(serialized);
    expect(parsed.metadata.title).toBe('归档测试');
    expect(parsed.metadata.author).toBe('林知微');
    expect(parsed.body).toContain('# 第一章');
  });
});

describe('SuperAI 写作发布台界面交互', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('初始为空态，不预塞假数据，并提供新建、导入与示例长文入口', () => {
    render(<App />);
    expect(screen.getByText('开始你的下一篇好文章')).toBeInTheDocument();
    expect(screen.getAllByText('新建文章').length).toBeGreaterThan(0);
    expect(screen.getByText('导入本地 Markdown')).toBeInTheDocument();
    expect(screen.getByText('载入示例长文')).toBeInTheDocument();
  });

  it('支持一键载入示例长文、切换四套主题、手机预览与智能中英排版', () => {
    render(<App />);
    fireEvent.click(screen.getByText('载入示例长文'));

    // Article editor & preview are now rendered
    const preview = screen.getByTestId('live-preview-content');
    expect(preview.innerHTML).toContain('参考链接');
    expect(preview.innerHTML).toContain('style=');

    // Switch platform themes
    fireEvent.click(screen.getByRole('tab', { name: '知乎专栏' }));
    expect(screen.getByRole('tab', { name: '知乎专栏' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    fireEvent.click(screen.getByRole('tab', { name: '掘金技术文' }));
    fireEvent.click(screen.getByRole('tab', { name: '极简杂志' }));

    // Toggle mobile preview
    fireEvent.click(screen.getByRole('button', { name: '手机宽度预览' }));
    expect(screen.getByText(/手机阅读预览/)).toBeInTheDocument();

    // Optimize CJK spacing
    fireEvent.click(screen.getByText('智能中英排版'));
    const editor = screen.getByLabelText('文章正文编辑区') as HTMLTextAreaElement;
    expect(editor.value).toContain('使用 Markdown 管理 2026 年度知识库');
  });

  it('设置弹窗默认所有凭据为空且为密码框，并支持 Esc 键关闭', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: '打开设置' }));

    expect(screen.getByText('发布与连接设置')).toBeInTheDocument();

    const localInput = screen.getByLabelText('本地写作助手地址') as HTMLInputElement;
    const cloudInput = screen.getByLabelText('远端模型服务地址') as HTMLInputElement;
    const keyInput = screen.getByLabelText('智能润色访问密钥') as HTMLInputElement;

    expect(localInput.value).toBe('');
    expect(cloudInput.value).toBe('');
    expect(keyInput.value).toBe('');
    expect(localInput.type).toBe('password');
    expect(cloudInput.type).toBe('password');
    expect(keyInput.type).toBe('password');
    expect(localInput.placeholder).toBe('http://127.0.0.1:11434/v1');
    expect(cloudInput.placeholder).toBe('https://api.example.com/v1');

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByText('发布与连接设置')).not.toBeInTheDocument();
  });

  it('复制公众号富文本触发剪贴板写入并显示成功提示', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });

    render(<App />);
    fireEvent.click(screen.getByText('载入示例长文'));
    fireEvent.click(screen.getByText('复制公众号富文本'));

    expect(await screen.findByText('已复制，可直接粘贴到公众号')).toBeInTheDocument();
    expect(writeText).toHaveBeenCalled();
  });
});
