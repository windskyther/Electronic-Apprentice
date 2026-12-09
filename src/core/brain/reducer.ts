import type {
  ApprenticeBrain,
  BrainExtractionPatch,
  ConceptNode,
  ExamDiagnosis,
  KnowledgeGap,
  LearnedRule,
  TeachingMessage,
} from './schema.js';

function normalizeLabel(label: string): string {
  return label.trim().toLowerCase().replace(/\s+/g, ' ');
}

function dedupeStrings(items: string[]): string[] {
  return Array.from(new Set(items.filter(Boolean)));
}

function nextId(prefix: string, existingIds: string[]): string {
  let max = 0;
  for (const id of existingIds) {
    const match = new RegExp(`^${prefix}(\\d+)$`).exec(id);
    if (match) {
      const n = Number(match[1]);
      if (n > max) max = n;
    }
  }
  return `${prefix}${max + 1}`;
}

export function createEmptyBrain(
  subject: string,
  apprenticeName = '小悟',
  id?: string
): ApprenticeBrain {
  return {
    id: id ?? `brain_${Date.now()}`,
    subject: subject.trim(),
    apprenticeName: apprenticeName.trim() || '小悟',
    concepts: [],
    rules: [],
    gaps: [],
    messages: [],
    masteryScore: 0,
    version: 0,
  };
}

export function appendMessage(
  brain: ApprenticeBrain,
  role: 'student' | 'apprentice',
  content: string,
  timestamp = Date.now()
): { brain: ApprenticeBrain; message: TeachingMessage } {
  const message: TeachingMessage = {
    id: nextId('m', brain.messages.map((m) => m.id)),
    role,
    content: content.trim(),
    timestamp,
  };
  return {
    message,
    brain: {
      ...brain,
      messages: [...brain.messages, message],
    },
  };
}

export function applyExtractionPatch(
  brain: ApprenticeBrain,
  patch: BrainExtractionPatch,
  sourceMessageId: string,
  now = Date.now()
): ApprenticeBrain {
  const concepts: ConceptNode[] = brain.concepts.map((c) => ({
    ...c,
    sourceMessageIds: [...c.sourceMessageIds],
  }));

  const labelToConceptId = new Map<string, string>();
  for (const c of concepts) {
    labelToConceptId.set(normalizeLabel(c.label), c.id);
  }

  for (const incoming of patch.upsertConcepts) {
    const norm = normalizeLabel(incoming.label);
    const existingIndex = concepts.findIndex(
      (c) => (incoming.id && c.id === incoming.id) || normalizeLabel(c.label) === norm
    );

    if (existingIndex >= 0) {
      const prev = concepts[existingIndex];
      concepts[existingIndex] = {
        ...prev,
        label: incoming.label.trim(),
        understanding: incoming.understanding.trim(),
        confidence: incoming.confidence,
        status: incoming.status,
        sourceMessageIds: dedupeStrings([...prev.sourceMessageIds, sourceMessageId]),
        updatedAt: now,
      };
      labelToConceptId.set(norm, prev.id);
    } else {
      const id =
        incoming.id && !concepts.some((c) => c.id === incoming.id)
          ? incoming.id
          : nextId('c', concepts.map((c) => c.id));
      concepts.push({
        id,
        label: incoming.label.trim(),
        understanding: incoming.understanding.trim(),
        confidence: incoming.confidence,
        status: incoming.status,
        sourceMessageIds: [sourceMessageId],
        updatedAt: now,
      });
      labelToConceptId.set(norm, id);
    }
  }

  const removeRuleSet = new Set(patch.removeRuleIds);
  const allKnownRuleIds = [...brain.rules.map((r) => r.id), ...patch.removeRuleIds];
  const rules: LearnedRule[] = brain.rules
    .filter((r) => !removeRuleSet.has(r.id))
    .map((r) => ({
      ...r,
      relatedConceptIds: [...r.relatedConceptIds],
      sourceMessageIds: [...r.sourceMessageIds],
    }));

  for (const incoming of patch.upsertRules) {
    const relatedConceptIds = dedupeStrings(
      incoming.relatedConceptLabels
        .map((lbl) => labelToConceptId.get(normalizeLabel(lbl)))
        .filter((id): id is string => Boolean(id))
    );

    const existingIndex = rules.findIndex(
      (r) =>
        (incoming.id && r.id === incoming.id) ||
        normalizeLabel(r.statement) === normalizeLabel(incoming.statement)
    );

    if (existingIndex >= 0) {
      const prev = rules[existingIndex];
      rules[existingIndex] = {
        ...prev,
        statement: incoming.statement.trim(),
        condition: incoming.condition.trim() || prev.condition,
        relatedConceptIds: dedupeStrings([...prev.relatedConceptIds, ...relatedConceptIds]),
        sourceMessageIds: dedupeStrings([...prev.sourceMessageIds, sourceMessageId]),
        updatedAt: now,
      };
    } else {
      const id =
        incoming.id && !allKnownRuleIds.includes(incoming.id)
          ? incoming.id
          : nextId('r', [...allKnownRuleIds, ...rules.map((r) => r.id)]);
      allKnownRuleIds.push(id);
      rules.push({
        id,
        statement: incoming.statement.trim(),
        condition: incoming.condition.trim() || '未说明适用边界',
        relatedConceptIds,
        sourceMessageIds: [sourceMessageId],
        updatedAt: now,
      });
    }
  }

  const resolveGapSet = new Set(patch.resolveGapIds);
  const gaps: KnowledgeGap[] = brain.gaps.map((g) => ({
    ...g,
    resolved: g.resolved || resolveGapSet.has(g.id),
    relatedConceptIds: [...g.relatedConceptIds],
  }));

  for (const incoming of patch.upsertGaps) {
    const relatedConceptIds = dedupeStrings(
      incoming.relatedConceptLabels
        .map((lbl) => labelToConceptId.get(normalizeLabel(lbl)))
        .filter((id): id is string => Boolean(id))
    );
    const existingIndex = gaps.findIndex(
      (g) =>
        (incoming.id && g.id === incoming.id) ||
        normalizeLabel(g.question) === normalizeLabel(incoming.question)
    );
    if (existingIndex >= 0) {
      gaps[existingIndex] = {
        ...gaps[existingIndex],
        question: incoming.question.trim(),
        relatedConceptIds: dedupeStrings([
          ...gaps[existingIndex].relatedConceptIds,
          ...relatedConceptIds,
        ]),
        resolved: false,
      };
    } else {
      const id =
        incoming.id && !gaps.some((g) => g.id === incoming.id)
          ? incoming.id
          : nextId('g', gaps.map((g) => g.id));
      gaps.push({
        id,
        question: incoming.question.trim(),
        relatedConceptIds,
        resolved: false,
      });
    }
  }

  return {
    ...brain,
    concepts,
    rules,
    gaps,
    version: brain.version + 1,
  };
}

export function applyExamDiagnosis(
  brain: ApprenticeBrain,
  diagnosis: ExamDiagnosis,
  usedConceptIds: string[] = [],
  now = Date.now()
): ApprenticeBrain {
  const blamedConceptSet = new Set(diagnosis.blamedConceptIds);
  const blamedRuleSet = new Set(diagnosis.blamedRuleIds);
  const usedConceptSet = new Set(usedConceptIds);

  // Also flag concepts linked to blamed rules
  for (const rule of brain.rules) {
    if (blamedRuleSet.has(rule.id)) {
      for (const cid of rule.relatedConceptIds) {
        blamedConceptSet.add(cid);
      }
    }
  }

  const concepts = brain.concepts.map((c) => {
    if (!diagnosis.isCorrect && blamedConceptSet.has(c.id)) {
      return {
        ...c,
        status: 'flawed' as const,
        confidence: Math.min(c.confidence, 0.35),
        updatedAt: now,
      };
    }
    if (diagnosis.isCorrect && usedConceptSet.has(c.id)) {
      return {
        ...c,
        status: 'solid' as const,
        confidence: Math.max(c.confidence, 0.85),
        updatedAt: now,
      };
    }
    return c;
  });

  const masteryScore = Math.round(brain.masteryScore * 0.4 + diagnosis.score * 0.6);

  return {
    ...brain,
    concepts,
    masteryScore,
    version: brain.version + 1,
  };
}

/**
 * Isolated snapshot of the apprentice's brain for Exam Mode.
 * Deliberately strips conversation history & external context to prevent pre-trained leakage.
 */
export interface IsolatedExamBrainView {
  subject: string;
  apprenticeName: string;
  concepts: Array<{
    id: string;
    label: string;
    understanding: string;
    status: string;
  }>;
  rules: Array<{
    id: string;
    statement: string;
    condition: string;
    relatedConceptIds: string[];
  }>;
  unresolvedGaps: Array<{
    id: string;
    question: string;
  }>;
}

export function serializeBrainForExam(brain: ApprenticeBrain): IsolatedExamBrainView {
  return {
    subject: brain.subject,
    apprenticeName: brain.apprenticeName,
    concepts: brain.concepts.map((c) => ({
      id: c.id,
      label: c.label,
      understanding: c.understanding,
      status: c.status,
    })),
    rules: brain.rules.map((r) => ({
      id: r.id,
      statement: r.statement,
      condition: r.condition,
      relatedConceptIds: r.relatedConceptIds,
    })),
    unresolvedGaps: brain.gaps
      .filter((g) => !g.resolved)
      .map((g) => ({
        id: g.id,
        question: g.question,
      })),
  };
}

export interface TracedOrigin {
  blamedRules: LearnedRule[];
  blamedConcepts: ConceptNode[];
  sourceMessages: TeachingMessage[];
}

/**
 * Deterministically maps blamed rule/concept IDs back to the exact student messages
 * that originally introduced or modified them.
 */
export function traceRuleOrigins(
  brain: ApprenticeBrain,
  blamedRuleIds: string[],
  blamedConceptIds: string[]
): TracedOrigin {
  const ruleSet = new Set(blamedRuleIds);
  const conceptSet = new Set(blamedConceptIds);

  const blamedRules = brain.rules.filter((r) => ruleSet.has(r.id));
  for (const rule of blamedRules) {
    for (const cid of rule.relatedConceptIds) {
      conceptSet.add(cid);
    }
  }
  const blamedConcepts = brain.concepts.filter((c) => conceptSet.has(c.id));

  const msgIds = new Set<string>();
  for (const r of blamedRules) {
    for (const mid of r.sourceMessageIds) msgIds.add(mid);
  }
  for (const c of blamedConcepts) {
    for (const mid of c.sourceMessageIds) msgIds.add(mid);
  }

  const sourceMessages = brain.messages.filter((m) => msgIds.has(m.id));
  return {
    blamedRules,
    blamedConcepts,
    sourceMessages,
  };
}
