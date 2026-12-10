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
  minScore?: number;
}

const ENGLISH_STOPWORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'into', 'about', 'what', 'when',
  'where', 'which', 'who', 'whom', 'whose', 'why', 'how', 'can', 'could', 'would', 'should',
  'please', 'help', 'explain', 'tell', 'give', 'show', 'make', 'does', 'did', 'are', 'was',
  'were', 'been', 'being', 'have', 'has', 'had', 'not', 'but', 'you', 'your', 'our', 'their',
  'question', 'problem', 'course', 'note', 'notes', 'file', 'document', 'study',
]);

const CJK_STOP_BIGRAMS = new Set([
  '什么', '怎么', '如何', '为什么', '请问', '帮我', '一下', '一个', '这个', '那个', '问题',
  '关于', '可以', '能否', '知道', '理解', '讲解', '解释', '介绍', '告诉', '感觉', '好像',
  '就是', '不是', '没有', '但是', '如果', '因为', '所以', '以及', '或者', '自己', '我们',
  '你们', '他们', '这里', '那里', '时候', '方面', '情况', '内容', '资料', '文档', '课程',
  '学习', '笔记', '题目', '答案', '思路', '步骤', '方法', '原理', '概念', '知识', '区别',
  '关系', '意思', '作用', '特点', '例子', '简单', '详细', '具体', '主要', '基本', '常见',
  '一下', '一些', '一点', '哪些', '多少', '是否', '需要', '应该', '应该', '如何', '怎样',
]);

const CJK_PARTICLE_EDGE = /^[的了呢吗吧啊呀哦嗯么是在有和与对把被给让请帮我你他它这那什怎为哪啥]|[的了呢吗吧啊呀哦嗯么是在有和与对把被给让请帮我你他它这那什怎为哪啥]$/;

function isMeaningfulQueryToken(tok: string): boolean {
  if (!tok) return false;
  if (/^[a-z0-9_]+$/.test(tok)) {
    return tok.length >= 2 && !ENGLISH_STOPWORDS.has(tok);
  }
  if (tok.length === 1) return false;
  if (CJK_STOP_BIGRAMS.has(tok)) return false;
  if (CJK_PARTICLE_EDGE.test(tok)) return false;
  return true;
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
  titleTokens: Set<string>;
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
    raw: Omit<IndexedEntry, 'tokens' | 'titleTokens'>,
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
    const titleTokens = new Set(tokenizeForSearch(`${raw.title} ${raw.location}`));
    entries.push({ ...raw, tokens: tf, titleTokens });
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

  const queryTokens = Array.from(
    new Set(tokenizeForSearch(cleanQuery).filter(isMeaningfulQueryToken))
  ).slice(0, 64);
  if (queryTokens.length === 0) return [];

  const minScore = options.minScore ?? 0.85;
  const totalEntries = entries.length;
  const matches: KnowledgeMatch[] = [];

  for (const entry of entries) {
    let score = 0;
    let matchedTokens = 0;
    let strongTokenHits = 0;

    for (const qt of queryTokens) {
      const count = entry.tokens.get(qt) ?? 0;
      if (count > 0) {
        matchedTokens += 1;
        const df = docFreq.get(qt) ?? 1;
        const idf = Math.log((totalEntries + 1) / (df + 0.5)) + 1;
        const lenBoost = qt.length >= 3 ? 1.35 : 1;
        const titleBoost = entry.titleTokens.has(qt) ? 1.4 : 1;
        if (entry.titleTokens.has(qt) || qt.length >= 4) {
          strongTokenHits += 1;
        }
        score += (1 + Math.log(count)) * idf * lenBoost * titleBoost;
      }
    }

    if (score <= 0) continue;

    // Require >= 2 meaningful token hits on multi-token queries unless a high-specificity/title term matched
    const minHitsRequired = queryTokens.length >= 3 && strongTokenHits === 0 ? 2 : 1;
    if (matchedTokens < minHitsRequired) continue;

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

    if (normalizedScore >= minScore) {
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
