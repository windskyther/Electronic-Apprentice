import { useState } from 'react';
import { ArrowUpRight, Loader2, X } from 'lucide-react';
import { PRESET_SCENARIOS } from '../../presets/index.js';

interface NewSessionModalProps {
  open: boolean;
  isGenerating: boolean;
  onClose: () => void;
  onSelectPreset: (presetId: string) => Promise<void>;
  onCreateCustom: (params: {
    subject: string;
    apprenticeName: string;
    studyNotes: string;
  }) => Promise<void>;
}

export function NewSessionModal({
  open,
  isGenerating,
  onClose,
  onSelectPreset,
  onCreateCustom,
}: NewSessionModalProps) {
  const [tab, setTab] = useState<'presets' | 'custom'>('presets');
  const [subject, setSubject] = useState('');
  const [apprenticeName, setApprenticeName] = useState('小悟');
  const [studyNotes, setStudyNotes] = useState('');

  if (!open) return null;

  const handleCustomSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subject.trim()) return;
    await onCreateCustom({ subject, apprenticeName, studyNotes });
    setSubject('');
    setStudyNotes('');
    onClose();
  };

  return (
    <div
      onClick={onClose}
      className="animate-ea-fade-in fixed inset-0 z-50 flex items-center justify-center bg-[#1c1917]/35 p-4 backdrop-blur-xs"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="animate-ea-modal w-full max-w-2xl overflow-hidden rounded-3xl border border-[#e7e0d9] bg-[#faf6f2] shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-[#e7e0d9] bg-white px-6 py-4">
          <div>
            <h3 className="text-base font-semibold text-[#1c1917]">新建学习课题</h3>
            <p className="mt-0.5 text-xs text-[#78716c]">
              选择内置经典误区副本，或粘贴课本笔记自动生成辨析考题
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1.5 text-[#78716c] hover:bg-[#f3eeea] hover:text-[#1c1917] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex gap-2 border-b border-[#e7e0d9] bg-[#f7f3ee] px-6 py-2.5">
          <button
            type="button"
            onClick={() => setTab('presets')}
            className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
              tab === 'presets'
                ? 'bg-[#1c1917] text-white'
                : 'border border-[#e7e0d9] bg-white text-[#57534e] hover:text-[#1c1917]'
            }`}
          >
            内置学科副本（3 个）
          </button>
          <button
            type="button"
            onClick={() => setTab('custom')}
            className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
              tab === 'custom'
                ? 'bg-[#1c1917] text-white'
                : 'border border-[#e7e0d9] bg-white text-[#57534e] hover:text-[#1c1917]'
            }`}
          >
            粘贴教材 / 笔记自动出题
          </button>
        </div>

        <div key={tab} className="animate-ea-fade-in p-6">
          {tab === 'presets' ? (
            <div className="grid gap-3 sm:grid-cols-3">
              {PRESET_SCENARIOS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={async () => {
                    await onSelectPreset(preset.id);
                    onClose();
                  }}
                  className="group flex flex-col justify-between rounded-2xl border border-[#e7e0d9] bg-white p-4 text-left copilot-card-shadow hover:border-[#1c1917] transition-all cursor-pointer"
                >
                  <div>
                    <span className="inline-block rounded-md bg-[#f3eeea] px-2 py-0.5 text-[10px] font-semibold text-[#57534e]">
                      {preset.badge}
                    </span>
                    <h4 className="mt-2.5 text-sm font-semibold text-[#1c1917]">
                      {preset.shortTitle}
                    </h4>
                    <p className="mt-1.5 text-xs leading-relaxed text-[#6e6760]">
                      {preset.description}
                    </p>
                  </div>
                  <div className="mt-4 flex items-center justify-between border-t border-[#f0eae4] pt-2.5 text-[11px] font-medium text-[#1c1917]">
                    <span className="text-[#78716c]">{preset.questions.length} 道辨析题</span>
                    <ArrowUpRight className="h-3.5 w-3.5 text-[#9b938b] group-hover:text-[#1c1917]" />
                  </div>
                </button>
              ))}
            </div>
          ) : (
            <form onSubmit={handleCustomSubmit} className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <label className="mb-1.5 block text-xs font-medium text-[#44403c]">
                    课题名称 *
                  </label>
                  <input
                    type="text"
                    required
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder="例如：概率论 · 贝叶斯定理 / 操作系统 · 死锁"
                    className="w-full rounded-xl border border-[#e7e0d9] bg-white px-3.5 py-2.5 text-sm text-[#1c1917] placeholder:text-[#a8a29e] focus:border-[#1c1917] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[#44403c]">
                    徒弟昵称
                  </label>
                  <input
                    type="text"
                    value={apprenticeName}
                    onChange={(e) => setApprenticeName(e.target.value)}
                    placeholder="小悟"
                    className="w-full rounded-xl border border-[#e7e0d9] bg-white px-3.5 py-2.5 text-sm text-[#1c1917] focus:border-[#1c1917] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#44403c]">
                  粘贴教材段落 / 笔记 / 错题解析（可选，考官自动生成 3 道辨析题）
                </label>
                <textarea
                  rows={5}
                  value={studyNotes}
                  onChange={(e) => setStudyNotes(e.target.value)}
                  placeholder="将课本概念、课堂笔记或错题解析粘贴在此，隐形考官会自动出题（徒弟看不到这段原文）。"
                  className="w-full resize-none rounded-xl border border-[#e7e0d9] bg-white px-3.5 py-2.5 text-sm text-[#1c1917] placeholder:text-[#a8a29e] focus:border-[#1c1917] focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-full px-4 py-2 text-xs font-medium text-[#6e6760] hover:bg-[#efeae4] cursor-pointer"
                >
                  取消
                </button>
                <button
                  type="submit"
                  disabled={!subject.trim() || isGenerating}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#1c1917] px-5 py-2 text-xs font-medium text-white hover:bg-[#332e2b] disabled:opacity-50 cursor-pointer"
                >
                  {isGenerating && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  {isGenerating ? '生成考题中…' : '创建课题'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
