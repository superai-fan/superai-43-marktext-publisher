import React, { useMemo, useState } from 'react';
import {
  FilePlus2,
  Upload,
  BookOpen,
  FileText,
  Trash2,
  ListTree,
  Search,
  Settings,
} from 'lucide-react';
import { ArticleDocument, TocItem } from '../types/article';
import { computeArticleStats } from '../utils/markdownEngine';

interface SidebarProps {
  articles: ArticleDocument[];
  activeId: string | null;
  toc: TocItem[];
  onSelectArticle: (id: string) => void;
  onCreateArticle: () => void;
  onImportClick: () => void;
  onLoadSample: () => void;
  onDeleteArticle: (id: string) => void;
  onJumpToHeading: (item: TocItem) => void;
  onOpenSettings: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  articles,
  activeId,
  toc,
  onSelectArticle,
  onCreateArticle,
  onImportClick,
  onLoadSample,
  onDeleteArticle,
  onJumpToHeading,
  onOpenSettings,
}) => {
  const [query, setQuery] = useState('');

  const filteredArticles = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return articles;
    return articles.filter(
      (doc) =>
        doc.metadata.title.toLowerCase().includes(q) ||
        doc.metadata.tags.toLowerCase().includes(q) ||
        doc.body.toLowerCase().includes(q),
    );
  }, [articles, query]);

  return (
    <aside className="flex h-full w-64 shrink-0 flex-col border-r border-[#E5E7EB] bg-[#F9FAFB]">
      {/* Brand Area */}
      <div className="flex items-center justify-between border-b border-[#E5E7EB] px-4 py-3.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <img
            src="./superai-icon.svg"
            alt="SuperAI 写作发布台"
            className="h-7 w-7 shrink-0 rounded-md"
          />
          <div className="min-w-0">
            <div className="truncate text-sm font-semibold text-[#0F172A]">
              SuperAI 写作发布台
            </div>
            <div className="truncate text-[11px] text-[#94A3B8]">
              极简创作与多端排版
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={onOpenSettings}
          title="偏好与发布设置"
          aria-label="打开设置"
          className="rounded-md p-1.5 text-[#475569] transition hover:bg-white hover:text-[#0F172A]"
        >
          <Settings className="h-4 w-4" />
        </button>
      </div>

      {/* Quick Actions */}
      <div className="border-b border-[#E5E7EB] p-3 space-y-2">
        <button
          type="button"
          onClick={onCreateArticle}
          className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#0F172A] px-3 py-2 text-xs font-medium text-white transition hover:bg-[#1E293B]"
        >
          <FilePlus2 className="h-3.5 w-3.5" />
          新建文章
        </button>
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={onImportClick}
            className="flex items-center justify-center gap-1 rounded-md border border-[#E5E7EB] bg-white px-2 py-1.5 text-xs text-[#475569] transition hover:border-[#0F172A] hover:text-[#0F172A]"
          >
            <Upload className="h-3.5 w-3.5" />
            导入文稿
          </button>
          <button
            type="button"
            onClick={onLoadSample}
            className="flex items-center justify-center gap-1 rounded-md border border-[#E5E7EB] bg-white px-2 py-1.5 text-xs text-[#475569] transition hover:border-[#0F172A] hover:text-[#0F172A]"
          >
            <BookOpen className="h-3.5 w-3.5" />
            示例长文
          </button>
        </div>
      </div>

      {/* Document Library */}
      <div className="flex min-h-0 flex-1 flex-col">
        <div className="flex items-center justify-between px-3 pt-3 pb-2">
          <span className="text-[11px] font-semibold tracking-wider text-[#94A3B8]">
            文章库（{articles.length}）
          </span>
        </div>

        {articles.length > 0 && (
          <div className="px-3 pb-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#94A3B8]" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="筛选标题或标签..."
                className="w-full rounded-md border border-[#E5E7EB] bg-white py-1.5 pl-8 pr-2.5 text-xs text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#0F172A] focus:outline-none"
              />
            </div>
          </div>
        )}

        <div className="flex-1 overflow-y-auto px-2 pb-2 space-y-1">
          {filteredArticles.length === 0 ? (
            <div className="px-2 py-6 text-center text-xs text-[#94A3B8]">
              {articles.length === 0 ? '暂无文章，点击上方按钮开始创作' : '未找到匹配的文章'}
            </div>
          ) : (
            filteredArticles.map((doc) => {
              const isSelected = doc.id === activeId;
              const stats = computeArticleStats(doc.body);
              return (
                <div
                  key={doc.id}
                  className={`group flex items-start justify-between gap-2 rounded-lg px-2.5 py-2 transition cursor-pointer ${
                    isSelected
                      ? 'bg-[#0F172A] text-white'
                      : 'text-[#0F172A] hover:bg-white hover:shadow-[inset_0_0_0_1px_#E5E7EB]'
                  }`}
                  onClick={() => onSelectArticle(doc.id)}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <FileText
                        className={`h-3.5 w-3.5 shrink-0 ${
                          isSelected ? 'text-white/80' : 'text-[#94A3B8]'
                        }`}
                      />
                      <span className="truncate text-xs font-medium">
                        {doc.metadata.title || '未命名文章'}
                      </span>
                    </div>
                    <div
                      className={`mt-1 flex items-center gap-2 pl-5 text-[11px] ${
                        isSelected ? 'text-white/70' : 'text-[#94A3B8]'
                      }`}
                    >
                      <span>{stats.totalWords} 字</span>
                      <span>·</span>
                      <span>{doc.updatedAt}</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    aria-label={`删除文章 ${doc.metadata.title}`}
                    title="删除文章"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteArticle(doc.id);
                    }}
                    className={`rounded p-1 opacity-0 transition group-hover:opacity-100 ${
                      isSelected
                        ? 'text-white/70 hover:bg-white/10 hover:text-white'
                        : 'text-[#94A3B8] hover:bg-[#F1F5F9] hover:text-[#0F172A]'
                    }`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              );
            })
          )}
        </div>

        {/* TOC Outline Section */}
        <div className="flex max-h-[38%] flex-col border-t border-[#E5E7EB] bg-[#F9FAFB]">
          <div className="flex items-center gap-1.5 px-3 py-2.5 text-[11px] font-semibold tracking-wider text-[#94A3B8]">
            <ListTree className="h-3.5 w-3.5" />
            文章大纲（{toc.length}）
          </div>
          <div className="flex-1 overflow-y-auto px-2 pb-3 space-y-0.5">
            {toc.length === 0 ? (
              <div className="px-2 py-2 text-xs text-[#94A3B8]">
                使用 # / ## 标题自动生成目录
              </div>
            ) : (
              toc.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onJumpToHeading(item)}
                  style={{ paddingLeft: `${(item.level - 1) * 10 + 8}px` }}
                  className="block w-full truncate rounded-md py-1.5 pr-2 text-left text-xs text-[#475569] transition hover:bg-white hover:text-[#0F172A]"
                  title={item.text}
                >
                  {item.text}
                </button>
              ))
            )}
          </div>
        </div>
      </div>
    </aside>
  );
};
