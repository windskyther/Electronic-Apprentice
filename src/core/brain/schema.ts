import { z } from 'zod';

export const NodeStatusSchema = z.enum(['vague', 'flawed', 'solid']);
export type NodeStatus = z.infer<typeof NodeStatusSchema>;

export const ApprenticeEmotionSchema = z.enum([
  'curious',
  'confused',
  'taking_notes',
  'aha',
  'confident',
  'unsure',
  'stuck',
]);
export type ApprenticeEmotion = z.infer<typeof ApprenticeEmotionSchema>;

export const ConceptNodeSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  understanding: z.string().min(1),
  confidence: z.number().min(0).max(1),
  status: NodeStatusSchema,
  sourceMessageIds: z.array(z.string()).default([]),
  updatedAt: z.number().int().nonnegative(),
});
export type ConceptNode = z.infer<typeof ConceptNodeSchema>;

export const LearnedRuleSchema = z.object({
  id: z.string().min(1),
  statement: z.string().min(1),
  condition: z.string().default('未说明适用边界'),
  relatedConceptIds: z.array(z.string()).default([]),
  sourceMessageIds: z.array(z.string()).default([]),
  updatedAt: z.number().int().nonnegative(),
});
export type LearnedRule = z.infer<typeof LearnedRuleSchema>;

export const KnowledgeGapSchema = z.object({
  id: z.string().min(1),
  question: z.string().min(1),
  relatedConceptIds: z.array(z.string()).default([]),
  resolved: z.boolean().default(false),
});
export type KnowledgeGap = z.infer<typeof KnowledgeGapSchema>;

export const TeachingMessageSchema = z.object({
  id: z.string().min(1),
  role: z.enum(['student', 'apprentice']),
  content: z.string().min(1),
  timestamp: z.number().int().nonnegative(),
});
export type TeachingMessage = z.infer<typeof TeachingMessageSchema>;

export const ApprenticeBrainSchema = z.object({
  id: z.string().min(1),
  subject: z.string().min(1),
  apprenticeName: z.string().min(1).default('小悟'),
  concepts: z.array(ConceptNodeSchema).default([]),
  rules: z.array(LearnedRuleSchema).default([]),
  gaps: z.array(KnowledgeGapSchema).default([]),
  messages: z.array(TeachingMessageSchema).default([]),
  masteryScore: z.number().min(0).max(100).default(0),
  version: z.number().int().nonnegative().default(0),
});
export type ApprenticeBrain = z.infer<typeof ApprenticeBrainSchema>;

// --- Structured LLM Output Schemas ---

export const BrainExtractionPatchSchema = z.object({
  upsertConcepts: z
    .array(
      z.object({
        id: z.string().min(1).optional(),
        label: z.string().min(1),
        understanding: z.string().min(1),
        confidence: z.number().min(0).max(1).default(0.5),
        status: NodeStatusSchema.default('vague'),
      })
    )
    .default([]),
  upsertRules: z
    .array(
      z.object({
        id: z.string().min(1).optional(),
        statement: z.string().min(1),
        condition: z.string().default('未说明适用边界'),
        relatedConceptLabels: z.array(z.string()).default([]),
      })
    )
    .default([]),
  removeRuleIds: z.array(z.string()).default([]),
  upsertGaps: z
    .array(
      z.object({
        id: z.string().min(1).optional(),
        question: z.string().min(1),
        relatedConceptLabels: z.array(z.string()).default([]),
      })
    )
    .default([]),
  resolveGapIds: z.array(z.string()).default([]),
  extractionNotes: z.string().default(''),
});
export type BrainExtractionPatch = z.infer<typeof BrainExtractionPatchSchema>;

export const ApprenticeChatReplySchema = z.object({
  reply: z.string().min(1),
  emotion: z.enum(['curious', 'confused', 'taking_notes', 'aha', 'confident']).default('curious'),
  focusedGapId: z.string().nullable().default(null),
});
export type ApprenticeChatReply = z.infer<typeof ApprenticeChatReplySchema>;

export const ExamReasoningStepSchema = z.object({
  step: z.string().min(1),
  usedRuleIds: z.array(z.string()).default([]),
  usedConceptIds: z.array(z.string()).default([]),
  isGuess: z.boolean().default(false),
});
export type ExamReasoningStep = z.infer<typeof ExamReasoningStepSchema>;

export const ApprenticeExamAnswerSchema = z.object({
  canAnswer: z.boolean(),
  missingKnowledge: z.string().nullable().default(null),
  thoughtSteps: z.array(ExamReasoningStepSchema).default([]),
  finalAnswer: z.string().min(1),
  confidence: z.number().min(0).max(1).default(0.5),
  emotion: z.enum(['confident', 'unsure', 'stuck']).default('unsure'),
});
export type ApprenticeExamAnswer = z.infer<typeof ApprenticeExamAnswerSchema>;

export const ExamQuestionSchema = z.object({
  id: z.string().min(1),
  prompt: z.string().min(1),
  referenceAnswer: z.string().min(1),
  keyPoints: z.array(z.string()).default([]),
  targetMisconception: z.string().default(''),
});
export type ExamQuestion = z.infer<typeof ExamQuestionSchema>;

export const GeneratedQuestionListSchema = z.object({
  questions: z.array(ExamQuestionSchema).min(1),
});
export type GeneratedQuestionList = z.infer<typeof GeneratedQuestionListSchema>;

export const ExamDiagnosisSchema = z.object({
  isCorrect: z.boolean(),
  score: z.number().min(0).max(100),
  verdict: z.string().min(1),
  misconceptionSummary: z.string().nullable().default(null),
  blamedRuleIds: z.array(z.string()).default([]),
  blamedConceptIds: z.array(z.string()).default([]),
  suggestedTeachingHint: z.string().min(1),
});
export type ExamDiagnosis = z.infer<typeof ExamDiagnosisSchema>;
