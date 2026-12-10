import {
  createReviewCard,
  parsePlainTextContent,
  type Course,
  type ReferenceDocument,
  type ReviewCard,
  type StudyAnnotation,
} from '@core/index.js';

export interface StarterCourseBundle {
  course: Course;
  documents: ReferenceDocument[];
  annotations: StudyAnnotation[];
  reviewCards: ReviewCard[];
}

const CALCULUS_LECTURE_MD = `# 高等数学 · 泰勒展开与极限高阶无穷小

## 1. 带佩亚诺余项的泰勒公式

设函数 $f(x)$ 在点 $x_0$ 处具有 $n$ 阶导数，则存在 $x_0$ 的某一邻域，对于该邻域内的任意 $x$，成立：

$$f(x) = \\sum_{k=0}^{n} \\frac{f^{(k)}(x_0)}{k!}(x - x_0)^k + o\\big((x - x_0)^n\\big)$$

当 $x_0 = 0$ 时称为**麦克劳林公式**。常见必备展开式（$x \\to 0$）：

- $\\sin x = x - \\frac{x^3}{3!} + \\frac{x^5}{5!} + o(x^5)$
- $\\cos x = 1 - \\frac{x^2}{2!} + \\frac{x^4}{4!} + o(x^4)$
- $e^x = 1 + x + \\frac{x^2}{2!} + \\frac{x^3}{3!} + o(x^3)$
- $\\ln(1+x) = x - \\frac{x^2}{2} + \\frac{x^3}{3} + o(x^3)$

## 2. 上下同阶原则与高频误区

计算极限 $\\lim_{x \\to 0} \\frac{\\sin x - x}{x^3}$ 时，如果盲目用 $\\sin x \\sim x$ 直接代换，会得到错误结果 $0$。原因在于加减法中一阶主部恰好相消，必须展开到与分母同阶（$3$ 阶）：

$$\\lim_{x \\to 0} \\frac{\\left(x - \\frac{x^3}{6} + o(x^3)\\right) - x}{x^3} = -\\frac{1}{6}$$

> **边界警示**：佩亚诺余项 $o(x^n)$ 只刻画 $x \\to 0$ 时的局部趋势，**不能用于估计具体点（如 $x = 0.5$）的数值截断误差**；需要定量误差上界时，必须使用带拉格朗日余项 $R_n(x) = \\frac{f^{(n+1)}(\\xi)}{(n+1)!}(x-x_0)^{n+1}$。

## 3. 向量点积与方差缩放（跨学科预备）

对于独立同分布的随机变量 $q_i, k_i$（均值 $0$、方差 $1$），长度为 $d_k$ 的向量点积 $q \\cdot k = \\sum_{i=1}^{d_k} q_i k_i$ 满足方差线性叠加：

$$\\mathrm{Var}(q \\cdot k) = \\sum_{i=1}^{d_k} \\mathrm{Var}(q_i k_i) = d_k, \\quad \\mathrm{Std}(q \\cdot k) = \\sqrt{d_k}$$

因此将点积除以 $\\sqrt{d_k}$ 才能把方差归一化回 $1$（该结论在深度学习的 Scaled Dot-Product Attention 中直接复用）。
`;

const CS_NET_LECTURE_MD = `# 数据结构与计算机网络 · 递归调用栈与 HTTP 重定向

## 1. 递归函数的两个必要条件

任何能够正常终止的递归函数都必须同时满足：

1. **可达的终止条件（Base Case）**：存在无需继续递归就能直接返回的边界分支；
2. **规模严格收敛**：每一次递归调用都必须使子问题规模严格逼近终止条件。

\`\`\`python
def factorial(n: int) -> int:
    if n < 0:
        raise ValueError("n must be non-negative")
    if n <= 1:          # Base Case
        return 1
    return n * factorial(n - 1)  # 每次调用在调用栈压入新栈帧
\`\`\`

当缺少 Base Case 或输入落入无法到达 Base Case 的区域（如对仅写 \`n == 0\` 的函数传入负数）时，调用栈持续压栈最终触发 \`StackOverflowError\` / \`RecursionError\`。

## 2. HTTP 301 / 302 / 307 重定向语义边界

| 状态码 | 语义 | 浏览器缓存行为 | POST 方法是否保证不变 |
| :--- | :--- | :--- | :--- |
| \`301 Moved Permanently\` | 永久重定向 | 默认强缓存，搜索引擎更新权重 | 历史客户端常被改为 GET |
| \`302 Found\` | 临时重定向 | 默认不长期缓存 | 历史客户端常被改为 GET |
| \`307 Temporary Redirect\` | 严格临时重定向 | 不长期缓存 | **强制保持原请求方法与 Body** |

> **工程踩坑点**：接口表单提交若需临时跳转且保留 \`POST\` 请求体，绝不能随手返回 \`302\`，而应显式使用 \`307\`。
`;

const PAPER_EXCERPT_MD = `# Reading Note · Attention Is All You Need (Section 3.2.1)

## 1. Scaled Dot-Product Attention

We call our particular attention **"Scaled Dot-Product Attention"**. The input consists of queries and keys of dimension $d_k$, and values of dimension $d_v$. We compute the dot products of the query with all keys, divide each by $\\sqrt{d_k}$, and apply a softmax function to obtain the weights on the values.

$$\\mathrm{Attention}(Q, K, V) = \\mathrm{softmax}\\left(\\frac{QK^\\top}{\\sqrt{d_k}}\\right)V$$

## 2. Why Scaling by $\\sqrt{d_k}$ Matters

While for small values of $d_k$ additive attention and dot-product attention perform similarly, additive attention outperforms dot-product attention without scaling for larger values of $d_k$. We suspect that for large values of $d_k$, the dot products grow large in magnitude, pushing the **softmax function** into regions where it has **extremely small gradients**.

To counteract this effect, we scale the dot products by $\\frac{1}{\\sqrt{d_k}}$. Assuming the components of $q$ and $k$ are independent random variables with mean $0$ and variance $1$, their dot product $q \\cdot k = \\sum_{i=1}^{d_k} q_i k_i$ has mean $0$ and variance $d_k$.
`;

export function buildStarterCourseBundles(now = Date.now()): StarterCourseBundle[] {
  const calcCourseId = 'course_stem_calculus';
  const csCourseId = 'course_stem_csnet';
  const paperCourseId = 'course_lang_attention';

  const calcDraft = parsePlainTextContent(CALCULUS_LECTURE_MD, '泰勒公式与高阶无穷小讲义.md');
  const calcDoc: ReferenceDocument = {
    ...calcDraft,
    id: 'doc_starter_calculus',
    sessionId: '',
    courseId: calcCourseId,
    outline: [
      {
        id: 'kp_calc_1',
        title: '带佩亚诺余项的泰勒公式',
        summary: '在 x0 邻域内按导数展开并保留局部高阶无穷小 o((x-x0)^n)',
        location: '1. 带佩亚诺余项的泰勒公式',
      },
      {
        id: 'kp_calc_2',
        title: '上下同阶展开原则',
        summary: '加减法不可盲目等价无穷小代换，需展开至与分母同阶',
        location: '2. 上下同阶原则与高频误区',
      },
      {
        id: 'kp_calc_3',
        title: '佩亚诺余项与拉格朗日余项边界',
        summary: '佩亚诺用于局部极限，定量截断误差估值必须用拉格朗日余项',
        location: '2. 上下同阶原则与高频误区',
      },
      {
        id: 'kp_calc_4',
        title: '独立随机变量点积方差缩放',
        summary: 'd_k 维独立变量点积方差为 d_k，标准差为 √d_k',
        location: '3. 向量点积与方差缩放（跨学科预备）',
      },
    ],
    createdAt: now - 3600 * 1000 * 5,
  };

  const csDraft = parsePlainTextContent(CS_NET_LECTURE_MD, '递归调用栈与HTTP状态码讲义.md');
  const csDoc: ReferenceDocument = {
    ...csDraft,
    id: 'doc_starter_csnet',
    sessionId: '',
    courseId: csCourseId,
    outline: [
      {
        id: 'kp_cs_1',
        title: '递归终止条件（Base Case）',
        summary: '必须存在可达的终止分支且参数规模严格向其收敛',
        location: '1. 递归函数的两个必要条件',
      },
      {
        id: 'kp_cs_2',
        title: '调用栈帧与栈溢出机制',
        summary: '每次未返回递归均占用独立栈帧，无限压栈导致 StackOverflow',
        location: '1. 递归函数的两个必要条件',
      },
      {
        id: 'kp_cs_3',
        title: 'HTTP 301 / 302 / 307 语义区别',
        summary: '301 永久缓存，302 临时但不保 POST，307 严格保留原请求方法',
        location: '2. HTTP 301 / 302 / 307 重定向语义边界',
      },
    ],
    createdAt: now - 3600 * 1000 * 3,
  };

  const paperDraft = parsePlainTextContent(PAPER_EXCERPT_MD, 'Attention-Is-All-You-Need-Excerpt.md');
  const paperDoc: ReferenceDocument = {
    ...paperDraft,
    id: 'doc_starter_paper',
    sessionId: '',
    courseId: paperCourseId,
    outline: [
      {
        id: 'kp_att_1',
        title: 'Scaled Dot-Product Attention',
        summary: 'QK^T 除以 √d_k 后做 softmax 权重归一化并与 V 相乘',
        location: '1. Scaled Dot-Product Attention',
      },
      {
        id: 'kp_att_2',
        title: 'Variance Scaling & Softmax Saturation',
        summary: '高维点积方差按 d_k 增长会导致 softmax 饱和、梯度极小',
        location: '2. Why Scaling by √d_k Matters',
      },
    ],
    createdAt: now - 3600 * 1000,
  };

  const calcBundle: StarterCourseBundle = {
    course: {
      id: calcCourseId,
      name: '高等数学 · 极限与泰勒展开',
      code: 'MATH-101',
      category: 'stem',
      accentColor: '#b45309',
      description: '微积分核心推导、高阶无穷小边界排雷与概率点积缩放预备。',
      createdAt: now - 3600 * 1000 * 5,
      updatedAt: now - 1000 * 60 * 30,
    },
    documents: [calcDoc],
    annotations: [
      {
        id: 'ann_starter_peano',
        courseId: calcCourseId,
        documentId: calcDoc.id,
        documentName: calcDoc.fileName,
        location: '2. 上下同阶原则与高频误区',
        quote: '佩亚诺余项 o(x^n) 只刻画 x -> 0 时的局部趋势，不能用于估计具体点的数值截断误差',
        translation: 'Peano Remainder (Local Asymptotic Form)',
        explanation: '求极限看局部阶数用佩亚诺；算误差上界必须换拉格朗日余项。',
        note: '考前极易混淆：不能拿 o(x^n) 当具体误差值！',
        kind: 'formula',
        isTerm: true,
        helpLevel: 'L2',
        createdAt: now - 3600 * 1000 * 4,
        updatedAt: now - 3600 * 1000 * 4,
      },
    ],
    reviewCards: [
      createReviewCard({
        courseId: calcCourseId,
        sourceType: 'annotation',
        sourceId: 'ann_starter_peano',
        frontPrompt: '为什么求 $\\lim_{x\\to 0}\\frac{\\sin x - x}{x^3}$ 时不能直接用 $\\sin x \\sim x$？佩亚诺余项和拉格朗日余项的适用边界区别是什么？',
        backReference: '加减法中一阶主部相消必须展开至与分母同阶（3阶），得 $-1/6$；佩亚诺余项仅用于局部极限，定量误差上界须用拉格朗日余项。',
        sourceLocation: '泰勒公式与高阶无穷小讲义.md · 第 2 节',
        dueNow: true,
        now,
      }),
    ],
  };

  const csBundle: StarterCourseBundle = {
    course: {
      id: csCourseId,
      name: '数据结构与计算机网络',
      code: 'CS-204',
      category: 'stem',
      accentColor: '#0f766e',
      description: '递归调用栈帧剖析、HTTP 301/302/307 协议语义与代码边界检验。',
      createdAt: now - 3600 * 1000 * 3,
      updatedAt: now - 1000 * 60 * 15,
    },
    documents: [csDoc],
    annotations: [
      {
        id: 'ann_starter_basecase',
        courseId: csCourseId,
        documentId: csDoc.id,
        documentName: csDoc.fileName,
        location: '1. 递归函数的两个必要条件',
        quote: '可达的终止条件（Base Case）+ 规模严格收敛',
        translation: 'Reachable Base Case & Strict Convergence',
        explanation: '缺少可达 Base Case 会导致调用栈持续压栈触发 StackOverflowError。',
        note: '写递归前先检查边界输入（如 n < 0）。',
        kind: 'note',
        isTerm: true,
        helpLevel: 'L1',
        createdAt: now - 3600 * 1000 * 2,
        updatedAt: now - 3600 * 1000 * 2,
      },
    ],
    reviewCards: [
      createReviewCard({
        courseId: csCourseId,
        sourceType: 'annotation',
        sourceId: 'ann_starter_basecase',
        frontPrompt: '为什么接口表单临时跳转需要保留 POST 请求体时，不能用 `302` 而要选 `307`？',
        backReference: '`302 Found` 在历史浏览器实现中常将 POST 改为 GET 丢弃请求体；`307 Temporary Redirect` 严格保证原方法与 Body 不变。',
        sourceLocation: '递归调用栈与HTTP状态码讲义.md · 第 2 节',
        dueNow: true,
        now: now - 1000,
      }),
    ],
  };

  const paperBundle: StarterCourseBundle = {
    course: {
      id: paperCourseId,
      name: '外文科研文献精读 · Transformer',
      code: 'AI-302',
      category: 'language',
      accentColor: '#4338ca',
      description: '双语对照精读经典英文论文、积累学术术语并跨课关联《高等数学》方差推导。',
      createdAt: now - 3600 * 1000,
      updatedAt: now - 1000 * 60 * 5,
    },
    documents: [paperDoc],
    annotations: [
      {
        id: 'ann_starter_scaled_att',
        courseId: paperCourseId,
        documentId: paperDoc.id,
        documentName: paperDoc.fileName,
        location: '2. Why Scaling by √d_k Matters',
        quote: 'pushing the softmax function into regions where it has extremely small gradients',
        translation: '将 softmax 函数推入梯度极小的饱和区域',
        explanation: '当点积量级过大，softmax 分布趋近 one-hot，反向传播梯度趋近 0。',
        note: '可关联《高等数学》第 3 节方差线性叠加结论！',
        kind: 'term',
        isTerm: true,
        helpLevel: 'L2',
        createdAt: now - 1800 * 1000,
        updatedAt: now - 1800 * 1000,
      },
    ],
    reviewCards: [],
  };

  return [calcBundle, csBundle, paperBundle];
}
