import React from 'react';
import { FilePlus2, Upload, BookOpen, Sparkles, CheckCircle2 } from 'lucide-react';

interface EmptyStateProps {
  onCreateArticle: () => void;
  onImportClick: () => void;
  onLoadSample: () => void;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  onCreateArticle,
  onImportClick,
  onLoadSample,
}) => {
  return (
    <div className="flex-1 flex items-center justify-center bg-white px-6 py-12">
      <div className="w-full max-w-xl text-center">
        <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-2xl border border-[#E5E7EB] bg-[#F9FAFB]">
          <img
            src="./superai-icon.svg"
            alt="SuperAI 写作发布台"
            className="h-9 w-9 rounded-lg"
          />
        </div>

        <h1 className="text-2xl font-semibold tracking-tight text-[#0F172A]">
          开始你的下一篇好文章
        </h1>
        <p className="mt-2.5 text-sm leading-relaxed text-[#475569]">
          专注于文字本身，实时预览微信公众号、知乎专栏、掘金与极简杂志排版，一键生成高兼容富文本与成品文件。
        </p>

        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={onCreateArticle}
            className="inline-flex items-center gap-2 rounded-lg bg-[#0F172A] px-5 py-2.5 text-sm font-medium text-white transition hover:bg-[#1E293B]"
          >
            <FilePlus2 className="h-4 w-4" />
            新建文章
          </button>

          <button
            type="button"
            onClick={onImportClick}
            className="inline-flex items-center gap-2 rounded-lg border border-[#E5E7EB] bg-white px-5 py-2.5 text-sm font-medium text-[#0F172A] transition hover:bg-[#F9FAFB]"
          >
            <Upload className="h-4 w-4 text-[#475569]" />
            导入本地 Markdown
          </button>

          <button
            type="button"
            onClick={onLoadSample}
            className="inline-flex items-center gap-2 rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] px-5 py-2.5 text-sm font-medium text-[#0F172A] transition hover:border-[#0F172A]"
          >
            <BookOpen className="h-4 w-4 text-[#475569]" />
            载入示例长文
          </button>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-3 text-left sm:grid-cols-3">
          <div className="rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-4">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[#0F172A]">
              <Sparkles className="h-3.5 w-3.5 text-[#16A34A]" />
              中英文自动空格
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-[#475569]">
              一键规整汉字与字母数字间距，自动避开代码块与链接。
            </p>
          </div>
          <div className="rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-4">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[#0F172A]">
              <CheckCircle2 className="h-3.5 w-3.5 text-[#16A34A]" />
              公众号全内联样式
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-[#475569]">
              外链自动转为文末脚注，复制后可直接粘贴进公众号编辑器。
            </p>
          </div>
          <div className="rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-4">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[#0F172A]">
              <BookOpen className="h-3.5 w-3.5 text-[#16A34A]" />
              大纲与多端预览
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-[#475569]">
              自动提取文章目录快速跳转，自由切换手机与桌面阅读宽度。
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
