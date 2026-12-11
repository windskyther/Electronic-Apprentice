import { useEffect, useMemo, useState } from 'react';
import {
  Download,
  Edit3,
  Eye,
  FileOutput,
  Printer,
  RefreshCw,
  X,
} from 'lucide-react';
import {
  buildTraceableStudioArtifact,
  type ArtifactKind,
  type Course,
  type ReferenceDocument,
  type StudyAnnotation,
  type StudyArtifact,
  type StudyCapture,
} from '@core/index.js';
import { useI18n } from '../../i18n/index.js';
import type { StudySession } from '../../store/db.js';
import { RichStudyText } from '../RichText/RichStudyText.js';

interface StudioModalProps {
  open: boolean;
  courses: Course[];
  activeCourseId: string | null;
  documents: ReferenceDocument[];
  annotations: StudyAnnotation[];
  captures: StudyCapture[];
  sessions: StudySession[];
  onClose: () => void;
  onSaveArtifact: (artifact: StudyArtifact) => Promise<void>;
}

export function StudioModal({
  open,
  courses,
  activeCourseId,
  documents,
  annotations,
  captures,
  sessions,
  onClose,
  onSaveArtifact,
}: StudioModalProps) {
  const { lang, t } = useI18n();
  const [selectedCourseId, setSelectedCourseId] = useState(activeCourseId ?? courses[0]?.id ?? '');
  const [kind, setKind] = useState<ArtifactKind>('review_guide');
  const [viewMode, setViewMode] = useState<'preview' | 'edit'>('preview');
  const [draftArtifact, setDraftArtifact] = useState<StudyArtifact | null>(null);

  const selectedCourse = useMemo(
    () => courses.find((c) => c.id === selectedCourseId) ?? courses[0] ?? null,
    [courses, selectedCourseId]
  );

  const generate = (course: Course | null, targetKind: ArtifactKind) => {
    if (!course) return;
    const courseDocs = documents.filter((d) => d.courseId === course.id && d.sessionId === '');
    const courseAnns = annotations.filter((a) => a.courseId === course.id);
    const courseCaps = captures.filter((c) => c.courseId === course.id);
    const courseSessions = sessions.filter((s) => s.courseId === course.id);

    const built = buildTraceableStudioArtifact({
      course,
      kind: targetKind,
      documents: courseDocs,
      annotations: courseAnns,
      captures: courseCaps,
      sessions: courseSessions,
      language: lang,
    });
    setDraftArtifact(built);
    void onSaveArtifact(built);
  };

  useEffect(() => {
    if (!open) return;
    const targetId = activeCourseId ?? courses[0]?.id ?? '';
    setSelectedCourseId(targetId);
    const course = courses.find((c) => c.id === targetId) ?? courses[0] ?? null;
    generate(course, kind);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  if (!open || !selectedCourse) return null;

  const handleExportMd = () => {
    if (!draftArtifact) return;
    const blob = new Blob([draftArtifact.contentMarkdown], {
      type: 'text/markdown;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${draftArtifact.title.replace(/[\\/:*?"<>|]/g, '_')}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handlePrintPdf = () => {
    if (!draftArtifact) return;
    const win = window.open('', '_blank', 'width=860,height=740');
    if (!win) {
      window.print();
      return;
    }
    const escaped = draftArtifact.contentMarkdown
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
    win.document.write(
      `<!doctype html><html><head><meta charset="utf-8"><title>${draftArtifact.title}</title>` +
        `<style>body{font-family:Inter,'Microsoft YaHei',sans-serif;max-width:740px;margin:40px auto;line-height:1.75;color:#1c1917;padding:0 24px;}pre{white-space:pre-wrap;font-family:inherit;}</style>` +
        `</head><body><pre>${escaped}</pre></body></html>`
    );
    win.document.close();
    win.focus();
    win.print();
  };

  return (
    <div
      onClick={onClose}
      className="animate-ea-fade-in fixed inset-0 z-50 flex items-center justify-center bg-[#1c1917]/35 p-3 sm:p-5 backdrop-blur-xs"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="animate-ea-modal flex h-[min(86vh,740px)] w-full max-w-3xl flex-col overflow-hidden rounded-3xl border border-[#e7e0d9] bg-[#faf6f2] shadow-2xl"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#e7e0d9] bg-white px-5 py-3.5 shrink-0">
          <div className="flex items-center gap-2">
            <FileOutput className="h-4 w-4 text-violet-700" />
            <h3 className="text-sm font-semibold text-[#1c1917]">{t.studioTitle}</h3>
            <select
              value={selectedCourse.id}
              onChange={(e) => {
                const nextId = e.target.value;
                setSelectedCourseId(nextId);
                const c = courses.find((x) => x.id === nextId) ?? null;
                generate(c, kind);
              }}
              className="rounded-lg border border-[#e7e0d9] bg-[#faf6f2] px-2.5 py-1 text-xs font-medium text-[#1c1917] focus:border-[#1c1917] focus:outline-none"
            >
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1.5 text-[#78716c] hover:bg-[#f3eeea] hover:text-[#1c1917] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Kind & View toggles */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#e7e0d9] bg-white/75 px-5 py-2.5 shrink-0">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'review_guide', label: t.studioGuide },
                { id: 'mistake_book', label: t.studioMistakes },
                { id: 'report_draft', label: t.studioLab },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  setKind(opt.id);
                  generate(selectedCourse, opt.id);
                }}
                className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors cursor-pointer ${
                  kind === opt.id
                    ? 'border-[#1c1917] bg-[#1c1917] text-white'
                    : 'border-[#e7e0d9] bg-white text-[#57534e] hover:border-[#cfc6bd]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setViewMode((v) => (v === 'preview' ? 'edit' : 'preview'))}
              className="inline-flex items-center gap-1 rounded-full border border-[#e7e0d9] bg-white px-2.5 py-1 text-xs font-medium text-[#44403c] hover:border-[#1c1917] cursor-pointer"
            >
              {viewMode === 'preview' ? <Edit3 className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
              {viewMode === 'preview' ? t.captureEditTab : t.capturePreviewTab}
            </button>
            <button
              type="button"
              onClick={() => generate(selectedCourse, kind)}
              className="inline-flex items-center gap-1 rounded-full border border-[#e7e0d9] bg-white px-2.5 py-1 text-xs font-medium text-[#44403c] hover:border-[#1c1917] cursor-pointer"
            >
              <RefreshCw className="h-3 w-3" />
              {t.studioRegenerate}
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="min-h-0 flex-1 overflow-y-auto p-5">
          {draftArtifact &&
            (viewMode === 'preview' ? (
              <div className="rounded-2xl border border-[#e7e0d9] bg-white p-5 copilot-card-shadow">
                <RichStudyText content={draftArtifact.contentMarkdown} />
              </div>
            ) : (
              <textarea
                value={draftArtifact.contentMarkdown}
                onChange={(e) => {
                  const updated: StudyArtifact = {
                    ...draftArtifact,
                    contentMarkdown: e.target.value,
                    updatedAt: Date.now(),
                  };
                  setDraftArtifact(updated);
                }}
                onBlur={() => {
                  if (draftArtifact) void onSaveArtifact(draftArtifact);
                }}
                className="h-full min-h-[380px] w-full resize-none rounded-2xl border border-[#e7e0d9] bg-white p-4 font-mono text-xs leading-relaxed text-[#1c1917] focus:border-[#1c1917] focus:outline-none"
              />
            ))}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 border-t border-[#e7e0d9] bg-white px-5 py-3 shrink-0">
          <button
            type="button"
            onClick={handlePrintPdf}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#e7e0d9] bg-[#faf6f2] px-4 py-1.5 text-xs font-medium text-[#1c1917] hover:border-[#1c1917] cursor-pointer"
          >
            <Printer className="h-3.5 w-3.5" />
            {t.studioPrintPdf}
          </button>
          <button
            type="button"
            onClick={handleExportMd}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#1c1917] px-4 py-1.5 text-xs font-medium text-white hover:bg-[#332e2b] cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            {t.studioExportMd}
          </button>
        </div>
      </div>
    </div>
  );
}
