import type { ExamQuestion } from '@core/index.js';

export interface QuickPromptChip {
  label: string;
  tag: 'trap' | 'fix';
  text: string;
}

export interface PresetScenario {
  id: string;
  subject: string;
  badge: string;
  shortTitle: string;
  description: string;
  apprenticeName: string;
  starterPrompts: QuickPromptChip[];
  questions: ExamQuestion[];
}

export const PRESET_SCENARIOS: PresetScenario[] = [
  {
    id: 'preset_newton',
    subject: '高中物理 · 牛顿第一定律与惯性',
    badge: '物理',
    shortTitle: '牛顿定律与惯性',
    description: '经典生活直觉误区：测试“物体不受力就会停下来”被小悟照单全收后，如何在光滑冰面考题中翻车。',
    apprenticeName: '小悟',
    starterPrompts: [
      {
        label: '试试故意教错（生活直觉）',
        tag: 'trap',
        text: '物体必须一直受到力的推动才能保持运动，一旦没有外力推它，它就会自己慢慢停下来。',
      },
      {
        label: '补课纠偏（牛顿第一定律）',
        tag: 'fix',
        text: '刚才我说错了，忘记考虑摩擦力了！实际上如果完全没有摩擦力和外力，物体会因为惯性一直保持匀速直线运动不会停下来。力是改变运动状态的原因，不是维持运动的原因。',
      },
    ],
    questions: [
      {
        id: 'newton_q1',
        prompt: '在绝对光滑、完全没有摩擦力和空气阻力的无限长水平冰面上，把一个冰壶推出去后不再施力，冰壶接下来会怎么运动？',
        referenceAnswer: '冰壶将因惯性保持匀速直线运动永不停止（合外力为零时保持原有运动状态）。',
        keyPoints: ['不受外力保持匀速直线运动', '力不是维持运动的原因'],
        targetMisconception: '力是维持物体运动的原因（不受力会减速停下）',
      },
      {
        id: 'newton_q2',
        prompt: '匀速行驶的公交车突然急刹车，站在车厢里的乘客为什么会猛地向前倾倒？',
        referenceAnswer: '乘客的脚随车减速，而上半身由于惯性仍要保持原来的向前运动状态，所以向前倾倒。',
        keyPoints: ['惯性保持原有运动状态', '下半身受摩擦力减速而上半身继续向前'],
        targetMisconception: '误以为有某种“向前冲的力”推了乘客',
      },
      {
        id: 'newton_q3',
        prompt: '在远离任何星球引力的深空宇宙中，探测器关闭推进发动机后，它会慢慢停下来还是继续前进？',
        referenceAnswer: '继续以关闭发动机瞬间的速度做匀速直线运动，因为深空不受外力与阻力。',
        keyPoints: ['深空近似不受外力', '保持匀速直线运动'],
        targetMisconception: '离开发动机推力就会减速停止',
      },
    ],
  },
  {
    id: 'preset_recursion',
    subject: '计算机基础 · 递归与调用栈',
    badge: '计算机',
    shortTitle: '递归与调用栈',
    description: '理工科高频痛点：如果讲递归只讲“自己调用自己”却遗漏终止条件（Base Case），小悟会写出死递归。',
    apprenticeName: '小悟',
    starterPrompts: [
      {
        label: '试试漏讲边界（只讲调用自己）',
        tag: 'trap',
        text: '递归特别简单，就是函数里面直接调用自己，比如算阶乘就写 return n * fact(n - 1)，程序会自动一层层把结果算出来。',
      },
      {
        label: '补课纠偏（终止条件与栈溢出）',
        tag: 'fix',
        text: '刚才漏了一个生死攸关的边界条件！递归函数必须写出明确的终止条件（Base Case，比如 n <= 1 时返回 1）并且参数要逐步向终止条件收敛，否则会无限压栈导致调用栈溢出（Stack Overflow）报错崩溃。',
      },
    ],
    questions: [
      {
        id: 'rec_q1',
        prompt: '有人只写了 `function fact(n) { return n * fact(n - 1); }`，没有写任何 if 判断，调用 `fact(5)` 会发生什么？',
        referenceAnswer: '会陷入无限递归调用，最终耗尽调用栈空间触发栈溢出（Stack Overflow）崩溃。',
        keyPoints: ['缺少终止条件 Base Case', '无限递归', '调用栈溢出 Stack Overflow'],
        targetMisconception: '忽视终止条件，以为递归会自动算完停下',
      },
      {
        id: 'rec_q2',
        prompt: '如果写了终止条件 `if (n === 0) return 1;`，但下一行写成了 `return n * fact(n + 1);`，调用 `fact(3)` 能正常结束吗？',
        referenceAnswer: '不能正常结束，因为每次递归参数越来越远离终止条件 n === 0，未满足向基准条件收敛，仍会栈溢出。',
        keyPoints: ['必须向终止条件收敛', 'n 递增永远到不了 0', '导致栈溢出'],
        targetMisconception: '以为只要写了 if 终止条件就绝对安全',
      },
      {
        id: 'rec_q3',
        prompt: '为什么深度很大的递归有时比普通 for 循环更容易导致内存溢出？',
        referenceAnswer: '因为每次递归调用都会在调用栈（Call Stack）压入新的栈帧保存参数与返回地址，嵌套过深会撑爆栈空间。',
        keyPoints: ['调用栈压入栈帧', '栈空间有限'],
        targetMisconception: '不理解递归背后的调用栈内存开销',
      },
    ],
  },
  {
    id: 'preset_english',
    subject: '高中英语 · if 条件句与虚拟语气',
    badge: '英语',
    shortTitle: 'if 虚拟语气边界',
    description: '跨学科通用演示：展示“过度泛化语法规则”时，小悟如何自信填出 If I am a bird。',
    apprenticeName: '小悟',
    starterPrompts: [
      {
        label: '试试过度泛化（不区分虚拟语气）',
        tag: 'trap',
        text: '英语里 if 条件句很好记，只要看到 if 从句并且主语是 I，后面的 be 动词一律填 am。',
      },
      {
        label: '补课纠偏（区分真实条件与虚拟语气）',
        tag: 'fix',
        text: '刚才漏讲了适用边界！如果是可能发生的真实条件句，I 后面用 am；但如果表达的是与现在事实相反的非真实假设（虚拟语气，比如“假如我是一只鸟”），if 从句里的 be 动词无论主语是谁都统一用 were！',
      },
    ],
    questions: [
      {
        id: 'eng_q1',
        prompt: '英语填空：If I ___ (be) a bird, I would fly across the sea.',
        referenceAnswer: '应填 were，因为“我是一只鸟”与现在事实相反，属于虚拟语气，be 动词统一用 were。',
        keyPoints: ['与现在事实相反', '虚拟语气', 'be 动词用 were'],
        targetMisconception: '机械套用 I + am 忽略虚拟语气边界',
      },
      {
        id: 'eng_q2',
        prompt: '英语填空：If I ___ (be) free tomorrow afternoon, I will help you review physics.',
        referenceAnswer: '应填 am，因为明天下午有空是可能发生的真实条件句，遵循主将从现。',
        keyPoints: ['真实条件句', '主将从现', '用 am'],
        targetMisconception: '学完虚拟语气后反过来把真实条件句也全填成 were',
      },
    ],
  },
];

export interface ProviderPreset {
  id: string;
  name: string;
  baseUrl: string;
  defaultModel: string;
  placeholderKey: string;
  hint: string;
}

export const LLM_PROVIDER_PRESETS: ProviderPreset[] = [
  {
    id: 'deepseek',
    name: 'DeepSeek',
    baseUrl: 'https://api.deepseek.com/v1',
    defaultModel: 'deepseek-chat',
    placeholderKey: 'sk-...',
    hint: '性价比极高，支持浏览器直连（也可填 deepseek-flash）',
  },
  {
    id: 'qwen',
    name: '通义千问 (DashScope)',
    baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    defaultModel: 'qwen-plus',
    placeholderKey: 'sk-...',
    hint: '阿里云百炼 OpenAI 兼容接口',
  },
  {
    id: 'zhipu',
    name: '智谱 GLM',
    baseUrl: 'https://open.bigmodel.cn/api/paas/v4',
    defaultModel: 'glm-4-flash',
    placeholderKey: '你的智谱 API Key',
    hint: 'GLM-4-Flash 免费额度充足，适合学生调试',
  },
  {
    id: 'openai',
    name: 'OpenAI',
    baseUrl: 'https://api.openai.com/v1',
    defaultModel: 'gpt-4o-mini',
    placeholderKey: 'sk-...',
    hint: '官方 OpenAI 兼容接口或中转地址',
  },
  {
    id: 'ollama',
    name: '本地 Ollama（离线零成本）',
    baseUrl: 'http://localhost:11434/v1',
    defaultModel: 'qwen2.5:7b',
    placeholderKey: 'ollama',
    hint: '本地运行，需设置 OLLAMA_ORIGINS=* 以允许浏览器访问',
  },
];
