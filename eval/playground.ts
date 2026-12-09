import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';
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
    console.error('请先复制 .env.example 为 .env 并填写 LLM_BASE_URL / LLM_API_KEY / LLM_MODEL。');
    process.exit(1);
  }

  const client = new OpenAICompatibleClient({
    baseUrl,
    apiKey: apiKey ?? 'ollama',
    model,
  });
  const engine = new ApprenticeEngine(client);
  let brain = createEmptyBrain('高中物理 · 牛顿第一定律', '小悟');

  const sampleQuestion: ExamQuestion = {
    id: 'demo_q1',
    prompt: '在绝对光滑无摩擦的冰面上推出冰壶，脱手后不再施力，冰壶接下来会怎么运动？',
    referenceAnswer: '冰壶将保持匀速直线运动永不停止（力不是维持运动的原因）。',
    keyPoints: ['不受外力保持匀速直线运动'],
    targetMisconception: '物体不受力会慢慢停下来',
  };

  const rl = createInterface({ input, output });
  console.log(`\n=== 电子徒弟 CLI 体验 (${model}) ===`);
  console.log('输入讲解内容教导「小悟」；输入 /brain 查看大脑 JSON；输入 /exam 发起小测；输入 /quit 退出。\n');

  while (true) {
    const line = (await rl.question('师父 > ')).trim();
    if (!line) continue;
    if (line === '/quit') break;

    if (line === '/brain') {
      console.log(JSON.stringify({ concepts: brain.concepts, rules: brain.rules, gaps: brain.gaps }, null, 2));
      continue;
    }

    if (line === '/exam') {
      console.log(`\n[考题] ${sampleQuestion.prompt}`);
      const res = await engine.takeExam(brain, sampleQuestion);
      brain = res.brain;
      console.log(`\n[小悟作答 | grounded=${res.groundedness.isGrounded}] ${res.answer.finalAnswer}`);
      console.log('[推理步骤]', res.answer.thoughtSteps);
      console.log(`[考官判卷 | ${res.diagnosis.score}分] ${res.diagnosis.verdict}`);
      if (res.tracedOrigins.sourceMessages.length > 0) {
        console.log(
          '[错因溯源 -> 师父原话]',
          res.tracedOrigins.sourceMessages.map((m) => `${m.id}: "${m.content}"`)
        );
      }
      console.log(`[补课提示] ${res.diagnosis.suggestedTeachingHint}\n`);
      continue;
    }

    const turn = await engine.teach(brain, line);
    brain = turn.brain;
    console.log(`\n小悟 (${turn.apprenticeReply.emotion}) > ${turn.apprenticeReply.reply}\n`);
  }

  rl.close();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
