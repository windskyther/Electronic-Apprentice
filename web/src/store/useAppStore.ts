import { create } from 'zustand';
import {
  ApprenticeBrainSchema,
  ApprenticeEngine,
  DemoSimulatorClient,
  OpenAICompatibleClient,
  appendMessage,
  applyExtractionPatch,
  buildStudyMaterialDigest,
  computeGraphMasteryScore,
  createEmptyBrain,
  retrieveRelevantExcerpts,
  type ExamQuestion,
  type LLMClient,
  type ParsedDocumentDraft,
  type ReferenceDocument,
  type StudentLevel,
} from '@core/index.js';
import { PRESET_SCENARIOS } from '../presets/index.js';
import { broadcastCrossWindowSync, getPlatformFetch } from '../platform/desktop.js';
import { DEFAULT_SETTINGS, db, type AppSettings, type ExamRecord, type StudySession } from './db.js';
import { z } from 'zod';

export type WorkspaceTab = 'chat' | 'exam';

interface AppState {
  initialized: boolean;
  sessions: StudySession[];
  documents: ReferenceDocument[];
  activeSessionId: string | null;
  settings: AppSettings;

  // UI transient states
  activeTab: WorkspaceTab;
  isTeaching: boolean;
  isExamining: boolean;
  isGeneratingQuestions: boolean;
  isExtractingOutline: boolean;
  errorBanner: string | null;

  // Cross-panel highlight & traceback states
  highlightedMessageId: string | null;
  highlightedNodeId: string | null;
  activeBlamedRuleIds: string[];
  activeBlamedConceptIds: string[];
  selectedQuestionId: string | null;
  draftTeachingText: string;

  // Actions
  init: (preferredSessionId?: string | null) => Promise<void>;
  syncFromStorage: () => Promise<void>;
  setActiveTab: (tab: WorkspaceTab) => void;
  setDraftTeachingText: (text: string) => void;
  clearError: () => void;

  selectSession: (id: string) => void;
  createSessionFromPreset: (presetId: string, studentLevel?: StudentLevel) => Promise<StudySession>;
  createFreeTalkSession: (params?: {
    apprenticeName?: string;
    initialMessage?: string;
  }) => Promise<StudySession>;
  createCustomSession: (params: {
    subject: string;
    apprenticeName: string;
    studentLevel: StudentLevel;
    studyNotes: string;
    documents?: ParsedDocumentDraft[];
  }) => Promise<StudySession>;
  attachDocumentsToSession: (
    sessionId: string,
    drafts: ParsedDocumentDraft[]
  ) => Promise<ReferenceDocument[]>;
  extractOutlinesForSession: (sessionId: string) => Promise<void>;
  removeDocument: (documentId: string) => Promise<void>;
  deleteSession: (id: string) => Promise<void>;
  resetActiveSession: () => Promise<void>;
  resetSessionsByIds: (ids: string[]) => Promise<void>;

  sendTeaching: (text: string) => Promise<void>;
  runExam: (question: ExamQuestion) => Promise<ExamRecord | null>;
  generateExamQuestionFromBrain: () => Promise<ExamQuestion | null>;
  addCustomQuestion: (question: ExamQuestion) => Promise<void>;
  selectQuestion: (questionId: string) => void;

  focusMessage: (messageId: string) => void;
  clearHighlightedMessage: () => void;
  focusGraphNode: (nodeId: string | null) => void;

  updateSettings: (patch: Partial<Omit<AppSettings, 'id'>>) => Promise<void>;
  testConnection: (candidate: Pick<AppSettings, 'baseUrl' | 'apiKey' | 'model'>) => Promise<{ ok: boolean; message: string }>;

  exportActiveSessionJson: () => string | null;
  importSessionJson: (rawJson: string) => Promise<StudySession>;
}

function buildClient(settings: AppSettings): LLMClient {
  if (settings.mode === 'demo' || !settings.baseUrl.trim()) {
    return new DemoSimulatorClient();
  }
  return new OpenAICompatibleClient({
    baseUrl: settings.baseUrl,
    apiKey: settings.apiKey,
    model: settings.model,
    temperature: settings.temperature,
    fetchImpl: getPlatformFetch(),
  });
}

function createPresetSessionObject(
  presetId: string,
  studentLevel: StudentLevel = 'intermediate'
): StudySession {
  const preset = PRESET_SCENARIOS.find((p) => p.id === presetId) ?? PRESET_SCENARIOS[0];
  const now = Date.now();
  const id = `sess_${now}_${Math.random().toString(36).slice(2, 6)}`;
  let brain = createEmptyBrain(preset.subject, preset.apprenticeName, id, studentLevel);
  if (studentLevel !== 'beginner') {
    brain = applyExtractionPatch(brain, preset.foundations[studentLevel], null, now, 'foundation');
  }
  return {
    id,
    title: preset.subject,
    presetId: preset.id,
    brain,
    questions: preset.questions.map((q) => ({ ...q })),
    examHistory: [],
    lastEmotion: 'curious',
    createdAt: now,
    updatedAt: now,
  };
}

export const useAppStore = create<AppState>((set, get) => ({
  initialized: false,
  sessions: [],
  documents: [],
  activeSessionId: null,
  settings: DEFAULT_SETTINGS,

  activeTab: 'chat',
  isTeaching: false,
  isExamining: false,
  isGeneratingQuestions: false,
  isExtractingOutline: false,
  errorBanner: null,

  highlightedMessageId: null,
  highlightedNodeId: null,
  activeBlamedRuleIds: [],
  activeBlamedConceptIds: [],
  selectedQuestionId: null,
  draftTeachingText: '',

  init: async (preferredSessionId) => {
    if (get().initialized) return;
    const rawSavedSettings = await db.settings.get('default');
    const savedSettings: AppSettings = { ...DEFAULT_SETTINGS, ...rawSavedSettings, id: 'default' };
    const [rawSessions, savedDocs] = await Promise.all([
      db.sessions.orderBy('updatedAt').reverse().toArray(),
      db.documents.orderBy('createdAt').reverse().toArray(),
    ]);
    const migratedSessions: StudySession[] = [];
    const sessions = rawSessions.map((s) => {
      const hasGraph = s.brain.concepts.length > 0 || s.brain.rules.length > 0;
      if (s.brain.masteryScore === 0 && hasGraph) {
        const updated: StudySession = {
          ...s,
          brain: {
            ...s.brain,
            masteryScore: computeGraphMasteryScore(s.brain),
          },
        };
        migratedSessions.push(updated);
        return updated;
      }
      return s;
    });
    if (migratedSessions.length > 0) {
      await db.sessions.bulkPut(migratedSessions);
    }

    const picked =
      (preferredSessionId ? sessions.find((s) => s.id === preferredSessionId) : undefined) ??
      sessions[0] ??
      null;
    const latestExam = picked ? picked.examHistory[picked.examHistory.length - 1] : undefined;

    set({
      initialized: true,
      settings: savedSettings,
      sessions,
      documents: savedDocs,
      activeSessionId: picked?.id ?? null,
      selectedQuestionId: picked?.questions[0]?.id ?? null,
      activeBlamedRuleIds:
        latestExam && !latestExam.diagnosis.isCorrect ? latestExam.diagnosis.blamedRuleIds : [],
      activeBlamedConceptIds:
        latestExam && !latestExam.diagnosis.isCorrect ? latestExam.diagnosis.blamedConceptIds : [],
    });
  },

  syncFromStorage: async () => {
    if (get().isTeaching || get().isExamining || get().isGeneratingQuestions) return;
    const rawSavedSettings = await db.settings.get('default');
    const savedSettings: AppSettings = { ...DEFAULT_SETTINGS, ...rawSavedSettings, id: 'default' };
    const [sessions, savedDocs] = await Promise.all([
      db.sessions.orderBy('updatedAt').reverse().toArray(),
      db.documents.orderBy('createdAt').reverse().toArray(),
    ]);
    const currentId = get().activeSessionId;
    const active =
      (currentId ? sessions.find((s) => s.id === currentId) : undefined) ?? sessions[0] ?? null;
    const latestExam = active ? active.examHistory[active.examHistory.length - 1] : undefined;

    set({
      settings: savedSettings,
      sessions,
      documents: savedDocs,
      activeSessionId: active?.id ?? null,
      selectedQuestionId:
        active?.questions.find((q) => q.id === get().selectedQuestionId)?.id ??
        active?.questions[0]?.id ??
        null,
      activeBlamedRuleIds:
        latestExam && !latestExam.diagnosis.isCorrect ? latestExam.diagnosis.blamedRuleIds : [],
      activeBlamedConceptIds:
        latestExam && !latestExam.diagnosis.isCorrect ? latestExam.diagnosis.blamedConceptIds : [],
    });
  },

  setActiveTab: (tab) => set({ activeTab: tab }),
  setDraftTeachingText: (text) => set({ draftTeachingText: text }),
  clearError: () => set({ errorBanner: null }),

  selectSession: (id) => {
    const session = get().sessions.find((s) => s.id === id);
    if (!session) return;
    const latestExam = session.examHistory[session.examHistory.length - 1];
    set({
      activeSessionId: id,
      selectedQuestionId: session.questions[0]?.id ?? null,
      highlightedMessageId: null,
      highlightedNodeId: null,
      activeBlamedRuleIds: latestExam && !latestExam.diagnosis.isCorrect ? latestExam.diagnosis.blamedRuleIds : [],
      activeBlamedConceptIds: latestExam && !latestExam.diagnosis.isCorrect ? latestExam.diagnosis.blamedConceptIds : [],
      errorBanner: null,
    });
  },

  createSessionFromPreset: async (presetId, studentLevel = 'intermediate') => {
    const session = createPresetSessionObject(presetId, studentLevel);
    await db.sessions.put(session);
    set((state) => ({
      sessions: [session, ...state.sessions],
      activeSessionId: session.id,
      selectedQuestionId: session.questions[0]?.id ?? null,
      activeTab: 'chat',
      highlightedMessageId: null,
      highlightedNodeId: null,
      activeBlamedRuleIds: [],
      activeBlamedConceptIds: [],
      errorBanner: null,
    }));
    void broadcastCrossWindowSync();
    return session;
  },

  createFreeTalkSession: async (params = {}) => {
    const trimmedName = params.apprenticeName?.trim() || '小悟';
    const now = Date.now();
    const id = `sess_ft_${now}_${Math.random().toString(36).slice(2, 6)}`;
    const brain = createEmptyBrain('自由漫谈', trimmedName, id, 'intermediate', 'freetalk');
    const session: StudySession = {
      id,
      title: '自由漫谈',
      mode: 'freetalk',
      presetId: null,
      brain,
      questions: [],
      examHistory: [],
      lastEmotion: 'curious',
      createdAt: now,
      updatedAt: now,
    };

    await db.sessions.put(session);
    set((state) => ({
      sessions: [session, ...state.sessions],
      activeSessionId: session.id,
      selectedQuestionId: null,
      activeTab: 'chat',
      highlightedMessageId: null,
      highlightedNodeId: null,
      activeBlamedRuleIds: [],
      activeBlamedConceptIds: [],
      errorBanner: null,
    }));
    void broadcastCrossWindowSync();

    if (params.initialMessage && params.initialMessage.trim()) {
      await get().sendTeaching(params.initialMessage.trim());
    }
    return get().sessions.find((s) => s.id === id) ?? session;
  },

  createCustomSession: async ({
    subject,
    apprenticeName,
    studentLevel,
    studyNotes,
    documents: docDrafts = [],
  }) => {
    const trimmedSubject = subject.trim() || '自定义学科课题';
    const trimmedName = apprenticeName.trim() || '小悟';
    const now = Date.now();
    const id = `sess_${now}_${Math.random().toString(36).slice(2, 6)}`;

    const attachedDocs: ReferenceDocument[] = docDrafts.map((d) => ({
      ...d,
      sessionId: id,
    }));
    const materialDigest = buildStudyMaterialDigest(attachedDocs, studyNotes);

    let brain = createEmptyBrain(trimmedSubject, trimmedName, id, studentLevel);
    let questions: ExamQuestion[] = [];
    const needsLlmPrep = Boolean(materialDigest.trim()) || studentLevel !== 'beginner';

    if (needsLlmPrep) {
      set({ isGeneratingQuestions: true, errorBanner: null });
      const engine = new ApprenticeEngine(buildClient(get().settings));
      const errors: string[] = [];

      const [qRes, fRes] = await Promise.allSettled([
        materialDigest.trim()
          ? engine.generateQuestions(trimmedSubject, materialDigest, 3)
          : Promise.resolve([] as ExamQuestion[]),
        studentLevel !== 'beginner'
          ? engine.seedFoundation(brain, studentLevel, materialDigest)
          : Promise.resolve(brain),
      ]);

      if (qRes.status === 'fulfilled') {
        questions = qRes.value;
      } else {
        errors.push(`自动出题失败：${qRes.reason instanceof Error ? qRes.reason.message : String(qRes.reason)}`);
      }

      if (fRes.status === 'fulfilled') {
        brain = fRes.value;
      } else {
        errors.push(`前置知识初始化失败：${fRes.reason instanceof Error ? fRes.reason.message : String(fRes.reason)}`);
      }

      if (errors.length > 0) {
        set({ errorBanner: errors.join('；') });
      }
      set({ isGeneratingQuestions: false });
    }

    if (questions.length === 0) {
      questions = [
        {
          id: `custom_q1_${now}`,
          prompt: `请结合「${trimmedSubject}」的核心原理，判断一个常见反直觉场景并说明成立的边界条件。`,
          referenceAnswer: '需准确运用核心概念，并指出适用前提条件。',
          keyPoints: ['核心原理表述准确', '明确适用边界'],
          targetMisconception: '忽略前提条件机械套用',
        },
      ];
    }

    const session: StudySession = {
      id,
      title: trimmedSubject,
      presetId: null,
      brain,
      questions,
      examHistory: [],
      lastEmotion: 'curious',
      createdAt: now,
      updatedAt: now,
    };

    await db.sessions.put(session);
    if (attachedDocs.length > 0) {
      await db.documents.bulkPut(attachedDocs);
    }
    set((state) => ({
      sessions: [session, ...state.sessions],
      documents: [...attachedDocs, ...state.documents],
      activeSessionId: session.id,
      selectedQuestionId: session.questions[0]?.id ?? null,
      activeTab: 'chat',
      highlightedMessageId: null,
      highlightedNodeId: null,
      activeBlamedRuleIds: [],
      activeBlamedConceptIds: [],
    }));
    void broadcastCrossWindowSync();
    if (attachedDocs.length > 0) {
      void get().extractOutlinesForSession(session.id);
    }
    return session;
  },

  attachDocumentsToSession: async (sessionId, drafts) => {
    if (drafts.length === 0) return [];
    const docs: ReferenceDocument[] = drafts.map((d) => ({
      ...d,
      sessionId,
    }));
    await db.documents.bulkPut(docs);
    set((state) => ({
      documents: [...docs, ...state.documents],
      errorBanner: null,
    }));
    void broadcastCrossWindowSync();
    void get().extractOutlinesForSession(sessionId);
    return docs;
  },

  extractOutlinesForSession: async (sessionId) => {
    const session = get().sessions.find((s) => s.id === sessionId);
    const pendingDocs = get().documents.filter(
      (d) => d.sessionId === sessionId && (!d.outline || d.outline.length === 0)
    );
    if (!session || pendingDocs.length === 0 || get().isExtractingOutline) return;

    set({ isExtractingOutline: true });
    try {
      const engine = new ApprenticeEngine(buildClient(get().settings));
      const results = await Promise.allSettled(
        pendingDocs.map(async (doc) => ({
          doc,
          outline: await engine.extractDocumentOutline(session.title, doc),
        }))
      );

      const updatedDocs: ReferenceDocument[] = [];
      for (const r of results) {
        if (r.status === 'fulfilled' && r.value.outline.length > 0) {
          updatedDocs.push({ ...r.value.doc, outline: r.value.outline });
        }
      }

      if (updatedDocs.length > 0) {
        await db.documents.bulkPut(updatedDocs);
        const updatedMap = new Map(updatedDocs.map((d) => [d.id, d]));
        set((state) => ({
          documents: state.documents.map((d) => updatedMap.get(d.id) ?? d),
        }));
        void broadcastCrossWindowSync();
      }
    } finally {
      set({ isExtractingOutline: false });
    }
  },

  removeDocument: async (documentId) => {
    await db.documents.delete(documentId);
    set((state) => ({
      documents: state.documents.filter((d) => d.id !== documentId),
    }));
    void broadcastCrossWindowSync();
  },

  deleteSession: async (id) => {
    await Promise.all([
      db.sessions.delete(id),
      db.documents.where('sessionId').equals(id).delete(),
    ]);
    const remaining = get().sessions.filter((s) => s.id !== id);
    const remainingDocs = get().documents.filter((d) => d.sessionId !== id);
    if (remaining.length === 0) {
      set({
        sessions: [],
        documents: remainingDocs,
        activeSessionId: null,
        selectedQuestionId: null,
        highlightedMessageId: null,
        highlightedNodeId: null,
        activeBlamedRuleIds: [],
        activeBlamedConceptIds: [],
      });
      void broadcastCrossWindowSync();
      return;
    }
    const nextActive = get().activeSessionId === id ? remaining[0] : remaining.find((s) => s.id === get().activeSessionId) ?? remaining[0];
    set({
      sessions: remaining,
      documents: remainingDocs,
      activeSessionId: nextActive.id,
      selectedQuestionId: nextActive.questions[0]?.id ?? null,
    });
    void broadcastCrossWindowSync();
  },

  resetActiveSession: async () => {
    const activeId = get().activeSessionId;
    if (!activeId) return;
    await get().resetSessionsByIds([activeId]);
  },

  resetSessionsByIds: async (ids) => {
    const idSet = new Set(ids);
    if (idSet.size === 0) return;
    const now = Date.now();
    const updatedSessions: StudySession[] = [];
    const nextSessions = get().sessions.map((s) => {
      if (!idSet.has(s.id)) return s;
      const level = s.brain.studentLevel ?? 'beginner';
      const sessionMode = s.brain.sessionMode ?? s.mode ?? 'structured';
      const resetSubject = sessionMode === 'freetalk' ? '自由漫谈' : s.brain.subject;
      let freshBrain = createEmptyBrain(resetSubject, s.brain.apprenticeName, s.id, level, sessionMode);
      if (s.presetId && level !== 'beginner') {
        const preset = PRESET_SCENARIOS.find((p) => p.id === s.presetId);
        if (preset) {
          freshBrain = applyExtractionPatch(
            freshBrain,
            preset.foundations[level],
            null,
            now,
            'foundation'
          );
        }
      }
      const cleared: StudySession = {
        ...s,
        title: sessionMode === 'freetalk' ? '自由漫谈' : s.title,
        brain: freshBrain,
        questions: sessionMode === 'freetalk' ? [] : s.questions,
        examHistory: [],
        lastEmotion: 'curious',
        updatedAt: now,
      };
      updatedSessions.push(cleared);
      return cleared;
    });

    await db.sessions.bulkPut(updatedSessions);
    const activeWasCleared = Boolean(get().activeSessionId && idSet.has(get().activeSessionId!));

    set((state) => ({
      sessions: nextSessions,
      highlightedMessageId: activeWasCleared ? null : state.highlightedMessageId,
      highlightedNodeId: activeWasCleared ? null : state.highlightedNodeId,
      activeBlamedRuleIds: activeWasCleared ? [] : state.activeBlamedRuleIds,
      activeBlamedConceptIds: activeWasCleared ? [] : state.activeBlamedConceptIds,
      errorBanner: null,
    }));
    void broadcastCrossWindowSync();
  },

  sendTeaching: async (rawText) => {
    const text = rawText.trim();
    const active = get().sessions.find((s) => s.id === get().activeSessionId);
    if (!text || !active || get().isTeaching) return;

    const originalBrain = active.brain;
    const optimisticStep = appendMessage(originalBrain, 'student', text);
    const optimisticSession: StudySession = {
      ...active,
      brain: optimisticStep.brain,
      updatedAt: Date.now(),
    };

    // Optimistically render the user's message immediately before awaiting the LLM
    set((state) => ({
      isTeaching: true,
      errorBanner: null,
      draftTeachingText: '',
      highlightedMessageId: null,
      sessions: state.sessions.map((s) => (s.id === active.id ? optimisticSession : s)),
    }));

    try {
      const engine = new ApprenticeEngine(buildClient(get().settings));
      const res = await engine.teach(originalBrain, text);
      const nextTitle =
        res.brain.sessionMode === 'freetalk' &&
        res.brain.subject &&
        res.brain.subject !== '自由漫谈'
          ? res.brain.subject
          : active.title;
      const updated: StudySession = {
        ...active,
        title: nextTitle,
        brain: res.brain,
        lastEmotion: res.apprenticeReply.emotion,
        updatedAt: Date.now(),
      };
      await db.sessions.put(updated);

      // Clear blamed highlights for rules/concepts that were removed or healed
      const survivingRuleIds = new Set(updated.brain.rules.map((r) => r.id));
      const stillFlawedConceptIds = new Set(
        updated.brain.concepts.filter((c) => c.status === 'flawed').map((c) => c.id)
      );
      set((state) => ({
        sessions: [updated, ...state.sessions.filter((s) => s.id !== updated.id)],
        activeBlamedRuleIds: state.activeBlamedRuleIds.filter((id) => survivingRuleIds.has(id)),
        activeBlamedConceptIds: state.activeBlamedConceptIds.filter((id) =>
          stillFlawedConceptIds.has(id)
        ),
        highlightedMessageId: null,
      }));
      void broadcastCrossWindowSync();
    } catch (err) {
      // Roll back the optimistic message and restore draft so user never loses text
      set((state) => ({
        sessions: state.sessions.map((s) => (s.id === active.id ? active : s)),
        draftTeachingText: text,
        errorBanner: `授课请求失败：${err instanceof Error ? err.message : String(err)}`,
      }));
    } finally {
      set({ isTeaching: false });
    }
  },

  runExam: async (question) => {
    const active = get().sessions.find((s) => s.id === get().activeSessionId);
    if (!active || get().isExamining) return null;

    set({ isExamining: true, errorBanner: null });
    try {
      const engine = new ApprenticeEngine(buildClient(get().settings));
      const sessionDocs = get().documents.filter((d) => d.sessionId === active.id);
      const referenceExcerpts =
        sessionDocs.length > 0
          ? retrieveRelevantExcerpts(
              sessionDocs,
              `${question.prompt} ${question.referenceAnswer} ${question.keyPoints.join(' ')}`,
              3
            )
          : [];
      const res = await engine.takeExam(active.brain, question, { referenceExcerpts });
      const record: ExamRecord = {
        id: `exam_${Date.now()}`,
        question,
        answer: res.answer,
        groundedness: res.groundedness,
        retriesUsed: res.retriesUsed,
        diagnosis: res.diagnosis,
        tracedOrigins: res.tracedOrigins,
        timestamp: Date.now(),
      };

      const updated: StudySession = {
        ...active,
        brain: res.brain,
        examHistory: [...active.examHistory, record],
        lastEmotion: res.diagnosis.isCorrect ? 'aha' : res.answer.emotion,
        updatedAt: Date.now(),
      };
      await db.sessions.put(updated);

      set((state) => ({
        sessions: [updated, ...state.sessions.filter((s) => s.id !== updated.id)],
        activeBlamedRuleIds: res.diagnosis.isCorrect ? [] : res.diagnosis.blamedRuleIds,
        activeBlamedConceptIds: res.diagnosis.isCorrect ? [] : res.diagnosis.blamedConceptIds,
      }));
      void broadcastCrossWindowSync();
      return record;
    } catch (err) {
      set({
        errorBanner: `考试判卷失败：${err instanceof Error ? err.message : String(err)}`,
      });
      return null;
    } finally {
      set({ isExamining: false });
    }
  },

  generateExamQuestionFromBrain: async () => {
    const active = get().sessions.find((s) => s.id === get().activeSessionId);
    if (!active || get().isGeneratingQuestions || get().isExamining) return null;
    if (active.brain.concepts.length === 0 && active.brain.rules.length === 0) {
      set({ errorBanner: '请先在对话里聊几句，再按当前内容现出考题。' });
      return null;
    }

    set({ isGeneratingQuestions: true, errorBanner: null });
    try {
      const engine = new ApprenticeEngine(buildClient(get().settings));
      const sessionDocs = get().documents.filter((d) => d.sessionId === active.id);
      const brainQuery = [
        active.brain.subject,
        ...active.brain.concepts.map((c) => `${c.label} ${c.understanding}`),
        ...active.brain.rules.map((r) => r.statement),
      ].join(' ');
      const referenceExcerpts =
        sessionDocs.length > 0 ? retrieveRelevantExcerpts(sessionDocs, brainQuery, 3) : [];
      const generated = await engine.generateQuestionsFromBrain(
        active.brain,
        1,
        referenceExcerpts
      );
      const nextQuestion = generated[0];
      if (!nextQuestion) return null;

      const updated: StudySession = {
        ...active,
        questions: [...active.questions, nextQuestion],
        updatedAt: Date.now(),
      };
      await db.sessions.put(updated);
      set((state) => ({
        sessions: state.sessions.map((s) => (s.id === updated.id ? updated : s)),
        selectedQuestionId: nextQuestion.id,
      }));
      void broadcastCrossWindowSync();
      return nextQuestion;
    } catch (err) {
      set({
        errorBanner: `现出考题失败：${err instanceof Error ? err.message : String(err)}`,
      });
      return null;
    } finally {
      set({ isGeneratingQuestions: false });
    }
  },

  addCustomQuestion: async (question) => {
    const active = get().sessions.find((s) => s.id === get().activeSessionId);
    if (!active) return;
    const updated: StudySession = {
      ...active,
      questions: [...active.questions, question],
      updatedAt: Date.now(),
    };
    await db.sessions.put(updated);
    set((state) => ({
      sessions: state.sessions.map((s) => (s.id === updated.id ? updated : s)),
      selectedQuestionId: question.id,
    }));
    void broadcastCrossWindowSync();
  },

  selectQuestion: (questionId) => set({ selectedQuestionId: questionId }),

  focusMessage: (messageId) =>
    set({
      activeTab: 'chat',
      highlightedMessageId: messageId,
    }),

  clearHighlightedMessage: () => set({ highlightedMessageId: null }),

  focusGraphNode: (nodeId) => set({ highlightedNodeId: nodeId }),

  updateSettings: async (patch) => {
    const next: AppSettings = { ...get().settings, ...patch, id: 'default' };
    await db.settings.put(next);
    set({ settings: next, errorBanner: null });
    void broadcastCrossWindowSync();
  },

  testConnection: async ({ baseUrl, apiKey, model }) => {
    try {
      const client = new OpenAICompatibleClient({
        baseUrl,
        apiKey,
        model,
        temperature: 0,
        fetchImpl: getPlatformFetch(),
      });
      const pingSchema = z.object({
        ok: z.preprocess(
          (v) => (typeof v === 'boolean' ? v : typeof v === 'string' ? v.trim().toLowerCase() === 'true' : true),
          z.boolean()
        ),
      });
      await client.completeJson(
        [
          { role: 'system', content: '请只返回一个合法 JSON 对象：{"ok": true}，不要输出任何其他内容。' },
          { role: 'user', content: 'ping' },
        ],
        pingSchema,
        { maxRetries: 1 }
      );
      const isEn = get().settings.language === 'en';
      return {
        ok: true,
        message: isEn
          ? `Connected! Model "${model}" returned valid structured JSON.`
          : `连接成功！模型 ${model} 可正常输出结构化 JSON。`,
      };
    } catch (err) {
      return {
        ok: false,
        message: err instanceof Error ? err.message : String(err),
      };
    }
  },

  exportActiveSessionJson: () => {
    const active = get().sessions.find((s) => s.id === get().activeSessionId);
    if (!active) return null;
    return JSON.stringify(
      {
        format: 'electronic-apprentice-session-v1',
        exportedAt: new Date().toISOString(),
        session: active,
      },
      null,
      2
    );
  },

  importSessionJson: async (rawJson) => {
    const parsed = JSON.parse(rawJson) as { session?: StudySession; brain?: unknown };
    const candidate = parsed.session ?? (parsed as unknown as StudySession);
    const validBrain = ApprenticeBrainSchema.parse(candidate.brain);
    const hasGraph = validBrain.concepts.length > 0 || validBrain.rules.length > 0;
    const masteryScore =
      validBrain.masteryScore === 0 && hasGraph
        ? computeGraphMasteryScore(validBrain)
        : validBrain.masteryScore;
    const now = Date.now();
    const id = `sess_imp_${now}`;
    const imported: StudySession = {
      id,
      title: candidate.title || validBrain.subject,
      presetId: candidate.presetId ?? null,
      brain: { ...validBrain, id, masteryScore },
      questions: Array.isArray(candidate.questions) ? candidate.questions : [],
      examHistory: Array.isArray(candidate.examHistory) ? candidate.examHistory : [],
      lastEmotion: candidate.lastEmotion ?? 'curious',
      createdAt: now,
      updatedAt: now,
    };
    await db.sessions.put(imported);
    set((state) => ({
      sessions: [imported, ...state.sessions],
      activeSessionId: imported.id,
      selectedQuestionId: imported.questions[0]?.id ?? null,
      activeTab: 'chat',
      errorBanner: null,
    }));
    void broadcastCrossWindowSync();
    return imported;
  },
}));
