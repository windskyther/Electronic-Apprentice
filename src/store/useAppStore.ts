import { create } from 'zustand';
import {
  ApprenticeBrainSchema,
  ApprenticeEngine,
  DemoSimulatorClient,
  OpenAICompatibleClient,
  createEmptyBrain,
  type ExamQuestion,
  type LLMClient,
} from '@core/index.js';
import { PRESET_SCENARIOS } from '../presets/index.js';
import { DEFAULT_SETTINGS, db, type AppSettings, type ExamRecord, type StudySession } from './db.js';
import { z } from 'zod';

export type WorkspaceTab = 'chat' | 'exam';

interface AppState {
  initialized: boolean;
  sessions: StudySession[];
  activeSessionId: string | null;
  settings: AppSettings;

  // UI transient states
  activeTab: WorkspaceTab;
  isTeaching: boolean;
  isExamining: boolean;
  isGeneratingQuestions: boolean;
  errorBanner: string | null;

  // Cross-panel highlight & traceback states
  highlightedMessageId: string | null;
  highlightedNodeId: string | null;
  activeBlamedRuleIds: string[];
  activeBlamedConceptIds: string[];
  selectedQuestionId: string | null;
  draftTeachingText: string;

  // Actions
  init: () => Promise<void>;
  setActiveTab: (tab: WorkspaceTab) => void;
  setDraftTeachingText: (text: string) => void;
  clearError: () => void;

  selectSession: (id: string) => void;
  createSessionFromPreset: (presetId: string) => Promise<StudySession>;
  createCustomSession: (params: {
    subject: string;
    apprenticeName: string;
    studyNotes: string;
  }) => Promise<StudySession>;
  deleteSession: (id: string) => Promise<void>;
  resetActiveSession: () => Promise<void>;

  sendTeaching: (text: string) => Promise<void>;
  runExam: (question: ExamQuestion) => Promise<ExamRecord | null>;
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
  });
}

function createPresetSessionObject(presetId: string): StudySession {
  const preset = PRESET_SCENARIOS.find((p) => p.id === presetId) ?? PRESET_SCENARIOS[0];
  const now = Date.now();
  const id = `sess_${now}_${Math.random().toString(36).slice(2, 6)}`;
  return {
    id,
    title: preset.subject,
    presetId: preset.id,
    brain: createEmptyBrain(preset.subject, preset.apprenticeName, id),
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
  activeSessionId: null,
  settings: DEFAULT_SETTINGS,

  activeTab: 'chat',
  isTeaching: false,
  isExamining: false,
  isGeneratingQuestions: false,
  errorBanner: null,

  highlightedMessageId: null,
  highlightedNodeId: null,
  activeBlamedRuleIds: [],
  activeBlamedConceptIds: [],
  selectedQuestionId: null,
  draftTeachingText: '',

  init: async () => {
    if (get().initialized) return;
    const savedSettings = (await db.settings.get('default')) ?? DEFAULT_SETTINGS;
    let sessions = await db.sessions.orderBy('updatedAt').reverse().toArray();

    if (sessions.length === 0) {
      const starter = createPresetSessionObject('preset_newton');
      await db.sessions.put(starter);
      sessions = [starter];
    }

    const first = sessions[0];
    const latestExam = first.examHistory[first.examHistory.length - 1];

    set({
      initialized: true,
      settings: savedSettings,
      sessions,
      activeSessionId: first.id,
      selectedQuestionId: first.questions[0]?.id ?? null,
      activeBlamedRuleIds: latestExam && !latestExam.diagnosis.isCorrect ? latestExam.diagnosis.blamedRuleIds : [],
      activeBlamedConceptIds: latestExam && !latestExam.diagnosis.isCorrect ? latestExam.diagnosis.blamedConceptIds : [],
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

  createSessionFromPreset: async (presetId) => {
    const session = createPresetSessionObject(presetId);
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
    return session;
  },

  createCustomSession: async ({ subject, apprenticeName, studyNotes }) => {
    const trimmedSubject = subject.trim() || '自定义学科课题';
    const trimmedName = apprenticeName.trim() || '小悟';
    const now = Date.now();
    const id = `sess_${now}_${Math.random().toString(36).slice(2, 6)}`;

    let questions: ExamQuestion[] = [];
    if (studyNotes.trim()) {
      set({ isGeneratingQuestions: true, errorBanner: null });
      try {
        const engine = new ApprenticeEngine(buildClient(get().settings));
        questions = await engine.generateQuestions(trimmedSubject, studyNotes.trim(), 3);
      } catch (err) {
        set({
          errorBanner: `自动出题失败（已创建默认模板考题）：${err instanceof Error ? err.message : String(err)}`,
        });
      } finally {
        set({ isGeneratingQuestions: false });
      }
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
      brain: createEmptyBrain(trimmedSubject, trimmedName, id),
      questions,
      examHistory: [],
      lastEmotion: 'curious',
      createdAt: now,
      updatedAt: now,
    };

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
    }));
    return session;
  },

  deleteSession: async (id) => {
    await db.sessions.delete(id);
    const remaining = get().sessions.filter((s) => s.id !== id);
    if (remaining.length === 0) {
      const starter = createPresetSessionObject('preset_newton');
      await db.sessions.put(starter);
      set({
        sessions: [starter],
        activeSessionId: starter.id,
        selectedQuestionId: starter.questions[0]?.id ?? null,
        activeBlamedRuleIds: [],
        activeBlamedConceptIds: [],
      });
      return;
    }
    const nextActive = get().activeSessionId === id ? remaining[0] : remaining.find((s) => s.id === get().activeSessionId) ?? remaining[0];
    set({
      sessions: remaining,
      activeSessionId: nextActive.id,
      selectedQuestionId: nextActive.questions[0]?.id ?? null,
    });
  },

  resetActiveSession: async () => {
    const active = get().sessions.find((s) => s.id === get().activeSessionId);
    if (!active) return;
    const reset: StudySession = {
      ...active,
      brain: createEmptyBrain(active.brain.subject, active.brain.apprenticeName, active.id),
      examHistory: [],
      lastEmotion: 'curious',
      updatedAt: Date.now(),
    };
    await db.sessions.put(reset);
    set((state) => ({
      sessions: state.sessions.map((s) => (s.id === reset.id ? reset : s)),
      highlightedMessageId: null,
      highlightedNodeId: null,
      activeBlamedRuleIds: [],
      activeBlamedConceptIds: [],
      errorBanner: null,
    }));
  },

  sendTeaching: async (rawText) => {
    const text = rawText.trim();
    const active = get().sessions.find((s) => s.id === get().activeSessionId);
    if (!text || !active || get().isTeaching) return;

    set({ isTeaching: true, errorBanner: null, draftTeachingText: '' });
    try {
      const engine = new ApprenticeEngine(buildClient(get().settings));
      const res = await engine.teach(active.brain, text);
      const updated: StudySession = {
        ...active,
        brain: res.brain,
        lastEmotion: res.apprenticeReply.emotion,
        updatedAt: Date.now(),
      };
      await db.sessions.put(updated);

      // Clear blamed highlights for rules that were removed/corrected
      const survivingRuleIds = new Set(updated.brain.rules.map((r) => r.id));
      set((state) => ({
        sessions: [updated, ...state.sessions.filter((s) => s.id !== updated.id)],
        activeBlamedRuleIds: state.activeBlamedRuleIds.filter((id) => survivingRuleIds.has(id)),
        highlightedMessageId: null,
      }));
    } catch (err) {
      set({
        draftTeachingText: text,
        errorBanner: `授课请求失败：${err instanceof Error ? err.message : String(err)}`,
      });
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
      const res = await engine.takeExam(active.brain, question);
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
  },

  testConnection: async ({ baseUrl, apiKey, model }) => {
    try {
      const client = new OpenAICompatibleClient({
        baseUrl,
        apiKey,
        model,
        temperature: 0,
      });
      const pingSchema = z.object({ ok: z.boolean() });
      await client.completeJson(
        [
          { role: 'system', content: '只返回 JSON: {"ok": true}' },
          { role: 'user', content: 'ping' },
        ],
        pingSchema,
        { maxRetries: 0 }
      );
      return { ok: true, message: `连接成功！模型 ${model} 可正常输出结构化 JSON。` };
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
    const now = Date.now();
    const id = `sess_imp_${now}`;
    const imported: StudySession = {
      id,
      title: candidate.title || validBrain.subject,
      presetId: candidate.presetId ?? null,
      brain: { ...validBrain, id },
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
    return imported;
  },
}));
