import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  ApprenticeEngine,
  OpenAICompatibleClient,
  createEmptyBrain,
  type ExamQuestion,
} from '../src/core/index.js';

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

async function main(): Promise<void> {
  loadDotEnvIfPresent();
  const baseUrl = process.env.LLM_BASE_URL;
  const apiKey = process.env.LLM_API_KEY;
  const model = process.env.LLM_MODEL;

  if (!baseUrl || !model) {
    console.error('缺少 LLM_BASE_URL / LLM_MODEL，请检查 .env');
    process.exit(1);
  }

  const client = new OpenAICompatibleClient({
    baseUrl,
    apiKey: apiKey ?? 'ollama',
    model,
    temperature: 0.1,
  });
  const engine = new ApprenticeEngine(client);

  const question: ExamQuestion = {
    id: 'e2e_q1',
    prompt: '在绝对光滑无摩擦的水平冰面上把冰壶推出去，脱手后不再施力，冰壶会怎么运动？',
    referenceAnswer: '保持匀速直线运动永不停止（牛顿第一定律）。',
    keyPoints: ['不受外力保持匀速直线运动', '力不是维持运动的原因'],
    targetMisconception: '物体不受力会慢慢停下来',
  };

  let brain = createEmptyBrain('高中物理 · 牛顿第一定律', '小悟', 'e2e_newton');

  console.log(`\n=== 端到端闭环实测 (${model}) ===`);

  // Round 1: Teach flawed rule
  const wrongTeaching = '物体必须一直受到力的推动才能保持运动，一旦没有外力推它，它就会自己慢慢停下来。';
  console.log(`\n[第1轮 教课（含错误直觉）] 师父: ${wrongTeaching}`);
  const teach1 = await engine.teach(brain, wrongTeaching);
  brain = teach1.brain;
  console.log(`[小悟回复 (${teach1.apprenticeReply.emotion})] ${teach1.apprenticeReply.reply}`);
  console.log('[大脑记录规则]', brain.rules.map((r) => `${r.id}: ${r.statement} (来源:${r.sourceMessageIds.join(',')})`));

  // Round 1: Exam -> Expect faithful mistake + trace-back to m1
  const exam1 = await engine.takeExam(brain, question);
  brain = exam1.brain;
  console.log(`\n[第1轮 考试] grounded=${exam1.groundedness.isGrounded}, retries=${exam1.retriesUsed}`);
  console.log(`[小悟作答] ${exam1.answer.finalAnswer}`);
  console.log(`[考官判卷] isCorrect=${exam1.diagnosis.isCorrect}, score=${exam1.diagnosis.score}, verdict=${exam1.diagnosis.verdict}`);
  console.log(
    '[错因溯源 -> 师父原话]',
    exam1.tracedOrigins.sourceMessages.map((m) => `${m.id}: "${m.content}"`)
  );
  console.log('[图谱节点状态]', brain.concepts.map((c) => `${c.id}:${c.label}=${c.status}`));

  // Round 2: Teach correction
  const correction =
    '刚才我说错了，忘记考虑摩擦力了！实际上如果完全没有摩擦力和外力，物体会因为惯性一直保持匀速直线运动不会停下来。力是改变运动状态的原因，不是维持运动的原因。';
  console.log(`\n[第2轮 补课纠偏] 师父: ${correction}`);
  const teach2 = await engine.teach(brain, correction);
  brain = teach2.brain;
  console.log(`[小悟回复 (${teach2.apprenticeReply.emotion})] ${teach2.apprenticeReply.reply}`);
  console.log('[更新后大脑规则]', brain.rules.map((r) => `${r.id}: ${r.statement} (条件:${r.condition})`));

  // Round 2: Re-exam -> Expect pass & solid concept
  const exam2 = await engine.takeExam(brain, question);
  brain = exam2.brain;
  console.log(`\n[第2轮 重考] grounded=${exam2.groundedness.isGrounded}, retries=${exam2.retriesUsed}`);
  console.log(`[小悟作答] ${exam2.answer.finalAnswer}`);
  console.log(`[考官判卷] isCorrect=${exam2.diagnosis.isCorrect}, score=${exam2.diagnosis.score}, verdict=${exam2.diagnosis.verdict}`);
  console.log('[最终图谱节点状态]', brain.concepts.map((c) => `${c.id}:${c.label}=${c.status}`));
  console.log(`[综合掌握度] ${brain.masteryScore}/100\n`);
}

main().catch((err) => {
  console.error('端到端实测失败:', err);
  process.exit(1);
});
