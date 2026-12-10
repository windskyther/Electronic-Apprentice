import type { ApprenticeBrain } from '../brain/schema.js';
import { tokenizeForSearch, type ReferenceDocument } from '../documents/chunker.js';
import type {
  Course,
  KnowledgeMatch,
  KnowledgeMatchSource,
  StudyAnnotation,
  StudyCapture,
} from './types.js';

export interface KnowledgeSearchSessionInput {
  id: string;
  courseId?: string;
  title: string;
  brain: ApprenticeBrain;
}

export interface KnowledgeSearchPool {
  courses: Course[];
  documents: ReferenceDocument[];
  annotations: StudyAnnotation[];
  captures: StudyCapture[];
  sessions: KnowledgeSearchSessionInput[];
}

export interface KnowledgeSearchOptions {
  currentCourseId?: string;
  excludeDocumentId?: string;
  onlyCourseId?: string;
  topK?: number;
}

interface IndexedEntry {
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
  status?: 'solid' | 'vague' | 'flawed';
  tokens: Map<string, number>;
}

/**
 * Zero-backend, bilingual IDF-weighted search across all courses:
 * documents, annotations/terms, captures, and Electronic Apprentice brain nodes.
 */
export function searchKnowledgeBase(
  query: string,
  pool: KnowledgeSearchPool,
  options: KnowledgeSearchOptions = {}
): KnowledgeMatch[] {
  const cleanQuery = query.trim();
  if (!cleanQuery) return [];

  const topK = options.topK ?? 8;
  const courseNameById = new Map(pool.courses.map((c) => [c.id, c.name]));
  const resolveCourseName = (courseId: string) => courseNameById.get(courseId) ?? '通用学习空间';

  const entries: IndexedEntry[] = [];
  const docFreq = new Map<string, number>();

  const pushEntry = (
    raw: Omit<IndexedEntry, 'tokens'>,
    searchableText: string
  ) => {
    if (options.onlyCourseId && raw.courseId !== options.onlyCourseId) return;
    if (options.excludeDocumentId && raw.documentId === options.excludeDocumentId) return;

    const toks = tokenizeForSearch(searchableText);
    if (toks.length === 0) return;

    const tf = new Map<string, number>();
    for (const tok of toks) {
      tf.set(tok, (tf.get(tok) ?? 0) + 1);
    }
    for (const uniq of tf.keys()) {
      docFreq.set(uniq, (docFreq.get(uniq) ?? 0) + 1);
    }
    entries.push({ ...raw, tokens: tf });
  };

  for (const doc of pool.documents) {
    const courseId = doc.courseId ?? 'default';
    for (const chunk of doc.chunks) {
      pushEntry(
        {
          id: `doc_${chunk.id}`,
          courseId,
          courseName: resolveCourseName(courseId),
          sourceType: 'document',
          sourceId: doc.id,
          documentId: doc.id,
          title: doc.fileName,
          location: chunk.location,
          snippet: chunk.text.slice(0, 220),
        },
        `${doc.fileName} ${chunk.location} ${chunk.text}`
      );
    }
  }

  for (const ann of pool.annotations) {
    pushEntry(
      {
        id: `ann_${ann.id}`,
        courseId: ann.courseId,
        courseName: resolveCourseName(ann.courseId),
        sourceType: 'annotation',
        sourceId: ann.id,
        documentId: ann.documentId,
        title: ann.isTerm ? `术语 · ${ann.quote.slice(0, 28)}` : ann.documentName || '阅读批注',
        location: ann.location,
        snippet: `${ann.quote}${ann.translation ? ` — ${ann.translation}` : ''}${ann.note ? `｜${ann.note}` : ''}`.slice(
          0,
          220
        ),
      },
      `${ann.quote} ${ann.translation ?? ''} ${ann.explanation ?? ''} ${ann.note}`
    );
  }

  for (const cap of pool.captures) {
    pushEntry(
      {
        id: `cap_${cap.id}`,
        courseId: cap.courseId,
        courseName: resolveCourseName(cap.courseId),
        sourceType: 'capture',
        sourceId: cap.id,
        title: cap.title,
        location: cap.linkedDocLocation || '课堂随手采',
        snippet: (cap.extractedMarkdown || cap.rawText).slice(0, 220),
      },
      `${cap.title} ${cap.extractedMarkdown} ${cap.rawText}`
    );
  }

  for (const sess of pool.sessions) {
    const courseId = sess.courseId ?? 'default';
    for (const c of sess.brain.concepts) {
      pushEntry(
        {
          id: `concept_${sess.id}_${c.id}`,
          courseId,
          courseName: resolveCourseName(courseId),
          sourceType: 'brain_concept',
          sourceId: c.id,
          sessionId: sess.id,
          title: `电子学生概念 · ${c.label}`,
          location: sess.title,
          snippet: c.understanding.slice(0, 220),
          status: c.status,
        },
        `${sess.title} ${c.label} ${c.understanding}`
      );
    }
    for (const r of sess.brain.rules) {
      pushEntry(
        {
          id: `rule_${sess.id}_${r.id}`,
          courseId,
          courseName: resolveCourseName(courseId),
          sourceType: 'brain_rule',
          sourceId: r.id,
          sessionId: sess.id,
          title: `电子学生规则 · ${sess.title}`,
          location: r.condition || '适用边界',
          snippet: `${r.statement}（条件：${r.condition}）`.slice(0, 220),
        },
        `${sess.title} ${r.statement} ${r.condition}`
      );
    }
  }

  if (entries.length === 0) return [];

  const queryTokens = Array.from(new Set(tokenizeForSearch(cleanQuery))).slice(0, 64);
  if (queryTokens.length === 0) return [];

  const totalEntries = entries.length;
  const matches: KnowledgeMatch[] = [];

  for (const entry of entries) {
    let score = 0;
    let matchedTokens = 0;

    for (const qt of queryTokens) {
      const count = entry.tokens.get(qt) ?? 0;
      if (count > 0) {
        matchedTokens += 1;
        const df = docFreq.get(qt) ?? 1;
        const idf = Math.log((totalEntries + 1) / (df + 0.5)) + 1;
        const lenBoost = qt.length >= 3 ? 1.35 : 1;
        score += (1 + Math.log(count)) * idf * lenBoost;
      }
    }

    if (score <= 0) continue;

    // Slight bonus for curated user annotations and apprentice brain reflections
    const sourceBoost =
      entry.sourceType === 'annotation'
        ? 1.15
        : entry.sourceType === 'brain_concept' || entry.sourceType === 'brain_rule'
          ? 1.1
          : 1;

    const isCrossCourse = Boolean(
      options.currentCourseId && entry.courseId !== options.currentCourseId
    );
    const normalizedScore = Number(((score * sourceBoost) / Math.sqrt(queryTokens.length)).toFixed(3));

    if (matchedTokens >= 1 && normalizedScore > 0.35) {
      matches.push({
        id: entry.id,
        courseId: entry.courseId,
        courseName: entry.courseName,
        sourceType: entry.sourceType,
        sourceId: entry.sourceId,
        documentId: entry.documentId,
        sessionId: entry.sessionId,
        title: entry.title,
        location: entry.location,
        snippet: entry.snippet,
        score: normalizedScore,
        isCrossCourse,
        status: entry.status,
      });
    }
  }

  matches.sort((a, b) => b.score - a.score);

  // Deduplicate closely overlapping chunks from the same document/location
  const seen = new Set<string>();
  const deduped: KnowledgeMatch[] = [];
  for (const m of matches) {
    const key = `${m.sourceType}:${m.sourceId}:${m.location}`;
    if (seen.has(key)) continue;
    seen.add(key);
    deduped.push(m);
    if (deduped.length >= topK) break;
  }

  return deduped;
}

/**
 * Surfaces related knowledge from BOTH prior courses and other notes/brain nodes
 * for whatever page or excerpt the student is currently reading.
 */
export function findCrossCourseConnections(
  currentCourseId: string,
  currentDocumentId: string | undefined,
  contextText: string,
  pool: KnowledgeSearchPool,
  topK = 5
): KnowledgeMatch[] {
  const all = searchKnowledgeBase(contextText.slice(0, 900), pool, {
    currentCourseId,
    excludeDocumentId: currentDocumentId,
    topK: topK * 2,
  });

  // Prioritize cross-course bridges and apprentice brain memories while keeping top same-course links
  const cross = all.filter((m) => m.isCrossCourse);
  const same = all.filter((m) => !m.isCrossCourse);

  const merged: KnowledgeMatch[] = [];
  let ci = 0;
  let si = 0;
  while (merged.length < topK && (ci < cross.length || si < same.length)) {
    if (ci < cross.length) merged.push(cross[ci++]);
    if (merged.length < topK && si < same.length) merged.push(same[si++]);
  }
  return merged;
}
