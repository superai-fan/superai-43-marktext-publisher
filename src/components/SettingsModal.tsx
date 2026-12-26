import React, { useEffect } from 'react';
import { X, ShieldCheck, Check } from 'lucide-react';
import { AppSettings } from '../types/article';

interface SettingsModalProps {
  open: boolean;
  settings: AppSettings;
  savedNotice: boolean;
  onClose: () => void;
  onChange: (patch: Partial<AppSettings>) => void;
  onSave: () => void;
  onReset: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  settings,
  savedNotice,
  onClose,
  onChange,
  onSave,
  onReset,
}) => {
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/25 px-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-2xl border border-[#E5E7EB] bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#E5E7EB] px-6 py-4">
          <div>
            <h2
              id="settings-modal-title"
              className="text-base font-semibold text-[#0F172A]"
            >
              发布与连接设置
            </h2>
            <p className="mt-0.5 text-xs text-[#94A3B8]">
              所有凭据仅保存在当前浏览器本地，默认留空不外传
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭设置"
            className="rounded-lg p-1.5 text-[#475569] transition hover:bg-[#F9FAFB] hover:text-[#0F172A]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 px-6 py-5">
          <div>
            <label
              htmlFor="setting-local-url"
              className="block text-xs font-medium text-[#0F172A]"
            >
              本地写作助手地址
            </label>
            <input
              id="setting-local-url"
              type="password"
              autoComplete="off"
              value={settings.localServiceUrl}
              onChange={(e) => onChange({ localServiceUrl: e.target.value })}
              placeholder="http://127.0.0.1:11434/v1"
              className="mt-1.5 w-full rounded-lg border border-[#E5E7EB] bg-white px-3 py-2 text-xs text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#0F172A] focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="setting-cloud-url"
              className="block text-xs font-medium text-[#0F172A]"
            >
              远端模型服务地址
            </label>
            <input
              id="setting-cloud-url"
              type="password"
              autoComplete="off"
              value={settings.cloudServiceUrl}
              onChange={(e) => onChange({ cloudServiceUrl: e.target.value })}
              placeholder="https://api.example.com/v1"
              className="mt-1.5 w-full rounded-lg border border-[#E5E7EB] bg-white px-3 py-2 text-xs text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#0F172A] focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="setting-model-key"
              className="block text-xs font-medium text-[#0F172A]"
            >
              智能润色访问密钥
            </label>
            <input
              id="setting-model-key"
              type="password"
              autoComplete="off"
              value={settings.modelApiKey}
              onChange={(e) => onChange({ modelApiKey: e.target.value })}
              placeholder="请输入访问密钥（选填）"
              className="mt-1.5 w-full rounded-lg border border-[#E5E7EB] bg-white px-3 py-2 text-xs text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#0F172A] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="setting-wechat-token"
                className="block text-xs font-medium text-[#0F172A]"
              >
                公众号发布凭据
              </label>
              <input
                id="setting-wechat-token"
                type="password"
                autoComplete="off"
                value={settings.wechatToken}
                onChange={(e) => onChange({ wechatToken: e.target.value })}
                placeholder="请输入公众号凭据（选填）"
                className="mt-1.5 w-full rounded-lg border border-[#E5E7EB] bg-white px-3 py-2 text-xs text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#0F172A] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="setting-zhihu-token"
                className="block text-xs font-medium text-[#0F172A]"
              >
                知乎发布凭据
              </label>
              <input
                id="setting-zhihu-token"
                type="password"
                autoComplete="off"
                value={settings.zhihuToken}
                onChange={(e) => onChange({ zhihuToken: e.target.value })}
                placeholder="请输入知乎凭据（选填）"
                className="mt-1.5 w-full rounded-lg border border-[#E5E7EB] bg-white px-3 py-2 text-xs text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#0F172A] focus:outline-none"
              />
            </div>
          </div>

          <div className="flex items-start gap-2 rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] p-3 text-[11px] leading-relaxed text-[#475569]">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#16A34A]" />
            <div>
              写作、排版、外链转脚注与文件导出均完全在本地完成，无需填写任何凭据即可直接使用全部核心功能。
              <div className="mt-1 text-[#94A3B8]">
                开源致谢：基于 MarkText（MIT 协议）写作理念构建 · SuperAI 写作发布台
              </div>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-[#E5E7EB] px-6 py-3.5">
          <button
            type="button"
            onClick={onReset}
            className="rounded-lg border border-[#E5E7EB] bg-white px-3 py-1.5 text-xs font-medium text-[#475569] transition hover:border-[#0F172A] hover:text-[#0F172A]"
          >
            清空全部凭据
          </button>

          <div className="flex items-center gap-2">
            {savedNotice && (
              <span className="inline-flex items-center gap-1 text-xs font-medium text-[#16A34A]">
                <Check className="h-3.5 w-3.5" />
                已保存
              </span>
            )}
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-[#E5E7EB] bg-white px-3.5 py-1.5 text-xs font-medium text-[#475569] transition hover:text-[#0F172A]"
            >
              取消
            </button>
            <button
              type="button"
              onClick={onSave}
              className="rounded-lg bg-[#0F172A] px-4 py-1.5 text-xs font-medium text-white transition hover:bg-[#1E293B]"
            >
              保存设置
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
