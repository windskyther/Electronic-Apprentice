import type { IsolatedExamBrainView } from './reducer.js';
import type { ApprenticeExamAnswer } from './schema.js';

export type LeakageViolationCode =
  | 'EMPTY_BRAIN_ANSWER'
  | 'INVALID_RULE_ID'
  | 'INVALID_CONCEPT_ID'
  | 'UNGROUNDED_STEP';

export interface LeakageViolation {
  code: LeakageViolationCode;
  stepIndex?: number;
  detail: string;
}

export interface GroundednessReport {
  isGrounded: boolean;
  groundednessScore: number; // 0..1
  violations: LeakageViolation[];
  citedRuleIds: string[];
  citedConceptIds: string[];
}

/**
 * Deterministic code-level verifier for Grounded CoT.
 * Inspects whether every non-guess reasoning step in the apprentice's exam answer
 * strictly cites valid rule/concept IDs from the isolated Brain JSON.
 */
export function verifyExamGroundedness(
  brain: IsolatedExamBrainView,
  answer: ApprenticeExamAnswer
): GroundednessReport {
  const validRuleIds = new Set(brain.rules.map((r) => r.id));
  const validConceptIds = new Set(brain.concepts.map((c) => c.id));
  const violations: LeakageViolation[] = [];
  const citedRuleIds = new Set<string>();
  const citedConceptIds = new Set<string>();

  const brainIsEmpty = validRuleIds.size === 0 && validConceptIds.size === 0;
  if (brainIsEmpty && answer.canAnswer) {
    const allStepsGuess =
      answer.thoughtSteps.length > 0 && answer.thoughtSteps.every((s) => s.isGuess);
    if (!allStepsGuess) {
      violations.push({
        code: 'EMPTY_BRAIN_ANSWER',
        detail: '徒弟大脑为空，但模型声称可以作答且存在非猜测推理步骤（疑似泄露预训练知识）。',
      });
    }
  }

  let totalEvaluatedSteps = 0;
  let groundedSteps = 0;

  answer.thoughtSteps.forEach((step, idx) => {
    let stepHasViolation = false;

    for (const rid of step.usedRuleIds) {
      if (!validRuleIds.has(rid)) {
        stepHasViolation = true;
        violations.push({
          code: 'INVALID_RULE_ID',
          stepIndex: idx,
          detail: `第 ${idx + 1} 步引用了不存在的规则 ID "${rid}"。`,
        });
      } else {
        citedRuleIds.add(rid);
      }
    }

    for (const cid of step.usedConceptIds) {
      if (!validConceptIds.has(cid)) {
        stepHasViolation = true;
        violations.push({
          code: 'INVALID_CONCEPT_ID',
          stepIndex: idx,
          detail: `第 ${idx + 1} 步引用了不存在的概念 ID "${cid}"。`,
        });
      } else {
        citedConceptIds.add(cid);
      }
    }

    if (!step.isGuess) {
      totalEvaluatedSteps += 1;
      const hasValidCitation =
        step.usedRuleIds.some((rid) => validRuleIds.has(rid)) ||
        step.usedConceptIds.some((cid) => validConceptIds.has(cid));

      if (!hasValidCitation) {
        stepHasViolation = true;
        violations.push({
          code: 'UNGROUNDED_STEP',
          stepIndex: idx,
          detail: `第 ${idx + 1} 步是非猜测推理，但未引用任何有效的脑内规则或概念 ID。`,
        });
      } else if (!stepHasViolation) {
        groundedSteps += 1;
      }
    }
  });

  const groundednessScore =
    violations.length === 0
      ? 1
      : totalEvaluatedSteps === 0
        ? 0
        : Number((groundedSteps / totalEvaluatedSteps).toFixed(2));

  return {
    isGrounded: violations.length === 0,
    groundednessScore,
    violations,
    citedRuleIds: Array.from(citedRuleIds),
    citedConceptIds: Array.from(citedConceptIds),
  };
}

export function formatViolationFeedback(report: GroundednessReport): string {
  return [
    '你上一次作答违反了「严格受限大脑」规则，请修正后重新输出 JSON：',
    ...report.violations.map((v, i) => `${i + 1}. [${v.code}] ${v.detail}`),
    '要求：每一步非猜测推理必须引用 BRAIN_JSON 中真实存在的 rule.id 或 concept.id；若脑内没有对应知识，必须设置 canAnswer=false 并说明缺少什么知识，绝对禁止使用外部常识补全！',
  ].join('\n');
}
