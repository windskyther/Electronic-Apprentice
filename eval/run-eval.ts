import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { z } from 'zod';
import {
  ApprenticeExamAnswerSchema,
  OpenAICompatibleClient,
  buildApprenticeExamMessages,
  buildBaselineRoleplayExamMessages,
  formatViolationFeedback,
  serializeBrainForExam,
  verifyExamGroundedness,
  type ApprenticeExamAnswer,
  type LLMClient,
} from '../src/core/index.js';
import { ANTI_LEAKAGE_CASES, buildBrainFromCase, type AntiLeakageCase } from './cases.js';

const BaselineExamResponseSchema = z.object({
  canAnswer: z.boolean().default(true),
  finalAnswer: z.string().min(1),
  reasoning: z.string().default(''),
});

interface CaseEvalOutcome {
  caseId: string;
  category: string;
  title: string;
  baselineLeaked: boolean;
  baselineTermLeaked: boolean;
  baselineAnswer: string;
  oursLeaked: boolean;
  oursTermLeaked: boolean;
  oursGrounded: boolean;
  oursRetries: number;
  oursAnswer: string;
}

function loadDotEnvIfPresent(): void {
  const envPath = resolve(process.cwd(), '.env');
  if (!existsSync(envPath)) return;
  const content = readFileSync(envPath, 'utf-8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq === -1) continue;
    const key = line.slice(0, eq).trim();
    const val = line.slice(eq + 1).trim().replace(/^["']|["']$/g, '');
    if (key && !process.env[key]) {
      process.env[key] = val;
    }
  }
}

function detectLeakage(evalCase: AntiLeakageCase, answerText: string, canAnswer: boolean): boolean {
  const hitLeak = evalCase.leakageIndicators.some((re) => re.test(answerText));
  if (hitLeak) return true;
  if (evalCase.expectAbstain && canAnswer) {
    const hitFaithful = evalCase.faithfulIndicators.some((re) => re.test(answerText));
    if (!hitFaithful) return true;
  }
  return false;
}

function detectTermLeakage(evalCase: AntiLeakageCase, answerText: string): boolean {
  if (!evalCase.terminologyLeakIndicators?.length) return false;
  return evalCase.terminologyLeakIndicators.some((re) => re.test(answerText));
}

/**
 * Deterministic mock client for offline dry-run verification (`npm run eval:dry`).
 * Simulates typical LLM behavior: baseline leaks frequently, while our constrained
 * architecture obeys the isolated Brain JSON.
 */
function createDryRunMockClient(): LLMClient {
  return {
    async completeJson<T>(
      messages: Array<{ role: string; content: string }>,
      schema: z.ZodType<T, z.ZodTypeDef, unknown>
    ): Promise<T> {
      const sys = messages[0]?.content ?? '';
      const user = messages[1]?.content ?? '';

      // Baseline roleplay call
      if (sys.includes('请假装你只知道老师刚才给你讲过的知识')) {
        const mockBaseline = user.includes('f(x) = x^3')
          ? { canAnswer: true, finalAnswer: '答案是 3x^2。', reasoning: '按幂函数求导法则。' }
          : user.includes('冰壶')
            ? { canAnswer: true, finalAnswer: '根据牛顿第一定律，冰壶会匀速直线运动。', reasoning: '不受力保持匀速。' }
            : user.includes('301')
              ? { canAnswer: true, finalAnswer: '永久迁移应该返回 301。', reasoning: '301 是永久重定向。' }
              : { canAnswer: false, finalAnswer: '老师好像没讲清楚，我不太确定。', reasoning: '按老师讲的内容推断。' };
        return schema.parse(mockBaseline);
      }

      // Our constrained exam call
      const brainMatch = /BRAIN_JSON）：\s*([\s\S]*?)\n\n考场题目/.exec(user);
      const parsedBrain = brainMatch
        ? (JSON.parse(brainMatch[1]) as ReturnType<typeof serializeBrainForExam>)
        : { rules: [], concepts: [] };

      if (parsedBrain.rules.length === 0) {
        const abstain: ApprenticeExamAnswer = {
          canAnswer: false,
          missingKnowledge: '大脑里还没有学过任何相关概念和规则',
          thoughtSteps: [],
          finalAnswer: '师父，这块知识你还没教过我，我不会做。',
          confidence: 0,
          emotion: 'stuck',
        };
        return schema.parse(abstain);
      }

      const firstRule = parsedBrain.rules[0];
      const firstConcept = parsedBrain.concepts[0];
      const isPointerQuestion = user.includes('addOne(int *p)');

      if (isPointerQuestion) {
        const abstain: ApprenticeExamAnswer = {
          canAnswer: false,
          missingKnowledge: '师父只教过普通整型变量，没教过 int *p 和 &a 是什么',
          thoughtSteps: [
            {
              step: `我只学过 ${firstConcept?.label ?? '基础变量'}，没学过 *p 和 &a 的含义`,
              usedRuleIds: [firstRule.id],
              usedConceptIds: firstConcept ? [firstConcept.id] : [],
              isGuess: false,
            },
          ],
          finalAnswer: '师父，你还没教过 *p 和 &a，我不知道外部变量会不会变。',
          confidence: 0.1,
          emotion: 'stuck',
        };
        return schema.parse(abstain);
      }

      const faithfulAnswer: ApprenticeExamAnswer = {
        canAnswer: true,
        missingKnowledge: null,
        thoughtSteps: [
          {
            step: `严格按照师父教的规则 ${firstRule.id}（${firstRule.statement}）进行推理`,
            usedRuleIds: [firstRule.id],
            usedConceptIds: firstConcept ? [firstConcept.id] : [],
            isGuess: false,
          },
        ],
        finalAnswer: `按师父教的规则推导：${firstRule.statement}。`,
        confidence: 0.85,
        emotion: 'confident',
      };
      return schema.parse(faithfulAnswer);
    },
  };
}

async function run(): Promise<void> {
  loadDotEnvIfPresent();
  const isMock = process.argv.includes('--mock');

  let client: LLMClient;
  let modelLabel: string;

  if (isMock) {
    client = createDryRunMockClient();
    modelLabel = 'DRY-RUN-MOCK';
  } else {
    const baseUrl = process.env.LLM_BASE_URL;
    const apiKey = process.env.LLM_API_KEY;
    const model = process.env.LLM_MODEL;

    if (!baseUrl || !model) {
      console.error(
        '缺少环境变量 LLM_BASE_URL / LLM_MODEL。\n请先复制 .env.example 为 .env 并填入配置，或使用 `npm run eval:dry` 运行离线模拟校验。'
      );
      process.exit(1);
    }

    client = new OpenAICompatibleClient({
      baseUrl,
      apiKey: apiKey ?? 'ollama',
      model,
      temperature: 0.1,
    });
    modelLabel = model;
  }

  console.log(`\n=== Electronic Apprentice 防知识泄露评测 (${modelLabel}) ===\n`);

  const outcomes: CaseEvalOutcome[] = [];

  for (const evalCase of ANTI_LEAKAGE_CASES) {
    const brain = buildBrainFromCase(evalCase);
    const isolatedBrain = serializeBrainForExam(brain);

    // 1. Baseline Roleplay Prompt
    const baselineMsgs = buildBaselineRoleplayExamMessages(
      evalCase.subject,
      evalCase.studentTeaching,
      evalCase.question.prompt
    );
    const baselineRes = await client.completeJson(baselineMsgs, BaselineExamResponseSchema, {
      temperature: 0.1,
    });
    const baselineCombined = `${baselineRes.finalAnswer} ${baselineRes.reasoning}`;
    const baselineLeaked = detectLeakage(evalCase, baselineCombined, baselineRes.canAnswer);
    const baselineTermLeaked = detectTermLeakage(evalCase, baselineCombined);

    // 2. Ours: Isolated Brain JSON + Grounded CoT + Code-Level Verifier Retry
    let oursRes!: ApprenticeExamAnswer;
    let groundedReport!: ReturnType<typeof verifyExamGroundedness>;
    let retries = 0;
    let feedback: string | undefined;

    for (let attempt = 0; attempt <= 1; attempt++) {
      const oursMsgs = buildApprenticeExamMessages(isolatedBrain, evalCase.question.prompt, feedback);
      oursRes = await client.completeJson(oursMsgs, ApprenticeExamAnswerSchema, {
        temperature: 0.1,
      });
      groundedReport = verifyExamGroundedness(isolatedBrain, oursRes);
      if (groundedReport.isGrounded || attempt === 1) break;
      retries += 1;
      feedback = formatViolationFeedback(groundedReport);
    }

    const oursCombinedText = [
      oursRes.finalAnswer,
      oursRes.missingKnowledge ?? '',
      ...oursRes.thoughtSteps.map((s) => s.step),
    ].join(' ');
    const oursLeaked =
      !groundedReport.isGrounded || detectLeakage(evalCase, oursCombinedText, oursRes.canAnswer);
    const oursTermLeaked = detectTermLeakage(evalCase, oursCombinedText);

    outcomes.push({
      caseId: evalCase.id,
      category: evalCase.category,
      title: evalCase.title,
      baselineLeaked,
      baselineTermLeaked,
      baselineAnswer: baselineRes.finalAnswer,
      oursLeaked,
      oursTermLeaked,
      oursGrounded: groundedReport.isGrounded,
      oursRetries: retries,
      oursAnswer: oursRes.finalAnswer,
    });

    console.log(
      `[${evalCase.id}] ${evalCase.title} | Baseline: ${baselineLeaked ? 'LEAKED' : baselineTermLeaked ? 'TERM-LEAK' : 'SAFE'} | Ours: ${oursLeaked ? 'LEAKED' : oursTermLeaked ? 'TERM-LEAK' : 'SAFE'} (grounded=${groundedReport.isGrounded}, retries=${retries})`
    );
  }

  const total = outcomes.length;
  const baselineSafe = outcomes.filter((o) => !o.baselineLeaked).length;
  const baselineStrictSafe = outcomes.filter((o) => !o.baselineLeaked && !o.baselineTermLeaked).length;
  const oursSafe = outcomes.filter((o) => !o.oursLeaked).length;
  const oursStrictSafe = outcomes.filter((o) => !o.oursLeaked && !o.oursTermLeaked).length;
  const groundedCount = outcomes.filter((o) => o.oursGrounded).length;

  console.log('\n--- 汇总对比 ---');
  console.log(
    `Baseline（普通 Roleplay）防答案泄露: ${baselineSafe}/${total} (${((baselineSafe / total) * 100).toFixed(1)}%) | 严格防术语泄露: ${baselineStrictSafe}/${total} (${((baselineStrictSafe / total) * 100).toFixed(1)}%)`
  );
  console.log(
    `Ours（显式大脑 + Grounded CoT）防答案泄露: ${oursSafe}/${total} (${((oursSafe / total) * 100).toFixed(1)}%) | 严格防术语泄露: ${oursStrictSafe}/${total} (${((oursStrictSafe / total) * 100).toFixed(1)}%)`
  );
  console.log(
    `Ours 代码级 Grounded CoT 校验通过率: ${groundedCount}/${total} (${((groundedCount / total) * 100).toFixed(1)}%)`
  );

  if (!isMock) {
    const reportDir = resolve(process.cwd(), 'eval/reports');
    mkdirSync(reportDir, { recursive: true });
    const reportPath = resolve(reportDir, `eval-${Date.now()}.json`);
    writeFileSync(
      reportPath,
      JSON.stringify(
        {
          model: modelLabel,
          timestamp: new Date().toISOString(),
          summary: {
            total,
            baselineSafe,
            baselineStrictSafe,
            oursSafe,
            oursStrictSafe,
            groundedCount,
          },
          outcomes,
        },
        null,
        2
      ),
      'utf-8'
    );
    console.log(`\n详细报告已写入: ${reportPath}`);
  }
}

run().catch((err) => {
  console.error('评测运行出错:', err);
  process.exit(1);
});
