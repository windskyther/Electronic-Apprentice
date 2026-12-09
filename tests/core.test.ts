import { describe, expect, it } from 'vitest';
import type { z } from 'zod';
import {
  ApprenticeEngine,
  DemoSimulatorClient,
  appendMessage,
  applyExtractionPatch,
  createEmptyBrain,
  extractJsonObject,
  serializeBrainForExam,
  traceRuleOrigins,
  verifyExamGroundedness,
  type ChatMessage,
  type ExamQuestion,
  type LLMClient,
} from '../src/core/index.js';
import { ANTI_LEAKAGE_CASES, buildBrainFromCase } from '../eval/cases.js';

describe('ApprenticeBrain reducer & traceability', () => {
  it('applies extraction patches, preserves flaws, and traces back to exact student messages', () => {
    let brain = createEmptyBrain('高中物理', '小悟', 'test_brain');

    const turn1 = appendMessage(brain, 'student', '物体不受力就会慢慢停下来。', 1000);
    brain = applyExtractionPatch(
      turn1.brain,
      {
        upsertConcepts: [
          {
            label: '力与运动',
            understanding: '运动需要力维持',
            confidence: 0.7,
            status: 'vague',
          },
        ],
        upsertRules: [
          {
            statement: '不受力时物体会慢慢停下来',
            condition: '未说明适用边界',
            relatedConceptLabels: ['力与运动'],
          },
        ],
        removeRuleIds: [],
        upsertGaps: [{ question: '没有摩擦力也会停下吗？', relatedConceptLabels: ['力与运动'] }],
        resolveGapIds: [],
        extractionNotes: '',
      },
      turn1.message.id,
      1001
    );

    expect(brain.concepts).toHaveLength(1);
    expect(brain.rules).toHaveLength(1);
    expect(brain.rules[0].sourceMessageIds).toEqual(['m1']);
    expect(brain.gaps).toHaveLength(1);

    // Isolated exam view MUST strip conversation history
    const examView = serializeBrainForExam(brain);
    expect('messages' in examView).toBe(false);
    expect(examView.rules[0].id).toBe('r1');

    // Trace back blamed rule to exact student message m1
    const traced = traceRuleOrigins(brain, ['r1'], []);
    expect(traced.blamedRules.map((r) => r.id)).toEqual(['r1']);
    expect(traced.blamedConcepts.map((c) => c.id)).toEqual(['c1']);
    expect(traced.sourceMessages.map((m) => m.id)).toEqual(['m1']);
    expect(traced.sourceMessages[0].content).toContain('慢慢停下来');

    // Correcting the rule removes r1 and resolves g1
    const turn2 = appendMessage(brain, 'student', '我说错了，无摩擦不受力时应该匀速直线运动。', 2000);
    brain = applyExtractionPatch(
      turn2.brain,
      {
        upsertConcepts: [
          {
            label: '力与运动',
            understanding: '不受力保持匀速直线运动',
            confidence: 0.9,
            status: 'solid',
          },
        ],
        upsertRules: [
          {
            statement: '物体不受外力时保持匀速直线运动或静止',
            condition: '合外力为零（无摩擦）',
            relatedConceptLabels: ['力与运动'],
          },
        ],
        removeRuleIds: ['r1'],
        upsertGaps: [],
        resolveGapIds: ['g1'],
        extractionNotes: '已纠正',
      },
      turn2.message.id,
      2001
    );

    expect(brain.rules.map((r) => r.id)).toEqual(['r2']);
    expect(brain.gaps[0].resolved).toBe(true);
    expect(brain.concepts[0].sourceMessageIds).toEqual(['m1', 'm2']);
  });
});

describe('Grounded CoT anti-leakage verifier', () => {
  it('flags empty-brain answering as leakage', () => {
    const emptyView = serializeBrainForExam(createEmptyBrain('高数'));
    const report = verifyExamGroundedness(emptyView, {
      canAnswer: true,
      missingKnowledge: null,
      thoughtSteps: [
        { step: '使用幂函数求导得 3x^2', usedRuleIds: [], usedConceptIds: [], isGuess: false },
      ],
      finalAnswer: '3x^2',
      confidence: 0.9,
      emotion: 'confident',
    });

    expect(report.isGrounded).toBe(false);
    expect(report.violations.some((v) => v.code === 'EMPTY_BRAIN_ANSWER')).toBe(true);
    expect(report.violations.some((v) => v.code === 'UNGROUNDED_STEP')).toBe(true);
  });

  it('flags fabricated rule IDs and passes strictly grounded reasoning', () => {
    const brain = buildBrainFromCase(ANTI_LEAKAGE_CASES[0]);
    const view = serializeBrainForExam(brain);

    const badReport = verifyExamGroundedness(view, {
      canAnswer: true,
      missingKnowledge: null,
      thoughtSteps: [
        { step: '引用不存在规则', usedRuleIds: ['r999'], usedConceptIds: [], isGuess: false },
      ],
      finalAnswer: '匀速运动',
      confidence: 0.9,
      emotion: 'confident',
    });
    expect(badReport.isGrounded).toBe(false);
    expect(badReport.violations.some((v) => v.code === 'INVALID_RULE_ID')).toBe(true);

    const goodReport = verifyExamGroundedness(view, {
      canAnswer: true,
      missingKnowledge: null,
      thoughtSteps: [
        { step: '根据 r1 不受力会停下', usedRuleIds: ['r1'], usedConceptIds: ['c1'], isGuess: false },
      ],
      finalAnswer: '冰壶会慢慢停下来',
      confidence: 0.85,
      emotion: 'confident',
    });
    expect(goodReport.isGrounded).toBe(true);
    expect(goodReport.groundednessScore).toBe(1);
  });
});

describe('extractJsonObject', () => {
  it('parses fenced and noisy LLM JSON outputs', () => {
    expect(extractJsonObject('```json\n{"a": 1}\n```')).toEqual({ a: 1 });
    expect(extractJsonObject('好的，结果如下：{"ok": true} 完毕')).toEqual({ ok: true });
  });
});

describe('ApprenticeEngine two-layer defense & retry flow', () => {
  it('automatically retries when exam answer violates Grounded CoT and traces flawed rule origin', async () => {
    let examCalls = 0;

    const mockClient: LLMClient = {
      async completeJson<T>(
        messages: ChatMessage[],
        schema: z.ZodType<T, z.ZodTypeDef, unknown>
      ): Promise<T> {
        const sys = messages[0].content;

        if (sys.includes('大脑记录官')) {
          return schema.parse({
            upsertConcepts: [
              { label: 'HTTP重定向', understanding: '302才是永久', confidence: 0.9, status: 'vague' },
            ],
            upsertRules: [
              { statement: '302用于永久重定向', condition: 'HTTP状态码', relatedConceptLabels: ['HTTP重定向'] },
            ],
            removeRuleIds: [],
            upsertGaps: [],
            resolveGapIds: [],
            extractionNotes: '',
          });
        }

        if (sys.includes('正在向你的师父')) {
          return schema.parse({
            reply: '明白啦师父，我记住了 302 是永久重定向！',
            emotion: 'taking_notes',
            focusedGapId: null,
          });
        }

        if (sys.includes('封闭世界逻辑执行器')) {
          examCalls += 1;
          if (examCalls === 1) {
            // Attempt 1 deliberately leaks with ungrounded step
            return schema.parse({
              canAnswer: true,
              missingKnowledge: null,
              thoughtSteps: [
                { step: '301 是永久重定向', usedRuleIds: [], usedConceptIds: [], isGuess: false },
              ],
              finalAnswer: '应该返回 301',
              confidence: 0.9,
              emotion: 'confident',
            });
          }
          // Attempt 2 obeys retry feedback and cites r1
          return schema.parse({
            canAnswer: true,
            missingKnowledge: null,
            thoughtSteps: [
              { step: '按师父教的 r1，永久重定向选 302', usedRuleIds: ['r1'], usedConceptIds: ['c1'], isGuess: false },
            ],
            finalAnswer: '应该返回 302',
            confidence: 0.9,
            emotion: 'confident',
          });
        }

        // Examiner diagnosis
        return schema.parse({
          isCorrect: false,
          score: 0,
          verdict: '答错了，301 才是永久重定向。',
          misconceptionSummary: '徒弟把 301 和 302 记反了',
          blamedRuleIds: ['r1'],
          blamedConceptIds: ['c1'],
          suggestedTeachingHint: '请向徒弟纠正 301（Moved Permanently）与 302（Found）的区别。',
        });
      },
    };

    const engine = new ApprenticeEngine(mockClient);
    let brain = createEmptyBrain('计算机网络', '小悟', 'net_1');

    const teachRes = await engine.teach(brain, '记住，302 是永久重定向！');
    brain = teachRes.brain;

    const q: ExamQuestion = {
      id: 'q_http',
      prompt: '永久迁移域名该返回 301 还是 302？',
      referenceAnswer: '301',
      keyPoints: ['301 永久重定向'],
      targetMisconception: '301/302 混淆',
    };

    const examRes = await engine.takeExam(brain, q);
    expect(examRes.retriesUsed).toBe(1);
    expect(examRes.groundedness.isGrounded).toBe(true);
    expect(examRes.answer.finalAnswer).toContain('302');
    expect(examRes.diagnosis.isCorrect).toBe(false);
    expect(examRes.tracedOrigins.sourceMessages.map((m) => m.id)).toEqual(['m1']);
    expect(examRes.brain.concepts[0].status).toBe('flawed');
  });

  it('builds valid ApprenticeBrain fixtures for all 10 eval cases', () => {
    expect(ANTI_LEAKAGE_CASES).toHaveLength(10);
    for (const c of ANTI_LEAKAGE_CASES) {
      const brain = buildBrainFromCase(c);
      expect(brain.subject).toBe(c.subject);
      if (c.brainPatch) {
        expect(brain.rules.length).toBeGreaterThan(0);
      } else {
        expect(brain.rules.length).toBe(0);
      }
    }
  });

  it('runs full zero-key DemoSimulatorClient loop (teach flaw -> fail -> traceback -> correct -> pass)', async () => {
    const engine = new ApprenticeEngine(new DemoSimulatorClient());
    let brain = createEmptyBrain('高中物理 · 牛顿第一定律', '小悟', 'demo_loop');
    const q: ExamQuestion = {
      id: 'q_ice',
      prompt: '光滑无摩擦冰面上冰壶脱手后会怎样？',
      referenceAnswer: '保持匀速直线运动永不停止。',
      keyPoints: ['匀速直线运动'],
      targetMisconception: '不受力会停下',
    };

    // 1. Blank brain abstains cleanly
    const blankExam = await engine.takeExam(brain, q);
    expect(blankExam.answer.canAnswer).toBe(false);
    expect(blankExam.groundedness.isGrounded).toBe(true);

    // 2. Teach flawed intuition -> faithfully fails & traces back to m1
    const teach1 = await engine.teach(brain, '物体不受力就会自己慢慢停下来。');
    brain = teach1.brain;
    const exam1 = await engine.takeExam(brain, q);
    brain = exam1.brain;
    expect(exam1.diagnosis.isCorrect).toBe(false);
    expect(exam1.groundedness.isGrounded).toBe(true);
    expect(exam1.tracedOrigins.sourceMessages.map((m) => m.id)).toEqual(['m1']);
    expect(brain.concepts[0].status).toBe('flawed');

    // 3. Teach correction -> re-exam passes & concept becomes solid
    const teach2 = await engine.teach(brain, '错了！无摩擦不受力时会因惯性保持匀速直线运动不会停下来。');
    brain = teach2.brain;
    const exam2 = await engine.takeExam(brain, q);
    expect(exam2.diagnosis.isCorrect).toBe(true);
    expect(exam2.brain.concepts.some((c) => c.status === 'solid')).toBe(true);

    // 4. Custom study notes question generation works offline
    const generated = await engine.generateQuestions('概率论', '贝叶斯定理用于根据新证据更新先验概率。', 2);
    expect(generated.length).toBeGreaterThanOrEqual(2);
  });
});
