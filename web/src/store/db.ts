import Dexie, { type EntityTable } from 'dexie';
import type {
  ApprenticeBrain,
  ApprenticeEmotion,
  ApprenticeExamAnswer,
  ExamDiagnosis,
  ExamQuestion,
  GroundednessReport,
  ReferenceDocument,
  SessionMode,
  TracedOrigin,
} from '@core/index.js';

export interface ExamRecord {
  id: string;
  question: ExamQuestion;
  answer: ApprenticeExamAnswer;
  groundedness: GroundednessReport;
  retriesUsed: number;
  diagnosis: ExamDiagnosis;
  tracedOrigins: TracedOrigin;
  timestamp: number;
}

export interface StudySession {
  id: string;
  title: string;
  mode?: SessionMode;
  presetId: string | null;
  brain: ApprenticeBrain;
  questions: ExamQuestion[];
  examHistory: ExamRecord[];
  lastEmotion: ApprenticeEmotion;
  createdAt: number;
  updatedAt: number;
}

export type AppLanguage = 'zh' | 'en';

export interface AppSettings {
  id: 'default';
  language: AppLanguage;
  mode: 'demo' | 'live';
  baseUrl: string;
  apiKey: string;
  model: string;
  temperature: number;
}

export const DEFAULT_SETTINGS: AppSettings = {
  id: 'default',
  language: 'zh',
  mode: 'live',
  baseUrl: 'https://api.deepseek.com/v1',
  apiKey: '',
  model: 'deepseek-chat',
  temperature: 0.2,
};

class ApprenticeDatabase extends Dexie {
  sessions!: EntityTable<StudySession, 'id'>;
  settings!: EntityTable<AppSettings, 'id'>;
  documents!: EntityTable<ReferenceDocument, 'id'>;

  constructor() {
    super('ElectronicApprenticeDB');
    this.version(1).stores({
      sessions: 'id, updatedAt, presetId',
      settings: 'id',
    });
    this.version(2).stores({
      sessions: 'id, updatedAt, presetId',
      settings: 'id',
      documents: 'id, sessionId, createdAt',
    });
  }
}

export const db = new ApprenticeDatabase();
