import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, Settings } from 'lucide-react';
import {
  AppSettings,
  ArticleDocument,
  ArticleMetadata,
  DEFAULT_SETTINGS,
  PlatformThemeId,
  PreviewDevice,
  TocItem,
  ViewMode,
} from './types/article';
import {
  buildStandaloneHtmlDocument,
  computeArticleStats,
  extractToc,
  optimizeCjkSpacing,
  parseFrontmatter,
  renderPlatformHtml,
  serializeFrontmatter,
} from './utils/markdownEngine';
import { SAMPLE_ARTICLE_BODY, SAMPLE_ARTICLE_META } from './utils/sampleArticle';
import { Sidebar } from './components/Sidebar';
import { EmptyState } from './components/EmptyState';
import { MetadataPanel } from './components/MetadataPanel';
import { FormatAction, Toolbar } from './components/Toolbar';
import { PreviewPane } from './components/PreviewPane';
import { SettingsModal } from './components/SettingsModal';

const STORAGE_ARTICLES_KEY = 'superai_markpub_articles_v1';
const STORAGE_SETTINGS_KEY = 'superai_markpub_settings_v1';

function formatNowShort(): string {
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

function createId(): string {
  return `doc-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function loadStoredArticles(): ArticleDocument[] {
  try {
    const raw = localStorage.getItem(STORAGE_ARTICLES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function loadStoredSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(STORAGE_SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw);
    return {
      localServiceUrl: typeof parsed.localServiceUrl === 'string' ? parsed.localServiceUrl : '',
      cloudServiceUrl: typeof parsed.cloudServiceUrl === 'string' ? parsed.cloudServiceUrl : '',
      modelApiKey: typeof parsed.modelApiKey === 'string' ? parsed.modelApiKey : '',
      wechatToken: typeof parsed.wechatToken === 'string' ? parsed.wechatToken : '',
      zhihuToken: typeof parsed.zhihuToken === 'string' ? parsed.zhihuToken : '',
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

function triggerDownload(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function App() {
  const [articles, setArticles] = useState<ArticleDocument[]>(() => loadStoredArticles());
  const [activeId, setActiveId] = useState<string | null>(() => {
    const initial = loadStoredArticles();
    return initial.length > 0 ? initial[0].id : null;
  });

  const [themeId, setThemeId] = useState<PlatformThemeId>('wechat');
  const [viewMode, setViewMode] = useState<ViewMode>('split');
  const [device, setDevice] = useState<PreviewDevice>('desktop');
  const [convertFootnotes, setConvertFootnotes] = useState<boolean>(true);
  const [metaExpanded, setMetaExpanded] = useState<boolean>(false);

  const [settingsOpen, setSettingsOpen] = useState<boolean>(false);
  const [settings, setSettings] = useState<AppSettings>(() => loadStoredSettings());
  const [savedNotice, setSavedNotice] = useState<boolean>(false);

  const [copied, setCopied] = useState<boolean>(false);
  const [toast, setToast] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const previewRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_ARTICLES_KEY, JSON.stringify(articles));
    } catch {
      // Ignore storage quota errors
    }
  }, [articles]);

  const showToast = (message: string) => {
    setToast(message);
    window.setTimeout(() => {
      setToast((prev) => (prev === message ? null : prev));
    }, 2800);
  };

  const activeArticle = useMemo(
    () => articles.find((doc) => doc.id === activeId) ?? null,
    [articles, activeId],
  );

  const toc = useMemo(
    () => (activeArticle ? extractToc(activeArticle.body) : []),
    [activeArticle],
  );

  const stats = useMemo(
    () =>
      activeArticle
        ? computeArticleStats(activeArticle.body)
        : computeArticleStats(''),
    [activeArticle],
  );

  const rendered = useMemo(() => {
    if (!activeArticle) return { html: '', footnotes: [] };
    return renderPlatformHtml(activeArticle.body, activeArticle.metadata, themeId, {
      convertFootnotes,
      includeHeaderMeta: true,
    });
  }, [activeArticle, themeId, convertFootnotes]);

  const handleCreateArticle = () => {
    const newDoc: ArticleDocument = {
      id: createId(),
      metadata: {
        title: '未命名文章',
        author: '',
        summary: '',
        tags: '',
        date: new Date().toISOString().slice(0, 10),
      },
      body: '',
      updatedAt: formatNowShort(),
    };
    setArticles((prev) => [newDoc, ...prev]);
    setActiveId(newDoc.id);
    setViewMode('split');
    showToast('已新建空白文章');
  };

  const handleLoadSample = () => {
    const sampleDoc: ArticleDocument = {
      id: createId(),
      metadata: { ...SAMPLE_ARTICLE_META },
      body: SAMPLE_ARTICLE_BODY,
      updatedAt: formatNowShort(),
    };
    setArticles((prev) => [sampleDoc, ...prev]);
    setActiveId(sampleDoc.id);
    setViewMode('split');
    showToast('已载入示例长文，可体验多平台排版与外链脚注');
  };

  const handleImportClick = () => {
    fileInputRef.current?.click();
  };

  const handleFileImport = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const content = await file.text();
      const parsed = parseFrontmatter(content);
      const fallbackTitle = file.name.replace(/\.(md|markdown|txt)$/i, '');
      const importedDoc: ArticleDocument = {
        id: createId(),
        metadata: {
          ...parsed.metadata,
          title:
            parsed.metadata.title === '未命名文章' && fallbackTitle
              ? fallbackTitle
              : parsed.metadata.title,
        },
        body: parsed.body,
        updatedAt: formatNowShort(),
      };
      setArticles((prev) => [importedDoc, ...prev]);
      setActiveId(importedDoc.id);
      setViewMode('split');
      showToast(`已导入《${importedDoc.metadata.title}》`);
    } catch {
      showToast('读取文件失败，请确认文件为常见文本或 Markdown 格式');
    } finally {
      event.target.value = '';
    }
  };

  const handleDeleteArticle = (id: string) => {
    setArticles((prev) => {
      const next = prev.filter((item) => item.id !== id);
      if (activeId === id) {
        setActiveId(next.length > 0 ? next[0].id : null);
      }
      return next;
    });
    showToast('已删除文章');
  };

  const updateActiveArticle = (
    updater: (doc: ArticleDocument) => ArticleDocument,
  ) => {
    if (!activeId) return;
    setArticles((prev) =>
      prev.map((doc) =>
        doc.id === activeId
          ? { ...updater(doc), updatedAt: formatNowShort() }
          : doc,
      ),
    );
  };

  const handleMetadataChange = (patch: Partial<ArticleMetadata>) => {
    updateActiveArticle((doc) => ({
      ...doc,
      metadata: { ...doc.metadata, ...patch },
    }));
  };

  const handleBodyChange = (nextBody: string) => {
    updateActiveArticle((doc) => ({
      ...doc,
      body: nextBody,
    }));
  };

  const handleFormatAction = (action: FormatAction) => {
    if (!activeArticle) return;
    const textarea = textareaRef.current;
    const current = activeArticle.body;
    const start = textarea ? textarea.selectionStart : current.length;
    const end = textarea ? textarea.selectionEnd : current.length;
    const selected = current.slice(start, end);

    let replacement = '';
    let cursorOffset = 0;

    switch (action) {
      case 'h1':
        replacement = `\n# ${selected || '一级标题'}\n`;
        cursorOffset = replacement.length;
        break;
      case 'h2':
        replacement = `\n## ${selected || '二级标题'}\n`;
        cursorOffset = replacement.length;
        break;
      case 'h3':
        replacement = `\n### ${selected || '三级标题'}\n`;
        cursorOffset = replacement.length;
        break;
      case 'bold':
        replacement = `**${selected || '重点内容'}**`;
        cursorOffset = replacement.length;
        break;
      case 'italic':
        replacement = `*${selected || '斜体强调'}*`;
        cursorOffset = replacement.length;
        break;
      case 'strike':
        replacement = `~~${selected || '删除内容'}~~`;
        cursorOffset = replacement.length;
        break;
      case 'inlineCode':
        replacement = `\`${selected || '关键词'}\``;
        cursorOffset = replacement.length;
        break;
      case 'codeBlock':
        replacement = `\n\`\`\`ts\n${selected || '// 在此输入代码片段'}\n\`\`\`\n`;
        cursorOffset = replacement.length;
        break;
      case 'quote':
        replacement = `\n> ${selected || '在此输入引用观点'}\n`;
        cursorOffset = replacement.length;
        break;
      case 'ul':
        replacement = `\n- ${selected || '列表要点一'}\n- 列表要点二\n`;
        cursorOffset = replacement.length;
        break;
      case 'ol':
        replacement = `\n1. ${selected || '步骤一'}\n2. 步骤二\n`;
        cursorOffset = replacement.length;
        break;
      case 'link':
        replacement = `[${selected || '参考资料'}](https://example.com)`;
        cursorOffset = replacement.length;
        break;
      case 'image':
        replacement = `![${selected || '配图说明'}](https://example.com/cover.png)`;
        cursorOffset = replacement.length;
        break;
      case 'hr':
        replacement = `\n---\n`;
        cursorOffset = replacement.length;
        break;
      case 'table':
        replacement = `\n| 栏目 | 说明 | 备注 |\n| :--- | :--- | :--- |\n| 要点一 | 内容描述 | 推荐 |\n| 要点二 | 内容描述 | 可选 |\n`;
        cursorOffset = replacement.length;
        break;
    }

    const updated = current.slice(0, start) + replacement + current.slice(end);
    handleBodyChange(updated);

    window.requestAnimationFrame(() => {
      if (textareaRef.current) {
        textareaRef.current.focus();
        const pos = start + cursorOffset;
        textareaRef.current.setSelectionRange(pos, pos);
      }
    });
  };

  const handleOptimizeSpacing = () => {
    if (!activeArticle) return;
    const { text, fixesCount } = optimizeCjkSpacing(activeArticle.body);
    if (fixesCount > 0) {
      handleBodyChange(text);
      showToast(`已完成智能排版，共优化 ${fixesCount} 处中英文及标点间距`);
    } else {
      showToast('当前全文中英文间距已很规范，无需调整');
    }
  };

  const handleJumpToHeading = (item: TocItem) => {
    if (previewRef.current) {
      const target = previewRef.current.querySelector(`#${item.id}`);
      if (target && typeof target.scrollIntoView === 'function') {
        target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }
    if (textareaRef.current && activeArticle) {
      const lines = activeArticle.body.split('\n');
      let offset = 0;
      for (let i = 0; i < item.lineIndex && i < lines.length; i += 1) {
        offset += lines[i].length + 1;
      }
      textareaRef.current.focus();
      textareaRef.current.setSelectionRange(offset, offset);
    }
  };

  const handleCopyRichHtml = async () => {
    if (!activeArticle) return;
    const htmlPayload = rendered.html;
    const plainPayload = activeArticle.body;

    try {
      if (
        typeof navigator !== 'undefined' &&
        navigator.clipboard &&
        typeof ClipboardItem !== 'undefined' &&
        typeof navigator.clipboard.write === 'function'
      ) {
        const item = new ClipboardItem({
          'text/html': new Blob([htmlPayload], { type: 'text/html' }),
          'text/plain': new Blob([plainPayload], { type: 'text/plain' }),
        });
        await navigator.clipboard.write([item]);
      } else if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(htmlPayload);
      }
      setCopied(true);
      showToast('已复制公众号兼容全内联排版，可直接粘贴发布');
      window.setTimeout(() => setCopied(false), 2400);
    } catch {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(htmlPayload);
      }
      setCopied(true);
      showToast('已复制全内联排版内容');
      window.setTimeout(() => setCopied(false), 2400);
    }
  };

  const handleExportMarkdown = () => {
    if (!activeArticle) return;
    const fullMarkdown = serializeFrontmatter(
      activeArticle.metadata,
      activeArticle.body,
    );
    const safeName = (activeArticle.metadata.title || '未命名文章').replace(
      /[\\/:*?"<>|]/g,
      '_',
    );
    triggerDownload(`${safeName}.md`, fullMarkdown, 'text/markdown;charset=utf-8');
    showToast(`已导出 ${safeName}.md`);
  };

  const handleExportHtml = () => {
    if (!activeArticle) return;
    const standalone = buildStandaloneHtmlDocument(
      rendered.html,
      activeArticle.metadata.title,
    );
    const safeName = (activeArticle.metadata.title || '未命名文章').replace(
      /[\\/:*?"<>|]/g,
      '_',
    );
    triggerDownload(`${safeName}.html`, standalone, 'text/html;charset=utf-8');
    showToast(`已导出内联成品 ${safeName}.html`);
  };

  const handleSettingsChange = (patch: Partial<AppSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
    setSavedNotice(false);
  };

  const handleSaveSettings = () => {
    try {
      localStorage.setItem(STORAGE_SETTINGS_KEY, JSON.stringify(settings));
    } catch {
      // Ignore storage error
    }
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 2000);
  };

  const handleResetSettings = () => {
    const empty = { ...DEFAULT_SETTINGS };
    setSettings(empty);
    try {
      localStorage.removeItem(STORAGE_SETTINGS_KEY);
    } catch {
      // Ignore storage error
    }
    setSavedNotice(false);
    showToast('已清空全部凭据设置');
  };

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-white text-[#0F172A]">
      {/* Hidden File Importer */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".md,.markdown,.txt"
        onChange={handleFileImport}
        className="hidden"
        aria-label="导入本地 Markdown 文件"
      />

      {/* Left Sidebar (Hidden in Focus Mode) */}
      {viewMode !== 'focus' && (
        <Sidebar
          articles={articles}
          activeId={activeId}
          toc={toc}
          onSelectArticle={setActiveId}
          onCreateArticle={handleCreateArticle}
          onImportClick={handleImportClick}
          onLoadSample={handleLoadSample}
          onDeleteArticle={handleDeleteArticle}
          onJumpToHeading={handleJumpToHeading}
          onOpenSettings={() => setSettingsOpen(true)}
        />
      )}

      {/* Main Content Stage */}
      <main className="flex min-w-0 flex-1 flex-col bg-white">
        {!activeArticle ? (
          <EmptyState
            onCreateArticle={handleCreateArticle}
            onImportClick={handleImportClick}
            onLoadSample={handleLoadSample}
          />
        ) : (
          <>
            {/* Focus Mode Top Compact Bar */}
            {viewMode === 'focus' && (
              <div className="flex items-center justify-between border-b border-[#E5E7EB] bg-[#F9FAFB] px-5 py-2">
                <div className="flex items-center gap-2">
                  <img
                    src="./superai-icon.svg"
                    alt="SuperAI 写作发布台"
                    className="h-5 w-5 rounded"
                  />
                  <span className="text-xs font-semibold text-[#0F172A]">
                    专注写作模式
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setViewMode('split')}
                    className="rounded-md bg-[#0F172A] px-2.5 py-1 text-xs font-medium text-white"
                  >
                    退出专注
                  </button>
                  <button
                    type="button"
                    onClick={() => setSettingsOpen(true)}
                    aria-label="打开设置"
                    className="rounded-md p-1 text-[#475569] hover:text-[#0F172A]"
                  >
                    <Settings className="h-4 w-4" />
                  </button>
                </div>
              </div>
            )}

            {/* Formatting Toolbar */}
            <Toolbar
              viewMode={viewMode}
              onViewModeChange={setViewMode}
              onFormat={handleFormatAction}
              onOptimizeSpacing={handleOptimizeSpacing}
            />

            {/* Split / Focus / Preview Workspace */}
            <div className="flex min-h-0 flex-1 overflow-hidden">
              {/* Editor Column */}
              {viewMode !== 'preview' && (
                <section
                  className={`flex min-w-0 flex-1 flex-col bg-white ${
                    viewMode === 'split' ? 'border-r border-[#E5E7EB]' : 'mx-auto max-w-3xl w-full'
                  }`}
                >
                  <MetadataPanel
                    metadata={activeArticle.metadata}
                    expanded={metaExpanded}
                    onToggle={() => setMetaExpanded((v) => !v)}
                    onChange={handleMetadataChange}
                  />

                  <textarea
                    ref={textareaRef}
                    value={activeArticle.body}
                    onChange={(e) => handleBodyChange(e.target.value)}
                    placeholder="在此开始撰写正文，支持标题、列表、引用、表格与代码块..."
                    aria-label="文章正文编辑区"
                    spellCheck={false}
                    className="editor-textarea min-h-0 flex-1 resize-none bg-white px-6 py-5 text-[15px] leading-8 text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none"
                  />

                  {/* Live Writing Telemetry Status Bar */}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E5E7EB] bg-[#F9FAFB] px-5 py-2 text-[11px] text-[#475569]">
                    <div className="flex flex-wrap items-center gap-3">
                      <span>总字数 {stats.totalWords}</span>
                      <span>段落 {stats.paragraphCount}</span>
                      <span>章节 {stats.headingCount}</span>
                      <span>外链 {stats.externalLinkCount}</span>
                    </div>
                    <div className="flex items-center gap-2 text-[#94A3B8]">
                      <span>预计阅读 {stats.readingTimeMinutes} 分钟</span>
                      <span>·</span>
                      <span>本地已自动保存</span>
                    </div>
                  </div>
                </section>
              )}

              {/* Live Multi-Platform Preview Column */}
              {viewMode !== 'focus' && (
                <PreviewPane
                  themeId={themeId}
                  device={device}
                  convertFootnotes={convertFootnotes}
                  renderedHtml={rendered.html}
                  footnoteCount={rendered.footnotes.length}
                  stats={stats}
                  copied={copied}
                  previewRef={previewRef}
                  onThemeChange={setThemeId}
                  onDeviceChange={setDevice}
                  onToggleFootnotes={() => setConvertFootnotes((v) => !v)}
                  onCopyRichHtml={handleCopyRichHtml}
                  onExportMarkdown={handleExportMarkdown}
                  onExportHtml={handleExportHtml}
                />
              )}
            </div>
          </>
        )}
      </main>

      {/* Subtle Floating Toast */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-40 flex items-center gap-2 rounded-lg border border-[#E5E7EB] bg-[#0F172A] px-3.5 py-2 text-xs font-medium text-white shadow-lg"
        >
          <CheckCircle2 className="h-3.5 w-3.5 text-[#16A34A]" />
          <span>{toast}</span>
        </div>
      )}

      {/* Settings Modal */}
      <SettingsModal
        open={settingsOpen}
        settings={settings}
        savedNotice={savedNotice}
        onClose={() => setSettingsOpen(false)}
        onChange={handleSettingsChange}
        onSave={handleSaveSettings}
        onReset={handleResetSettings}
      />
    </div>
  );
}

export default App;
