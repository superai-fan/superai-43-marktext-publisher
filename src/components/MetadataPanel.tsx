import React from 'react';
import { ChevronDown, ChevronUp, Tag, User, Calendar, AlignLeft } from 'lucide-react';
import { ArticleMetadata } from '../types/article';

interface MetadataPanelProps {
  metadata: ArticleMetadata;
  expanded: boolean;
  onToggle: () => void;
  onChange: (patch: Partial<ArticleMetadata>) => void;
}

export const MetadataPanel: React.FC<MetadataPanelProps> = ({
  metadata,
  expanded,
  onToggle,
  onChange,
}) => {
  return (
    <div className="border-b border-[#E5E7EB] bg-white">
      <div className="flex items-center gap-2 px-5 py-3">
        <input
          type="text"
          value={metadata.title}
          onChange={(e) => onChange({ title: e.target.value })}
          placeholder="请输入文章标题..."
          aria-label="文章标题"
          className="flex-1 bg-transparent text-lg font-semibold text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none"
        />
        <button
          type="button"
          onClick={onToggle}
          className="inline-flex items-center gap-1 rounded-md border border-[#E5E7EB] bg-[#F9FAFB] px-2.5 py-1 text-xs text-[#475569] transition hover:border-[#0F172A] hover:text-[#0F172A]"
        >
          文章信息
          {expanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
        </button>
      </div>

      {expanded && (
        <div className="grid grid-cols-1 gap-2.5 border-t border-[#E5E7EB] bg-[#F9FAFB] px-5 py-3 sm:grid-cols-3">
          <label className="flex items-center gap-2 rounded-md border border-[#E5E7EB] bg-white px-2.5 py-1.5">
            <User className="h-3.5 w-3.5 shrink-0 text-[#94A3B8]" />
            <input
              type="text"
              value={metadata.author}
              onChange={(e) => onChange({ author: e.target.value })}
              placeholder="作者署名"
              aria-label="作者署名"
              className="w-full bg-transparent text-xs text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none"
            />
          </label>

          <label className="flex items-center gap-2 rounded-md border border-[#E5E7EB] bg-white px-2.5 py-1.5">
            <Calendar className="h-3.5 w-3.5 shrink-0 text-[#94A3B8]" />
            <input
              type="text"
              value={metadata.date}
              onChange={(e) => onChange({ date: e.target.value })}
              placeholder="发布日期，如 2026-12-26"
              aria-label="发布日期"
              className="w-full bg-transparent text-xs text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none"
            />
          </label>

          <label className="flex items-center gap-2 rounded-md border border-[#E5E7EB] bg-white px-2.5 py-1.5">
            <Tag className="h-3.5 w-3.5 shrink-0 text-[#94A3B8]" />
            <input
              type="text"
              value={metadata.tags}
              onChange={(e) => onChange({ tags: e.target.value })}
              placeholder="标签，逗号分隔"
              aria-label="文章标签"
              className="w-full bg-transparent text-xs text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none"
            />
          </label>

          <label className="flex items-center gap-2 rounded-md border border-[#E5E7EB] bg-white px-2.5 py-1.5 sm:col-span-3">
            <AlignLeft className="h-3.5 w-3.5 shrink-0 text-[#94A3B8]" />
            <input
              type="text"
              value={metadata.summary}
              onChange={(e) => onChange({ summary: e.target.value })}
              placeholder="一句话摘要（导语或公众号转发卡片说明）"
              aria-label="文章摘要"
              className="w-full bg-transparent text-xs text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none"
            />
          </label>
        </div>
      )}
    </div>
  );
};
