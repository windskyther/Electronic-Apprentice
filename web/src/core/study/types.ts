export type CourseCategory = 'stem' | 'language' | 'humanities' | 'general';

export interface Course {
  id: string;
  name: string;
  code?: string;
  category: CourseCategory;
  accentColor: string;
  description: string;
  createdAt: number;
  updatedAt: number;
}

export type HelpLevel = 'L1' | 'L2' | 'L3';

export type AnnotationKind = 'note' | 'term' | 'formula' | 'question';

export interface StudyAnnotation {
  id: string;
  courseId: string;
  documentId?: string;
  documentName?: string;
  location: string;
  quote: string;
  translation?: string;
  explanation?: string;
  note: string;
  kind: AnnotationKind;
  isTerm: boolean;
  helpLevel?: HelpLevel;
  createdAt: number;
  updatedAt: number;
}

export type CaptureKind = 'board_photo' | 'problem_photo' | 'audio' | 'sketch' | 'quick_note';

export interface UncertainSpanItem {
  snippet: string;
  reason: string;
  suggestion?: string;
}

export interface StudyCapture {
  id: string;
  courseId: string;
  kind: CaptureKind;
  title: string;
  mediaDataUrl?: string;
  rawText: string;
  extractedMarkdown: string;
  uncertainSpans: string[];
  uncertainDetails?: UncertainSpanItem[];
  verified: boolean;
  linkedDocLocation?: string;
  createdAt: number;
  updatedAt: number;
}

export type ReviewSourceType = 'brain_flaw' | 'gap' | 'annotation' | 'capture';

export interface ReviewCard {
  id: string;
  courseId: string;
  sourceType: ReviewSourceType;
  sourceId: string;
  frontPrompt: string;
  backReference: string;
  sourceLocation?: string;
  nextReviewAt: number;
  intervalDays: number;
  easeFactor: number;
  repetitions: number;
  createdAt: number;
  updatedAt: number;
}

export type ArtifactKind = 'review_guide' | 'mistake_book' | 'report_draft';

export interface ArtifactCitation {
  label: string;
  sourceType: 'document' | 'annotation' | 'capture' | 'session';
  sourceId: string;
  location?: string;
}

export interface StudyArtifact {
  id: string;
  courseId: string;
  kind: ArtifactKind;
  title: string;
  contentMarkdown: string;
  citations: ArtifactCitation[];
  createdAt: number;
  updatedAt: number;
}

export type KnowledgeMatchSource =
  | 'document'
  | 'annotation'
  | 'capture'
  | 'brain_concept'
  | 'brain_rule';

export interface KnowledgeMatch {
  id: string;
  courseId: string;
  courseName: string;
  sourceType: KnowledgeMatchSource;
  sourceId: string;
  documentId?: string;
  sessionId?: string;
  title: string;
  location: string;
  snippet: string;
  score: number;
  isCrossCourse: boolean;
  status?: 'solid' | 'vague' | 'flawed';
}

export type ConnectionTargetType = 'document' | 'session' | 'capture';

export interface StudyConnection {
  id: string;
  sourceCourseId: string;
  sourceDocumentId: string;
  targetType: ConnectionTargetType;
  targetCourseId: string;
  targetId: string;
  targetTitle: string;
  targetLocation?: string;
  note?: string;
  createdAt: number;
}
