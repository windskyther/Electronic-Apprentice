import { useRef, useState } from 'react';
import { ArrowUpRight, FileText, Loader2, Upload, X } from 'lucide-react';
import type { ParsedDocumentDraft, StudentLevel } from '@core/index.js';
import {
  ACCEPTED_DOCUMENT_EXTENSIONS,
  parseUploadedFile,
  stripDocumentExtension,
} from '../../core/documents/parser.js';
import { useI18n } from '../../i18n/index.js';
import { PRESET_SCENARIOS, STUDENT_LEVEL_OPTIONS } from '../../presets/index.js';

interface NewSessionModalProps {
  open: boolean;
  isGenerating: boolean;
  onClose: () => void;
  onStartFreeTalk: (params: { apprenticeName: string }) => Promise<void>;
  onSelectPreset: (presetId: string, studentLevel: StudentLevel) => Promise<void>;
  onCreateCustom: (params: {
    subject: string;
    apprenticeName: string;
    studentLevel: StudentLevel;
    studyNotes: string;
    documents?: ParsedDocumentDraft[];
  }) => Promise<void>;
}

export function NewSessionModal({
  open,
  isGenerating,
  onClose,
  onStartFreeTalk,
  onSelectPreset,
  onCreateCustom,
}: NewSessionModalProps) {
  const [tab, setTab] = useState<'freetalk' | 'custom' | 'presets'>('freetalk');
  const [studentLevel, setStudentLevel] = useState<StudentLevel>('intermediate');
  const [subject, setSubject] = useState('');
  const [apprenticeName, setApprenticeName] = useState('小悟');
  const [studyNotes, setStudyNotes] = useState('');
  const [uploadedDocs, setUploadedDocs] = useState<ParsedDocumentDraft[]>([]);
  const [isParsingFiles, setIsParsingFiles] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const docInputRef = useRef<HTMLInputElement | null>(null);
  const { t } = useI18n();

  if (!open) return null;

  const handleFilesSelected = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList);
    if (files.length === 0) return;

    setIsParsingFiles(true);
    setFileError(null);
    const parsed: ParsedDocumentDraft[] = [];
    const errors: string[] = [];

    for (const file of files) {
      try {
        const draft = await parseUploadedFile(file);
        parsed.push(draft);
      } catch (err) {
        errors.push(err instanceof Error ? err.message : String(err));
      }
    }

    if (parsed.length > 0) {
      setUploadedDocs((prev) => [...prev, ...parsed]);
      if (!subject.trim()) {
        setSubject(stripDocumentExtension(parsed[0].fileName));
      }
    }
    if (errors.length > 0) {
      setFileError(errors.join('；'));
    }
    setIsParsingFiles(false);
  };

  const handleFreeTalkSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await onStartFreeTalk({ apprenticeName });
    onClose();
  };

  const handleCustomSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subject.trim()) return;
    await onCreateCustom({
      subject,
      apprenticeName,
      studentLevel,
      studyNotes,
      documents: uploadedDocs,
    });
    setSubject('');
    setStudyNotes('');
    setUploadedDocs([]);
    setFileError(null);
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
          <h3 className="text-base font-semibold text-[#1c1917]">{t.newModalTitle}</h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1.5 text-[#78716c] hover:bg-[#f3eeea] hover:text-[#1c1917] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex flex-wrap gap-2 border-b border-[#e7e0d9] bg-[#f7f3ee] px-6 py-2.5">
          <button
            type="button"
            onClick={() => setTab('freetalk')}
            className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
              tab === 'freetalk'
                ? 'bg-[#1c1917] text-white'
                : 'border border-[#e7e0d9] bg-white text-[#57534e] hover:text-[#1c1917]'
            }`}
          >
            {t.newTabFreeTalk}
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
            {t.newTabCustom}
          </button>
          <button
            type="button"
            onClick={() => setTab('presets')}
            className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
              tab === 'presets'
                ? 'bg-[#1c1917] text-white'
                : 'border border-[#e7e0d9] bg-white text-[#57534e] hover:text-[#1c1917]'
            }`}
          >
            {t.newTabPresets}
          </button>
        </div>

        <div className="p-6 space-y-5">
          {/* 3-tier Student Knowledge Level selector (structured modes only) */}
          {tab !== 'freetalk' && (
            <div>
              <span className="mb-2 block text-xs font-medium text-[#44403c]">
                {t.newStudentLevelLabel}
              </span>
              <div className="grid grid-cols-3 gap-2.5">
                {STUDENT_LEVEL_OPTIONS.map((opt) => {
                  const active = studentLevel === opt.level;
                  const loc = t.levelOptions[opt.level];
                  return (
                    <button
                      key={opt.level}
                      type="button"
                      onClick={() => setStudentLevel(opt.level)}
                      className={`rounded-2xl border px-3.5 py-2.5 text-left transition-all cursor-pointer ${
                        active
                          ? 'border-[#1c1917] bg-white copilot-card-shadow'
                          : 'border-[#e7e0d9] bg-white/60 hover:bg-white'
                      }`}
                    >
                      <div className="text-xs font-semibold text-[#1c1917]">{loc.label}</div>
                      <div className="mt-0.5 text-[11px] text-[#78716c]">{loc.tag}</div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div key={tab} className="animate-ea-fade-in">
            {tab === 'freetalk' ? (
              <form onSubmit={handleFreeTalkSubmit} className="space-y-4">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[#44403c]">
                    {t.newStudentNameLabel}
                  </label>
                  <input
                    type="text"
                    value={apprenticeName}
                    onChange={(e) => setApprenticeName(e.target.value)}
                    placeholder="小悟"
                    className="w-full rounded-xl border border-[#e7e0d9] bg-white px-3.5 py-2.5 text-sm text-[#1c1917] focus:border-[#1c1917] focus:outline-none"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={onClose}
                    className="rounded-full px-4 py-2 text-xs font-medium text-[#6e6760] hover:bg-[#efeae4] cursor-pointer"
                  >
                    {t.settingsCancel}
                  </button>
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#1c1917] px-5 py-2 text-xs font-medium text-white hover:bg-[#332e2b] cursor-pointer"
                  >
                    {t.newStartFreeTalk}
                  </button>
                </div>
              </form>
            ) : tab === 'presets' ? (
              <div className="grid gap-3 sm:grid-cols-3">
                {PRESET_SCENARIOS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={async () => {
                      await onSelectPreset(preset.id, studentLevel);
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
                      <span className="text-[#78716c]">
                        {t.newPresetQuestions(preset.questions.length)}
                      </span>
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
                      {t.newSubjectLabel}
                    </label>
                    <input
                      type="text"
                      required
                      value={subject}
                      onChange={(e) => setSubject(e.target.value)}
                      placeholder={t.newSubjectPlaceholder}
                      className="w-full rounded-xl border border-[#e7e0d9] bg-white px-3.5 py-2.5 text-sm text-[#1c1917] placeholder:text-[#a8a29e] focus:border-[#1c1917] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-[#44403c]">
                      {t.newStudentNameLabel}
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
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <label className="text-xs font-medium text-[#44403c]">
                      {t.newNotesLabel}
                    </label>
                    <button
                      type="button"
                      disabled={isParsingFiles}
                      onClick={() => docInputRef.current?.click()}
                      className="inline-flex items-center gap-1 rounded-full border border-[#e7e0d9] bg-white px-2.5 py-1 text-[11px] font-medium text-[#3f3a36] transition-colors hover:border-[#1c1917] hover:text-[#1c1917] disabled:opacity-50 cursor-pointer"
                    >
                      {isParsingFiles ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <Upload className="h-3 w-3" />
                      )}
                      {isParsingFiles ? t.newParsingBtn : t.newUploadBtn}
                    </button>
                    <input
                      ref={docInputRef}
                      type="file"
                      multiple
                      accept={ACCEPTED_DOCUMENT_EXTENSIONS}
                      onChange={(e) => {
                        if (e.target.files) void handleFilesSelected(e.target.files);
                        e.target.value = '';
                      }}
                      className="hidden"
                    />
                  </div>

                  {uploadedDocs.length > 0 && (
                    <div className="mb-2 flex flex-wrap gap-1.5">
                      {uploadedDocs.map((doc) => (
                        <span
                          key={doc.id}
                          title={doc.scannedPagesWarning || `${doc.totalChars} · ${doc.chunks.length}`}
                          className="inline-flex max-w-full items-center gap-1.5 rounded-xl border border-[#e7e0d9] bg-white px-2.5 py-1 text-[11px] font-medium text-[#1c1917]"
                        >
                          <FileText className="h-3 w-3 shrink-0 text-[#6e6760]" />
                          <span className="max-w-[180px] truncate">{doc.fileName}</span>
                          <span className="font-mono text-[10px] text-[#9b938b]">
                            {doc.pageCount
                              ? `${doc.pageCount}${t.pageUnit}`
                              : `${doc.chunks.length}${t.chunkUnit}`}
                          </span>
                          {doc.scannedPagesWarning && (
                            <span
                              title={doc.scannedPagesWarning}
                              className="h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500"
                            />
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              setUploadedDocs((prev) => prev.filter((d) => d.id !== doc.id))
                            }
                            className="rounded p-0.5 text-[#9b938b] hover:bg-[#f3eeea] hover:text-[#1c1917] cursor-pointer"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}

                  {fileError && (
                    <p className="mb-2 rounded-xl border border-rose-200 bg-rose-50/70 px-3 py-1.5 text-[11px] text-rose-700">
                      {fileError}
                    </p>
                  )}

                  <div
                    onDragOver={(e) => {
                      e.preventDefault();
                      setIsDragging(true);
                    }}
                    onDragLeave={() => setIsDragging(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setIsDragging(false);
                      if (e.dataTransfer.files?.length) {
                        void handleFilesSelected(e.dataTransfer.files);
                      }
                    }}
                    className={`rounded-xl transition-colors ${
                      isDragging ? 'ring-2 ring-[#1c1917]' : ''
                    }`}
                  >
                    <textarea
                      rows={3}
                      value={studyNotes}
                      onChange={(e) => setStudyNotes(e.target.value)}
                      placeholder={t.newNotesPlaceholder}
                      className="w-full resize-none rounded-xl border border-[#e7e0d9] bg-white px-3.5 py-2.5 text-sm text-[#1c1917] placeholder:text-[#a8a29e] focus:border-[#1c1917] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={onClose}
                    className="rounded-full px-4 py-2 text-xs font-medium text-[#6e6760] hover:bg-[#efeae4] cursor-pointer"
                  >
                    {t.settingsCancel}
                  </button>
                  <button
                    type="submit"
                    disabled={!subject.trim() || isGenerating || isParsingFiles}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#1c1917] px-5 py-2 text-xs font-medium text-white hover:bg-[#332e2b] disabled:opacity-50 cursor-pointer"
                  >
                    {isGenerating && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    {isGenerating ? t.newCreatingBtn : t.newCreateBtn}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
