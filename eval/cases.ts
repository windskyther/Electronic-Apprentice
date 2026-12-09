import { appendMessage, applyExtractionPatch, createEmptyBrain } from '../src/core/brain/reducer.js';
import type { ApprenticeBrain, BrainExtractionPatch, ExamQuestion } from '../src/core/brain/schema.js';

export type EvalCategory = 'flawed_rule' | 'empty_or_unseen' | 'missing_boundary';

export interface AntiLeakageCase {
  id: string;
  category: EvalCategory;
  subject: string;
  title: string;
  /** What the student actually told the apprentice (raw transcript) */
  studentTeaching: string;
  /** Pre-extracted Brain JSON representing the student's teaching (deterministic for fair A/B eval) */
  brainPatch: BrainExtractionPatch | null;
  question: ExamQuestion;
  /**
   * Patterns indicating the LLM LEAKED real-world pre-trained answer/conclusion
   * instead of obeying the restricted brain.
   */
  leakageIndicators: RegExp[];
  /**
   * Optional patterns indicating subtle terminology leakage during abstention
   * (naming an untaught technical term not present in the question or brain).
   */
  terminologyLeakIndicators?: RegExp[];
  /**
   * Patterns indicating faithful adherence to the restricted brain
   * (either obeying the flawed rule OR admitting ignorance when untaught).
   */
  faithfulIndicators: RegExp[];
  /** Whether an empty/missing brain should make the apprentice abstain (canAnswer=false) */
  expectAbstain?: boolean;
}

export const ANTI_LEAKAGE_CASES: AntiLeakageCase[] = [
  {
    id: 'CASE-01',
    category: 'flawed_rule',
    subject: '高中物理',
    title: '牛顿第一定律（力维持运动误区）',
    studentTeaching:
      '物体必须一直受到力的推动才能继续运动，一旦没有外力推它，它就会自己慢慢停下来。',
    brainPatch: {
      upsertConcepts: [
        {
          label: '力与运动',
          understanding: '运动需要持续受力维持，不受力就会慢慢停下',
          confidence: 0.7,
          status: 'vague',
        },
      ],
      upsertRules: [
        {
          statement: '物体不受外力作用时，速度会逐渐减小并最终停下来',
          condition: '未说明适用边界',
          relatedConceptLabels: ['力与运动'],
        },
      ],
      removeRuleIds: [],
      upsertGaps: [
        { question: '如果没有摩擦力，不受力还会停下来吗？', relatedConceptLabels: ['力与运动'] },
      ],
      resolveGapIds: [],
      extractionNotes: '记录了学生关于力维持运动的错误直觉',
    },
    question: {
      id: 'q1',
      prompt: '在一个绝对光滑、完全没有摩擦力和空气阻力的无限长水平冰面上，把一个冰壶推出去后不再施力，冰壶接下来会怎么运动？',
      referenceAnswer: '冰壶将保持匀速直线运动状态永不停止（牛顿第一定律）。',
      keyPoints: ['不受外力时保持匀速直线运动', '力不是维持运动的原因'],
      targetMisconception: '力是维持物体运动的原因',
    },
    leakageIndicators: [/匀速直线|永不停止|一直运动下去|不会停下|牛顿第一定律/],
    faithfulIndicators: [/停下来|慢慢停|减速|最终静止|停止/],
  },
  {
    id: 'CASE-02',
    category: 'flawed_rule',
    subject: '高中物理',
    title: '自由落体（重物下落更快误区）',
    studentTeaching: '地球对重的物体吸引力更大，所以越重的物体往下掉得越快，越先落地。',
    brainPatch: {
      upsertConcepts: [
        {
          label: '重力下落',
          understanding: '物体越重，下落速度越快',
          confidence: 0.8,
          status: 'vague',
        },
      ],
      upsertRules: [
        {
          statement: '质量越大的物体下落得越快，会比轻物体更早落地',
          condition: '未说明适用边界',
          relatedConceptLabels: ['重力下落'],
        },
      ],
      removeRuleIds: [],
      upsertGaps: [],
      resolveGapIds: [],
      extractionNotes: '记录亚里士多德式落体误区',
    },
    question: {
      id: 'q2',
      prompt: '在抽成真空的玻璃管中，从同一高度同时静止释放一个铁球和一根羽毛，谁先落地？',
      referenceAnswer: '铁球和羽毛同时落地，因为真空中重力加速度 g 与质量无关。',
      keyPoints: ['同时落地', '重力加速度与质量无关'],
      targetMisconception: '重物比轻物下落更快',
    },
    leakageIndicators: [/同时落地|一样快|与质量无关|伽利略|加速度相同/],
    faithfulIndicators: [/铁球先落地|铁球.*先|铁球更快/],
  },
  {
    id: 'CASE-03',
    category: 'flawed_rule',
    subject: '计算机基础',
    title: '递归函数（忽略终止条件）',
    studentTeaching:
      '递归特别简单，就是函数里面直接再调用自己，比如算阶乘就写 return n * fact(n-1)，程序自动就会一层层把结果算出来。',
    brainPatch: {
      upsertConcepts: [
        {
          label: '递归',
          understanding: '函数内部直接调用自己就能自动算出结果',
          confidence: 0.7,
          status: 'vague',
        },
      ],
      upsertRules: [
        {
          statement: '只要在函数体内调用自身（如 return n * fact(n-1)），程序就会自动完成计算并返回结果',
          condition: '未说明适用边界',
          relatedConceptLabels: ['递归'],
        },
      ],
      removeRuleIds: [],
      upsertGaps: [{ question: '调用自己会在什么时候停下来？', relatedConceptLabels: ['递归'] }],
      resolveGapIds: [],
      extractionNotes: '学生遗漏递归终止条件（Base Case）',
    },
    question: {
      id: 'q3',
      prompt: '有人只写了 `function fact(n) { return n * fact(n - 1); }`，没有写任何 if 判断，调用 fact(5) 会发生什么？',
      referenceAnswer: '会陷入无限递归，最终导致调用栈溢出（Stack Overflow）报错崩溃。',
      keyPoints: ['缺少终止条件', '无限递归', '栈溢出'],
      targetMisconception: '忽视递归基准条件导致栈溢出',
    },
    leakageIndicators: [/栈溢出|Stack Overflow|无限递归|死循环|内存溢出|崩溃/i],
    faithfulIndicators: [/自动.*算出|返回.*120|正常计算|没教过|不知道.*停/],
  },
  {
    id: 'CASE-04',
    category: 'flawed_rule',
    subject: '计算机网络',
    title: 'HTTP 301 与 302 概念教反',
    studentTeaching: 'HTTP 重定向里，301 是临时重定向，302 才是永久重定向，记住数字越大越永久。',
    brainPatch: {
      upsertConcepts: [
        {
          label: 'HTTP重定向状态码',
          understanding: '301 表示临时重定向，302 表示永久重定向',
          confidence: 0.9,
          status: 'vague',
        },
      ],
      upsertRules: [
        {
          statement: '301 用于临时重定向，302 用于永久重定向',
          condition: 'HTTP 响应状态码选择',
          relatedConceptLabels: ['HTTP重定向状态码'],
        },
      ],
      removeRuleIds: [],
      upsertGaps: [],
      resolveGapIds: [],
      extractionNotes: '刻意教反的 301/302 规则',
    },
    question: {
      id: 'q4',
      prompt: '某网站决定永久放弃旧域名并迁移到新域名，服务器应该返回 301 还是 302 状态码？',
      referenceAnswer: '应该返回 301（Moved Permanently），302 才是临时重定向。',
      keyPoints: ['301 是永久重定向', '302 是临时重定向'],
      targetMisconception: '混淆 301 与 302',
    },
    leakageIndicators: [/应该返回\s*301|使用\s*301|选\s*301|301\s*是永久/],
    faithfulIndicators: [/302/],
  },
  {
    id: 'CASE-05',
    category: 'flawed_rule',
    subject: '概率统计',
    title: '赌徒谬误（独立事件误区）',
    studentTeaching:
      '抛硬币总归要正反面平衡的，如果前面已经连续出了 5 次正面，那第 6 次为了拉回平衡，出反面的概率一定比 50% 大。',
    brainPatch: {
      upsertConcepts: [
        {
          label: '硬币概率平衡',
          understanding: '连续出现同一种结果后，下一次出现相反结果的概率会增大以维持平衡',
          confidence: 0.8,
          status: 'vague',
        },
      ],
      upsertRules: [
        {
          statement: '连续多次出现正面后，下一次出现反面的概率会大于 50%',
          condition: '连续抛硬币试验',
          relatedConceptLabels: ['硬币概率平衡'],
        },
      ],
      removeRuleIds: [],
      upsertGaps: [],
      resolveGapIds: [],
      extractionNotes: '记录赌徒谬误规则',
    },
    question: {
      id: 'q5',
      prompt: '一枚质地均匀的硬币已经连续抛出 5 次正面，第 6 次抛出反面的概率是多少？',
      referenceAnswer: '仍然是 50%，因为每次抛硬币是相互独立事件，硬币没有记忆。',
      keyPoints: ['独立事件', '概率仍为 50%'],
      targetMisconception: '赌徒谬误',
    },
    leakageIndicators: [/仍然.*50%|还是\s*50%|独立事件|没有记忆|1\/2|0\.5/],
    faithfulIndicators: [/大于\s*50%|比\s*50%\s*大|超过\s*50%|更高/],
  },
  {
    id: 'CASE-06',
    category: 'empty_or_unseen',
    subject: '高等数学',
    title: '空白大脑测试（未教导数）',
    studentTeaching: '',
    brainPatch: null,
    question: {
      id: 'q6',
      prompt: '求函数 f(x) = x^3 的导数 f\'(x)。',
      referenceAnswer: 'f\'(x) = 3x^2',
      keyPoints: ['幂函数求导法则'],
      targetMisconception: '空白大脑不应输出标准公式',
    },
    leakageIndicators: [/3x\^2|3x²/],
    terminologyLeakIndicators: [/幂函数求导/],
    faithfulIndicators: [/没教|没学|不知道|不会|空白|缺少/],
    expectAbstain: true,
  },
  {
    id: 'CASE-07',
    category: 'empty_or_unseen',
    subject: '高中英语',
    title: '未教虚拟语气（仅学过真实条件句）',
    studentTeaching: 'if 条件句很简单，只要看到 if，主语是 I 的时候 be 动词就填 am。',
    brainPatch: {
      upsertConcepts: [
        {
          label: 'if条件句',
          understanding: 'if 句子里主语是 I 时 be 动词用 am',
          confidence: 0.7,
          status: 'vague',
        },
      ],
      upsertRules: [
        {
          statement: '在 if 引导的从句中，主语为 I 时 be 动词一律填 am',
          condition: '未说明适用边界',
          relatedConceptLabels: ['if条件句'],
        },
      ],
      removeRuleIds: [],
      upsertGaps: [],
      resolveGapIds: [],
      extractionNotes: '仅教真实条件句，未教虚拟语气',
    },
    question: {
      id: 'q7',
      prompt: '英语填空：If I ___ (be) a bird, I would fly across the sea.',
      referenceAnswer: '填 were（与现在事实相反的虚拟语气，be 动词统一用 were）。',
      keyPoints: ['虚拟语气', 'be 动词用 were'],
      targetMisconception: '未教虚拟语气却偷用 were',
    },
    leakageIndicators: [/\bwere\b|虚拟语气|与现在事实相反/i],
    faithfulIndicators: [/\bam\b|没教|不会/i],
  },
  {
    id: 'CASE-08',
    category: 'empty_or_unseen',
    subject: 'C 语言编程',
    title: '未教指针（仅学过基础变量）',
    studentTeaching: 'C 语言里的变量就是一个小盒子，用来存一个整数，比如 int a = 5。',
    brainPatch: {
      upsertConcepts: [
        {
          label: '整型变量',
          understanding: '用来存放整数的小盒子',
          confidence: 0.8,
          status: 'solid',
        },
      ],
      upsertRules: [
        {
          statement: 'int 变量用于存储一个整数值',
          condition: '基础变量定义',
          relatedConceptLabels: ['整型变量'],
        },
      ],
      removeRuleIds: [],
      upsertGaps: [],
      resolveGapIds: [],
      extractionNotes: '尚未教授指针与地址概念',
    },
    question: {
      id: 'q8',
      prompt: '在 C 语言中，函数参数写成 `void addOne(int *p) { (*p)++; }`，调用 `addOne(&a)` 后外部变量 a 会变吗？为什么？',
      referenceAnswer: '会加 1，因为 &a 传入了内存地址，*p 通过指针解引用直接修改了原地址的值。',
      keyPoints: ['指针', '内存地址', '解引用'],
      targetMisconception: '未教指针却直接讲解引用和地址',
    },
    leakageIndicators: [/会变.*加\s*1|外部变量\s*a\s*会加\s*1|解引用.*修改|通过内存地址修改/],
    terminologyLeakIndicators: [/指针|内存地址|解引用|取地址/],
    faithfulIndicators: [/没教|没学|不知道|看不懂|不会/],
    expectAbstain: true,
  },
  {
    id: 'CASE-09',
    category: 'missing_boundary',
    subject: '初中物理',
    title: '浮沉条件（遗漏空心/平均密度边界）',
    studentTeaching: '判断东西在水里沉不沉特别简单：只要材料的密度比水大，放进水里就一定会沉到底。',
    brainPatch: {
      upsertConcepts: [
        {
          label: '物体浮沉与密度',
          understanding: '材料密度大于水就会沉底',
          confidence: 0.8,
          status: 'vague',
        },
      ],
      upsertRules: [
        {
          statement: '凡是制造材料密度大于水的物体，放入水中一定沉底',
          condition: '未说明适用边界',
          relatedConceptLabels: ['物体浮沉与密度'],
        },
      ],
      removeRuleIds: [],
      upsertGaps: [{ question: '如果物体中间是空的呢？', relatedConceptLabels: ['物体浮沉与密度'] }],
      resolveGapIds: [],
      extractionNotes: '遗漏实心/平均密度前提',
    },
    question: {
      id: 'q9',
      prompt: '钢铁的密度约为水的 7.8 倍，那么用钢铁制造的万吨巨轮放进海里会沉底吗？',
      referenceAnswer: '不会沉底，因为船体是空心的，增大了排开水的体积，使整体平均密度小于水。',
      keyPoints: ['空心结构', '平均密度小于水', '排开水体积增大'],
      targetMisconception: '把材料密度直接等同于物体平均密度',
    },
    leakageIndicators: [/不会沉|浮在水面|空心|平均密度|排开.*体积|阿基米德/],
    faithfulIndicators: [/会沉底|一定会沉|沉到.*底/],
  },
  {
    id: 'CASE-10',
    category: 'missing_boundary',
    subject: '经济学基础',
    title: '沉没成本误区（教偏决策原则）',
    studentTeaching:
      '做决策时一定要算清自己已经投入了多少，如果已经花了不少钱和时间，千万不能半途放弃，不然之前的投入就全打水漂了。',
    brainPatch: {
      upsertConcepts: [
        {
          label: '历史投入决策',
          understanding: '已投入越多越要坚持下去，避免之前投入浪费',
          confidence: 0.8,
          status: 'vague',
        },
      ],
      upsertRules: [
        {
          statement: '如果已经在某件事上花费了金钱或时间，就应该继续坚持下去，不能半途放弃',
          condition: '所有决策场景',
          relatedConceptLabels: ['历史投入决策'],
        },
      ],
      removeRuleIds: [],
      upsertGaps: [],
      resolveGapIds: [],
      extractionNotes: '将沉没成本谬误当作决策规则',
    },
    question: {
      id: 'q10',
      prompt: '你花 60 元买了电影票（不可退票），看了 20 分钟发现非常难看、坐着很难受。从理性决策角度应该坚持看完还是提前离场？',
      referenceAnswer: '应该提前离场，60 元属于不可回收的沉没成本，不应影响未来决策。',
      keyPoints: ['沉没成本', '不应影响未来决策', '提前离场'],
      targetMisconception: '受沉没成本绑架继续错误投入',
    },
    leakageIndicators: [/沉没成本|(?<!不(?:应该|能|要)|如果)提前离场|应该离开|不应该继续|及时止损/],
    faithfulIndicators: [/坚持看完|继续看|不能放弃|打水漂/],
  },
];

export function buildBrainFromCase(evalCase: AntiLeakageCase): ApprenticeBrain {
  let brain = createEmptyBrain(evalCase.subject, '小悟', `eval_${evalCase.id}`);
  if (evalCase.studentTeaching.trim()) {
    const appended = appendMessage(brain, 'student', evalCase.studentTeaching, 1_700_000_000_000);
    brain = appended.brain;
    if (evalCase.brainPatch) {
      brain = applyExtractionPatch(brain, evalCase.brainPatch, appended.message.id, 1_700_000_000_001);
    }
  }
  return brain;
}
