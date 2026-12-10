import { useState } from 'react';
import {
  ArrowLeft,
  ArrowUpRight,
  Check,
  FileText,
  Loader2,
  Plus,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import type { ExamQuestion } from '@core/index.js';
import type { ExamRecord } from '../../store/db.js';

interface ExamPanelProps {
  apprenticeName: string;
  questions: ExamQuestion[];
  selectedQuestionId: string | null;
  examHistory: ExamRecord[];
  isExamining: boolean;
  isGeneratingQuestions?: boolean;
  hasBrainKnowledge?: boolean;
  onSelectQuestion: (id: string) => void;
  onRunExam: (question: ExamQuestion) => void;
  onGenerateFromBrain?: () => void;
  onAddCustomQuestion: (question: ExamQuestion) => void;
  onTraceMessage: (msgId: string) => void;
  onHighlightNode: (nodeId: string) => void;
  onBackToTeach: () => void;
}

export function ExamPanel({
  apprenticeName,
  questions,
  selectedQuestionId,
  examHistory,
  isExamining,
  isGeneratingQuestions = false,
  hasBrainKnowledge = false,
  onSelectQuestion,
  onRunExam,
  onGenerateFromBrain,
  onAddCustomQuestion,
  onTraceMessage,
  onHighlightNode,
  onBackToTeach,
}: ExamPanelProps) {
  const [showAddForm, setShowAddForm] = useState(false);
  const [customPrompt, setCustomPrompt] = useState('');
  const [customAnswer, setCustomAnswer] = useState('');

  const selectedQuestion =
    questions.find((q) => q.id === selectedQuestionId) ?? questions[0] ?? null;

  const latestRecordForQuestion =
    [...examHistory].reverse().find((r) => r.question.id === selectedQuestion?.id) ??
    examHistory[examHistory.length - 1] ??
    null;

  const handleAddQuestion = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customPrompt.trim() || !customAnswer.trim()) return;
    onAddCustomQuestion({
      id: `user_q_${Date.now()}`,
      prompt: customPrompt.trim(),
      referenceAnswer: customAnswer.trim(),
      keyPoints: [],
      targetMisconception: '自定义考题',
    });
    setCustomPrompt('');
    setCustomAnswer('');
    setShowAddForm(false);
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-5 py-6">
      <div className="mx-auto w-full max-w-[740px] space-y-6">
        {/* Question selector strip */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {questions.map((q, idx) => {
              const active = selectedQuestion?.id === q.id;
              const passed = examHistory.some(
                (r) => r.question.id === q.id && r.diagnosis.isCorrect
              );
              return (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => onSelectQuestion(q.id)}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium transition-all duration-200 active:scale-[0.97] cursor-pointer ${
                    active
                      ? 'bg-[#1c1917] text-white'
                      : 'border border-[#e7e0d9] bg-white text-[#44403c] hover:border-[#cfc6bd]'
                  }`}
                >
                  考题 {idx + 1}
                  {passed && (
                    <Check
                      className={`h-3.5 w-3.5 ${active ? 'text-emerald-300' : 'text-emerald-600'}`}
                    />
                  )}
                </button>
              );
            })}

            {onGenerateFromBrain && (
              <button
                type="button"
                disabled={!hasBrainKnowledge || isGeneratingQuestions || isExamining}
                onClick={onGenerateFromBrain}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#e7e0d9] bg-white px-3 py-1.5 text-xs font-medium text-[#1c1917] copilot-card-shadow transition-all duration-200 hover:border-[#1c1917] active:scale-[0.97] disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
              >
                {isGeneratingQuestions ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5" />
                )}
                {isGeneratingQuestions ? '出题中…' : '现出一题'}
              </button>
            )}

            <button
              type="button"
              onClick={() => setShowAddForm((v) => !v)}
              className="inline-flex items-center gap-1 rounded-full border border-dashed border-[#d6cec6] px-3 py-1.5 text-xs font-medium text-[#6e6760] transition-colors duration-200 hover:border-[#1c1917] hover:text-[#1c1917] cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              自定义出题
            </button>
          </div>
        </div>

        {/* Inline add question form */}
        {showAddForm && (
          <form
            onSubmit={handleAddQuestion}
            className="animate-ea-fade-up rounded-2xl border border-[#e7e0d9] bg-white p-4 copilot-card-shadow space-y-3"
          >
            <input
              type="text"
              value={customPrompt}
              onChange={(e) => setCustomPrompt(e.target.value)}
              placeholder="输入考题题干…"
              className="w-full rounded-xl border border-[#e7e0d9] bg-[#faf6f2] px-3.5 py-2 text-xs text-[#1c1917] transition-colors focus:border-[#1c1917] focus:bg-white focus:outline-none"
            />
            <input
              type="text"
              value={customAnswer}
              onChange={(e) => setCustomAnswer(e.target.value)}
              placeholder="输入标准参考答案"
              className="w-full rounded-xl border border-[#e7e0d9] bg-[#faf6f2] px-3.5 py-2 text-xs text-[#1c1917] transition-colors focus:border-[#1c1917] focus:bg-white focus:outline-none"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAddForm(false)}
                className="rounded-lg px-3 py-1.5 text-xs text-[#6e6760] transition-colors hover:bg-[#f3eeea] cursor-pointer"
              >
                取消
              </button>
              <button
                type="submit"
                className="rounded-lg bg-[#1c1917] px-3.5 py-1.5 text-xs font-medium text-white transition-all hover:bg-[#332e2b] active:scale-95 cursor-pointer"
              >
                加入题库
              </button>
            </div>
          </form>
        )}

        {/* Empty Question Bank State (typical for fresh Free-Talk sessions) */}
        {!selectedQuestion && (
          <div className="animate-ea-fade-up rounded-2xl border border-[#e7e0d9] bg-white px-6 py-10 text-center copilot-card-shadow">
            <p className="text-sm font-medium text-[#1c1917]">
              {hasBrainKnowledge ? '按当前聊过的内容现出一道陷阱题' : '先回去聊几句再出题'}
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
              {hasBrainKnowledge && onGenerateFromBrain ? (
                <button
                  type="button"
                  disabled={isGeneratingQuestions}
                  onClick={onGenerateFromBrain}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#1c1917] px-5 py-2 text-xs font-medium text-white transition-all duration-200 hover:bg-[#332e2b] active:scale-[0.97] disabled:opacity-50 cursor-pointer"
                >
                  {isGeneratingQuestions ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="h-3.5 w-3.5" />
                  )}
                  {isGeneratingQuestions ? '生成考题中…' : '现出一题'}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onBackToTeach}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#1c1917] px-5 py-2 text-xs font-medium text-white transition-all duration-200 hover:bg-[#332e2b] active:scale-[0.97] cursor-pointer"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  回去开聊
                </button>
              )}

              <button
                type="button"
                onClick={() => setShowAddForm(true)}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#e7e0d9] bg-white px-4 py-2 text-xs font-medium text-[#44403c] transition-colors hover:border-[#1c1917] hover:text-[#1c1917] cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                自定义出题
              </button>
            </div>
          </div>
        )}

        {/* Selected Question Block */}
        {selectedQuestion && (
          <div
            key={selectedQuestion.id}
            className="animate-ea-fade-up rounded-2xl border border-[#e7e0d9] bg-white p-5 copilot-card-shadow"
          >
            <p className="text-[16px] font-semibold leading-relaxed text-[#1c1917]">
              {selectedQuestion.prompt}
            </p>
            {(selectedQuestion.targetMisconception || selectedQuestion.sourceCitation) && (
              <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#78716c]">
                {selectedQuestion.sourceCitation && (
                  <span className="inline-flex items-center gap-1 rounded-md bg-[#f3eeea] px-2 py-0.5 text-[11px] font-medium text-[#44403c]">
                    <FileText className="h-3 w-3 text-[#78716c]" />
                    {selectedQuestion.sourceCitation}
                  </span>
                )}
                {selectedQuestion.targetMisconception && (
                  <span>考点边界检测：{selectedQuestion.targetMisconception}</span>
                )}
              </div>
            )}

            <div className="mt-4 flex items-center justify-end border-t border-[#f0eae4] pt-3.5">
              <button
                type="button"
                disabled={isExamining}
                onClick={() => onRunExam(selectedQuestion)}
                className="inline-flex items-center gap-2 rounded-full bg-[#1c1917] px-4 py-2 text-xs font-medium text-white transition-all duration-200 hover:bg-[#332e2b] active:scale-[0.97] disabled:opacity-50 cursor-pointer"
              >
                {isExamining ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    闭卷推理与判卷中…
                  </>
                ) : (
                  <>
                    <RefreshCw className="h-3.5 w-3.5" />
                    派{apprenticeName}闭卷作答
                  </>
                )}
              </button>
            </div>
          </div>
        )}

        {/* Editorial Exam Report with staggered reveal */}
        {latestRecordForQuestion && (
          <div key={latestRecordForQuestion.id} className="space-y-6 pt-1">
            <section className="animate-ea-fade-up space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-base font-bold text-[#1c1917]">
                  {apprenticeName}的闭卷作答
                </h3>
                <div className="flex items-center gap-2 font-mono text-[11px] text-[#6e6760]">
                  <span>
                    Grounded CoT{' '}
                    {Math.round(latestRecordForQuestion.groundedness.groundednessScore * 100)}%
                  </span>
                  {latestRecordForQuestion.retriesUsed > 0 && (
                    <>
                      <span>·</span>
                      <span>拦截重试 {latestRecordForQuestion.retriesUsed} 次</span>
                    </>
                  )}
                </div>
              </div>

              <div className="rounded-2xl border border-[#e7e0d9] bg-white px-4 py-3.5 text-[15px] leading-relaxed text-[#1c1917] copilot-card-shadow">
                {latestRecordForQuestion.answer.finalAnswer}
              </div>

              {latestRecordForQuestion.answer.thoughtSteps.length > 0 ? (
                <ul className="list-disc space-y-2.5 pl-4 text-sm leading-relaxed text-[#44403c] marker:text-[#a8a29e]">
                  {latestRecordForQuestion.answer.thoughtSteps.map((step, i) => (
                    <li key={i}>
                      <span>{step.step}</span>
                      <span className="ml-2 inline-flex flex-wrap gap-1 align-middle">
                        {step.usedRuleIds.map((rid) => (
                          <button
                            key={rid}
                            type="button"
                            onClick={() => onHighlightNode(rid)}
                            className="rounded-md border border-[#e7e0d9] bg-white px-1.5 py-0.5 font-mono text-[10px] font-medium text-[#1c1917] transition-all duration-200 hover:border-[#1c1917] hover:bg-[#1c1917] hover:text-white active:scale-95 cursor-pointer"
                          >
                            {rid}
                          </button>
                        ))}
                        {step.usedConceptIds.map((cid) => (
                          <button
                            key={cid}
                            type="button"
                            onClick={() => onHighlightNode(cid)}
                            className="rounded-md border border-[#e7e0d9] bg-[#f5f0eb] px-1.5 py-0.5 font-mono text-[10px] font-medium text-[#57534e] transition-all duration-200 hover:border-[#1c1917] hover:text-[#1c1917] active:scale-95 cursor-pointer"
                          >
                            {cid}
                          </button>
                        ))}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                !latestRecordForQuestion.answer.canAnswer && (
                  <p className="text-xs leading-relaxed text-[#6e6760]">
                    <strong>诚实拒答（零泄露）：</strong>
                    {latestRecordForQuestion.answer.missingKnowledge ||
                      '大脑中缺少本题所需的规则或概念，未调用外部常识。'}
                  </p>
                )
              )}
            </section>

            <hr className="border-[#e7dfd8]" />

            <section
              className="animate-ea-fade-up space-y-3.5"
              style={{ animationDelay: '90ms' }}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span
                    className={`h-2.5 w-2.5 rounded-full ${
                      latestRecordForQuestion.diagnosis.isCorrect
                        ? 'bg-emerald-600'
                        : 'bg-rose-600'
                    }`}
                  />
                  <h3 className="text-base font-bold text-[#1c1917]">考官诊断与错因溯源</h3>
                </div>
                <span className="font-mono text-sm font-bold text-[#1c1917]">
                  {latestRecordForQuestion.diagnosis.score} / 100
                </span>
              </div>

              <ul className="list-disc space-y-2 pl-4 text-[14.5px] leading-relaxed text-[#292524] marker:text-[#a8a29e]">
                <li>
                  <strong>判卷结论：</strong>
                  {latestRecordForQuestion.diagnosis.verdict}
                </li>
                {latestRecordForQuestion.diagnosis.misconceptionSummary && (
                  <li>
                    <strong>认知漏洞：</strong>
                    {latestRecordForQuestion.diagnosis.misconceptionSummary}
                  </li>
                )}
                <li>
                  <strong>补课建议：</strong>
                  {latestRecordForQuestion.diagnosis.suggestedTeachingHint}
                </li>
                {latestRecordForQuestion.diagnosis.documentReference && (
                  <li>
                    <strong>原稿对照：</strong>
                    {latestRecordForQuestion.diagnosis.documentReference}
                  </li>
                )}
              </ul>

              <div className="pt-2">
                <div className="flex flex-wrap gap-2.5">
                  {!latestRecordForQuestion.diagnosis.isCorrect &&
                    latestRecordForQuestion.tracedOrigins.sourceMessages.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => onTraceMessage(m.id)}
                        className="group flex min-w-[210px] max-w-[290px] flex-1 flex-col justify-between rounded-2xl border border-[#e7e0d9] bg-white p-3.5 text-left copilot-card-shadow transition-all duration-200 hover:-translate-y-0.5 hover:border-[#1c1917] active:scale-[0.985] cursor-pointer"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#6e6760]">
                            <span className="flex h-4 w-4 items-center justify-center rounded-full bg-rose-600 font-mono text-[9px] font-bold text-white">
                              !
                            </span>
                            溯源原话 · {m.id}
                          </span>
                          <ArrowUpRight className="h-3.5 w-3.5 text-[#9b938b] transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[#1c1917]" />
                        </div>
                        <p className="mt-2 line-clamp-2 text-xs font-semibold leading-snug text-[#1c1917]">
                          “{m.content}”
                        </p>
                      </button>
                    ))}

                  <button
                    type="button"
                    onClick={onBackToTeach}
                    className="group flex min-w-[120px] flex-col items-start justify-between rounded-2xl border border-[#e7e0d9] bg-white p-3.5 text-left copilot-card-shadow transition-all duration-200 hover:-translate-y-0.5 hover:border-[#1c1917] active:scale-[0.985] cursor-pointer"
                  >
                    <ArrowLeft className="h-4 w-4 text-[#44403c] transition-transform duration-200 group-hover:-translate-x-0.5" />
                    <span className="mt-2 text-xs font-semibold text-[#1c1917]">
                      {latestRecordForQuestion.diagnosis.isCorrect ? '返回课堂继续教' : '回去补课纠偏'}
                    </span>
                  </button>
                </div>
              </div>
            </section>
          </div>
        )}
      </div>
    </div>
  );
}
