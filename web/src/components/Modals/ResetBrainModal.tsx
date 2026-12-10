import { useEffect, useState } from 'react';
import { Check, X } from 'lucide-react';
import { useI18n } from '../../i18n/index.js';
import type { StudySession } from '../../store/db.js';

interface ResetBrainModalProps {
  open: boolean;
  sessions: StudySession[];
  activeSessionId: string | null;
  onClose: () => void;
  onConfirm: (sessionIds: string[]) => Promise<void>;
}

export function ResetBrainModal({
  open,
  sessions,
  activeSessionId,
  onClose,
  onConfirm,
}: ResetBrainModalProps) {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const { t } = useI18n();

  useEffect(() => {
    if (open) {
      setSelectedIds(activeSessionId ? [activeSessionId] : sessions[0] ? [sessions[0].id] : []);
      setSubmitting(false);
    }
  }, [open, activeSessionId, sessions]);

  if (!open) return null;

  const toggleId = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const allSelected = sessions.length > 0 && selectedIds.length === sessions.length;

  const handleToggleAll = () => {
    setSelectedIds(allSelected ? [] : sessions.map((s) => s.id));
  };

  const handleConfirm = async () => {
    if (selectedIds.length === 0 || submitting) return;
    setSubmitting(true);
    await onConfirm(selectedIds);
    setSubmitting(false);
    onClose();
  };

  return (
    <div
      onClick={onClose}
      className="animate-ea-fade-in fixed inset-0 z-50 flex items-center justify-center bg-[#1c1917]/35 p-4 backdrop-blur-xs"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="animate-ea-modal w-full max-w-md overflow-hidden rounded-3xl border border-[#e7e0d9] bg-[#faf6f2] shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-[#e7e0d9] bg-white px-6 py-4">
          <h3 className="text-base font-semibold text-[#1c1917]">{t.resetTitle}</h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1.5 text-[#78716c] hover:bg-[#f3eeea] hover:text-[#1c1917] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5 space-y-3">
          <div className="flex items-center justify-between text-xs text-[#6e6760]">
            <span>{t.resetSelectHint}</span>
            {sessions.length > 1 && (
              <button
                type="button"
                onClick={handleToggleAll}
                className="font-medium text-[#1c1917] hover:underline cursor-pointer"
              >
                {allSelected ? t.resetUnselectAll : t.resetSelectAll}
              </button>
            )}
          </div>

          <div className="max-h-64 space-y-2 overflow-y-auto pr-0.5">
            {sessions.map((s) => {
              const checked = selectedIds.includes(s.id);
              const isCurrent = s.id === activeSessionId;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => toggleId(s.id)}
                  className={`flex w-full items-center justify-between gap-3 rounded-2xl border px-3.5 py-3 text-left transition-all cursor-pointer ${
                    checked
                      ? 'border-[#1c1917] bg-white copilot-card-shadow'
                      : 'border-[#e7e0d9] bg-white/60 hover:bg-white'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate text-xs font-semibold text-[#1c1917]">
                        {s.title}
                      </span>
                      {isCurrent && (
                        <span className="shrink-0 rounded bg-[#f3eeea] px-1.5 py-0.5 text-[10px] text-[#6e6760]">
                          {t.resetCurrentBadge}
                        </span>
                      )}
                    </div>
                    <div className="mt-1 font-mono text-[10px] text-[#8a827a]">
                      {t.resetItemStats(
                        s.brain.concepts.length,
                        s.brain.rules.length,
                        s.brain.messages.length
                      )}
                    </div>
                  </div>

                  <span
                    className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-md border transition-colors ${
                      checked
                        ? 'border-[#1c1917] bg-[#1c1917] text-white'
                        : 'border-[#d6cec6] bg-white'
                    }`}
                  >
                    {checked && <Check className="h-3 w-3" strokeWidth={2.6} />}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-full px-4 py-2 text-xs font-medium text-[#6e6760] hover:bg-[#efeae4] cursor-pointer"
            >
              {t.settingsCancel}
            </button>
            <button
              type="button"
              disabled={selectedIds.length === 0 || submitting}
              onClick={() => void handleConfirm()}
              className="rounded-full bg-rose-600 px-5 py-2 text-xs font-medium text-white transition-colors hover:bg-rose-700 disabled:opacity-45 cursor-pointer"
            >
              {selectedIds.length > 1
                ? t.resetConfirmCount(selectedIds.length)
                : t.resetConfirm}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
