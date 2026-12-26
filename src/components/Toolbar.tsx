import React from 'react';
import {
  Heading1,
  Heading2,
  Heading3,
  Bold,
  Italic,
  Strikethrough,
  Code,
  FileCode2,
  Quote,
  List,
  ListOrdered,
  Link2,
  Image as ImageIcon,
  Minus,
  Table2,
  Sparkles,
  Columns2,
  Maximize2,
  Eye,
} from 'lucide-react';
import { ViewMode } from '../types/article';

export type FormatAction =
  | 'h1'
  | 'h2'
  | 'h3'
  | 'bold'
  | 'italic'
  | 'strike'
  | 'inlineCode'
  | 'codeBlock'
  | 'quote'
  | 'ul'
  | 'ol'
  | 'link'
  | 'image'
  | 'hr'
  | 'table';

interface ToolbarProps {
  viewMode: ViewMode;
  onViewModeChange: (mode: ViewMode) => void;
  onFormat: (action: FormatAction) => void;
  onOptimizeSpacing: () => void;
}

const FORMAT_BUTTONS: { action: FormatAction; label: string; icon: React.ReactNode }[] = [
  { action: 'h1', label: '一级标题', icon: <Heading1 className="h-3.5 w-3.5" /> },
  { action: 'h2', label: '二级标题', icon: <Heading2 className="h-3.5 w-3.5" /> },
  { action: 'h3', label: '三级标题', icon: <Heading3 className="h-3.5 w-3.5" /> },
  { action: 'bold', label: '加粗', icon: <Bold className="h-3.5 w-3.5" /> },
  { action: 'italic', label: '斜体', icon: <Italic className="h-3.5 w-3.5" /> },
  { action: 'strike', label: '删除线', icon: <Strikethrough className="h-3.5 w-3.5" /> },
  { action: 'quote', label: '引用', icon: <Quote className="h-3.5 w-3.5" /> },
  { action: 'inlineCode', label: '行内代码', icon: <Code className="h-3.5 w-3.5" /> },
  { action: 'codeBlock', label: '代码块', icon: <FileCode2 className="h-3.5 w-3.5" /> },
  { action: 'ul', label: '无序列表', icon: <List className="h-3.5 w-3.5" /> },
  { action: 'ol', label: '有序列表', icon: <ListOrdered className="h-3.5 w-3.5" /> },
  { action: 'link', label: '插入链接', icon: <Link2 className="h-3.5 w-3.5" /> },
  { action: 'image', label: '插入图片', icon: <ImageIcon className="h-3.5 w-3.5" /> },
  { action: 'table', label: '插入表格', icon: <Table2 className="h-3.5 w-3.5" /> },
  { action: 'hr', label: '分割线', icon: <Minus className="h-3.5 w-3.5" /> },
];

export const Toolbar: React.FC<ToolbarProps> = ({
  viewMode,
  onViewModeChange,
  onFormat,
  onOptimizeSpacing,
}) => {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E7EB] bg-white px-4 py-2">
      <div className="flex flex-wrap items-center gap-0.5">
        {FORMAT_BUTTONS.map((btn) => (
          <button
            key={btn.action}
            type="button"
            title={btn.label}
            aria-label={btn.label}
            onClick={() => onFormat(btn.action)}
            className="rounded-md p-1.5 text-[#475569] transition hover:bg-[#F9FAFB] hover:text-[#0F172A]"
          >
            {btn.icon}
          </button>
        ))}

        <div className="mx-1.5 h-4 w-px bg-[#E5E7EB]" />

        <button
          type="button"
          onClick={onOptimizeSpacing}
          className="inline-flex items-center gap-1.5 rounded-md border border-[#E5E7EB] bg-[#F9FAFB] px-2.5 py-1 text-xs font-medium text-[#0F172A] transition hover:border-[#0F172A]"
          title="自动在汉字与英文、数字之间补充排版空格"
        >
          <Sparkles className="h-3.5 w-3.5 text-[#16A34A]" />
          智能中英排版
        </button>
      </div>

      {/* View Mode Switch */}
      <div className="flex items-center rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] p-0.5">
        <button
          type="button"
          onClick={() => onViewModeChange('split')}
          className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition ${
            viewMode === 'split'
              ? 'bg-[#0F172A] text-white'
              : 'text-[#475569] hover:text-[#0F172A]'
          }`}
        >
          <Columns2 className="h-3.5 w-3.5" />
          分屏
        </button>
        <button
          type="button"
          onClick={() => onViewModeChange('focus')}
          className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition ${
            viewMode === 'focus'
              ? 'bg-[#0F172A] text-white'
              : 'text-[#475569] hover:text-[#0F172A]'
          }`}
        >
          <Maximize2 className="h-3.5 w-3.5" />
          专注
        </button>
        <button
          type="button"
          onClick={() => onViewModeChange('preview')}
          className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition ${
            viewMode === 'preview'
              ? 'bg-[#0F172A] text-white'
              : 'text-[#475569] hover:text-[#0F172A]'
          }`}
        >
          <Eye className="h-3.5 w-3.5" />
          预览
        </button>
      </div>
    </div>
  );
};
