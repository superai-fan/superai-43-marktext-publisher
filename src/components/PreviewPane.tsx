import React from 'react';
import {
  Monitor,
  Smartphone,
  Copy,
  Check,
  Download,
  FileCode,
  Link2,
  ClipboardCheck,
} from 'lucide-react';
import {
  ArticleStats,
  PLATFORM_THEMES,
  PlatformThemeId,
  PreviewDevice,
} from '../types/article';

interface PreviewPaneProps {
  themeId: PlatformThemeId;
  device: PreviewDevice;
  convertFootnotes: boolean;
  renderedHtml: string;
  footnoteCount: number;
  stats: ArticleStats;
  copied: boolean;
  previewRef: React.RefObject<HTMLDivElement>;
  onThemeChange: (id: PlatformThemeId) => void;
  onDeviceChange: (device: PreviewDevice) => void;
  onToggleFootnotes: () => void;
  onCopyRichHtml: () => void;
  onExportMarkdown: () => void;
  onExportHtml: () => void;
}

export const PreviewPane: React.FC<PreviewPaneProps> = ({
  themeId,
  device,
  convertFootnotes,
  renderedHtml,
  footnoteCount,
  stats,
  copied,
  previewRef,
  onThemeChange,
  onDeviceChange,
  onToggleFootnotes,
  onCopyRichHtml,
  onExportMarkdown,
  onExportHtml,
}) => {
  const currentTheme =
    PLATFORM_THEMES.find((t) => t.id === themeId) ?? PLATFORM_THEMES[0];

  return (
    <section className="flex h-full min-w-0 flex-1 flex-col bg-[#F9FAFB]">
      {/* Platform Theme & Actions Header */}
      <div className="border-b border-[#E5E7EB] bg-white px-4 py-2.5 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          {/* 4 Platform Themes */}
          <div className="flex flex-wrap items-center gap-1" role="tablist" aria-label="发布平台主题">
            {PLATFORM_THEMES.map((theme) => {
              const active = theme.id === themeId;
              return (
                <button
                  key={theme.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => onThemeChange(theme.id)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${
                    active
                      ? 'bg-[#0F172A] text-white'
                      : 'border border-[#E5E7EB] bg-white text-[#475569] hover:border-[#0F172A] hover:text-[#0F172A]'
                  }`}
                >
                  {theme.name}
                </button>
              );
            })}
          </div>

          {/* Device Width Toggle */}
          <div className="flex items-center rounded-md border border-[#E5E7EB] bg-[#F9FAFB] p-0.5">
            <button
              type="button"
              onClick={() => onDeviceChange('desktop')}
              title="桌面宽度预览"
              aria-label="桌面宽度预览"
              className={`inline-flex items-center gap-1 rounded px-2 py-1 text-xs transition ${
                device === 'desktop'
                  ? 'bg-[#0F172A] text-white'
                  : 'text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              <Monitor className="h-3.5 w-3.5" />
              桌面
            </button>
            <button
              type="button"
              onClick={() => onDeviceChange('mobile')}
              title="手机宽度预览"
              aria-label="手机宽度预览"
              className={`inline-flex items-center gap-1 rounded px-2 py-1 text-xs transition ${
                device === 'mobile'
                  ? 'bg-[#0F172A] text-white'
                  : 'text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              <Smartphone className="h-3.5 w-3.5" />
              手机
            </button>
          </div>
        </div>

        {/* Action Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-[#475569] select-none">
            <input
              type="checkbox"
              checked={convertFootnotes}
              onChange={onToggleFootnotes}
              className="h-3.5 w-3.5 rounded border-[#E5E7EB] accent-[#0F172A]"
            />
            <Link2 className="h-3.5 w-3.5 text-[#94A3B8]" />
            <span>外链转文末脚注</span>
            {convertFootnotes && footnoteCount > 0 && (
              <span className="rounded-full bg-[#F1F5F9] px-1.5 py-0.5 text-[11px] font-medium text-[#16A34A]">
                已转换 {footnoteCount} 处
              </span>
            )}
          </label>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={onCopyRichHtml}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium text-white transition ${
                copied
                  ? 'bg-[#16A34A]'
                  : 'bg-[#0F172A] hover:bg-[#1E293B]'
              }`}
            >
              {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? '已复制，可直接粘贴到公众号' : '复制公众号富文本'}
            </button>

            <button
              type="button"
              onClick={onExportMarkdown}
              className="inline-flex items-center gap-1 rounded-md border border-[#E5E7EB] bg-white px-2.5 py-1.5 text-xs font-medium text-[#0F172A] transition hover:border-[#0F172A]"
              title="导出含文章信息的 .md 文件"
            >
              <Download className="h-3.5 w-3.5 text-[#475569]" />
              导出 .md
            </button>

            <button
              type="button"
              onClick={onExportHtml}
              className="inline-flex items-center gap-1 rounded-md border border-[#E5E7EB] bg-white px-2.5 py-1.5 text-xs font-medium text-[#0F172A] transition hover:border-[#0F172A]"
              title="导出完整内联样式 .html 成品文件"
            >
              <FileCode className="h-3.5 w-3.5 text-[#475569]" />
              导出 .html
            </button>
          </div>
        </div>
      </div>

      {/* Subtle Publishing Health Bar */}
      <div className="flex items-center justify-between gap-3 border-b border-[#E5E7EB] bg-[#F9FAFB] px-4 py-1.5 text-[11px] text-[#475569]">
        <div className="flex items-center gap-1.5 truncate">
          <ClipboardCheck className="h-3.5 w-3.5 shrink-0 text-[#16A34A]" />
          <span className="truncate">{stats.suggestions[0]}</span>
        </div>
        <span className="shrink-0 text-[#94A3B8]">{currentTheme.shortName}版式</span>
      </div>

      {/* Live Preview Canvas */}
      <div ref={previewRef} className="flex-1 overflow-y-auto px-4 py-6 sm:px-6">
        <div
          className={`mx-auto bg-white transition-all duration-200 ${
            device === 'mobile'
              ? 'w-[390px] max-w-full rounded-[24px] border border-[#E5E7EB] px-5 py-6 shadow-sm'
              : 'w-full max-w-[740px] rounded-xl border border-[#E5E7EB] px-8 py-8'
          }`}
        >
          {device === 'mobile' && (
            <div className="mb-4 flex items-center justify-between border-b border-[#F1F5F9] pb-2 text-[11px] text-[#94A3B8]">
              <span>手机阅读预览 · 390px</span>
              <span>{currentTheme.name}</span>
            </div>
          )}

          {/* Sanitized via DOMPurify inside renderPlatformHtml */}
          <div
            data-testid="live-preview-content"
            dangerouslySetInnerHTML={{ __html: renderedHtml }}
          />
        </div>
      </div>
    </section>
  );
};
