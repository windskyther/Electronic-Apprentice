import type { z } from 'zod';
import type { IsolatedExamBrainView } from '../brain/reducer.js';
import type {
  ApprenticeChatReply,
  ApprenticeExamAnswer,
  BrainExtractionPatch,
  ExamDiagnosis,
} from '../brain/schema.js';
import type { ChatMessage } from '../prompts/index.js';
import type { LLMClient } from './client.js';

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function extractUserBlock(content: string, startMarker: string, endMarker?: string): string {
  const start = content.indexOf(startMarker);
  if (start === -1) return content;
  const sliced = content.slice(start + startMarker.length);
  if (!endMarker) return sliced.trim();
  const end = sliced.indexOf(endMarker);
  return (end === -1 ? sliced : sliced.slice(0, end)).trim();
}

function tryParseEmbeddedBrain(userContent: string): IsolatedExamBrainView | null {
  const match = /BRAIN_JSON）：\s*(\{[\s\S]*?\})\n\n/.exec(userContent);
  if (!match?.[1]) return null;
  try {
    return JSON.parse(match[1]) as IsolatedExamBrainView;
  } catch {
    return null;
  }
}

/**
 * Zero-API-Key interactive Demo Simulator.
 * Allows judges and first-time users to experience the full teach -> flawed brain ->
 * blind exam -> source traceback -> correction -> pass loop without configuring a key.
 */
export class DemoSimulatorClient implements LLMClient {
  async completeJson<T>(
    messages: ChatMessage[],
    schema: z.ZodType<T, z.ZodTypeDef, unknown>
  ): Promise<T> {
    await delay(350);
    const sys = messages[0]?.content ?? '';
    const user = messages[1]?.content ?? '';

    if (sys.includes('前置知识初始化器')) {
      return schema.parse(this.simulateFoundationSeed(user));
    }
    if (sys.includes('大脑记录官')) {
      const isFreeTalk = sys.includes('自由漫谈');
      const patch = this.simulateExtractor(user, isFreeTalk);
      const brain = tryParseEmbeddedBrain(user);
      if (
        isFreeTalk &&
        (!brain?.subject || brain.subject === '自由漫谈') &&
        !patch.suggestedTitle &&
        patch.upsertConcepts.length > 0
      ) {
        patch.suggestedTitle = patch.upsertConcepts[0].label.slice(0, 14);
      }
      return schema.parse(patch);
    }
    if (sys.includes('正在跟老师学') || sys.includes('正在自由漫谈模式里')) {
      return schema.parse(this.simulateTeachReply(user, sys.includes('自由漫谈')));
    }
    if (sys.includes('封闭世界逻辑执行器')) {
      return schema.parse(this.simulateExamAnswer(user));
    }
    if (sys.includes('文档考点提炼官')) {
      return schema.parse(this.simulateDocumentOutline(user));
    }
    if (sys.includes('出题考官')) {
      return schema.parse(this.simulateQuestionGen(user));
    }
    return schema.parse(this.simulateExaminer(user));
  }

  private simulateFoundationSeed(userContent: string): BrainExtractionPatch {
    const subject = extractUserBlock(userContent, '学科课题：', '\n学生初始等级') || '本课题';
    const isAdvanced = userContent.includes('进阶');
    if (isAdvanced) {
      return {
        upsertConcepts: [
          {
            label: `${subject.slice(0, 8)}核心定义`,
            understanding: '已了解该主题的基本术语与常规定义',
            confidence: 0.88,
            status: 'solid',
          },
          {
            label: '常规应用前提',
            understanding: '掌握标准教科书情境下的基础推导框架',
            confidence: 0.85,
            status: 'solid',
          },
        ],
        upsertRules: [
          {
            statement: '在标准常规条件下，可以直接套用该主题的基本定义进行分析',
            condition: '常规标准前提',
            relatedConceptLabels: [`${subject.slice(0, 8)}核心定义`, '常规应用前提'],
          },
        ],
        removeRuleIds: [],
        upsertGaps: [
          {
            question: '这个规律在极端边界或反直觉场景下什么时候会失效？',
            relatedConceptLabels: ['常规应用前提'],
          },
        ],
        resolveGapIds: [],
        extractionNotes: '演示模式：进阶前置知识',
      };
    }

    return {
      upsertConcepts: [
        {
          label: `${subject.slice(0, 8)}基础常识`,
          understanding: '了解入门名词，但还不清楚背后的核心机制',
          confidence: 0.8,
          status: 'solid',
        },
      ],
      upsertRules: [
        {
          statement: '已认识本课题涉及的基础名词，准备学习核心因果规律',
          condition: '入门前置',
          relatedConceptLabels: [`${subject.slice(0, 8)}基础常识`],
        },
      ],
      removeRuleIds: [],
      upsertGaps: [
        {
          question: '这里面最核心的原理和适用边界是什么？',
          relatedConceptLabels: [`${subject.slice(0, 8)}基础常识`],
        },
      ],
      resolveGapIds: [],
      extractionNotes: '演示模式：初阶前置知识',
    };
  }

  private simulateExtractor(userContent: string, isFreeTalk = false): BrainExtractionPatch {
    const brain = tryParseEmbeddedBrain(userContent);
    const teaching = userContent.includes('老师刚刚聊的内容：')
      ? extractUserBlock(userContent, '老师刚刚聊的内容：\n"""', '"""')
      : extractUserBlock(userContent, '老师刚刚讲的内容：\n"""', '"""');
    const existingRuleIds = brain?.rules.map((r) => r.id) ?? [];

    // Free-talk noise filter: pure chitchat / short acknowledgement skips graph noise
    if (
      isFreeTalk &&
      teaching.trim().length <= 14 &&
      /^(你好|嗨|哈喽|hi|hello|哈哈|对对对|没错|是的|嗯嗯|好的|行|可以|对呀|差不多)/i.test(
        teaching.trim()
      )
    ) {
      return {
        upsertConcepts: [],
        upsertRules: [],
        removeRuleIds: [],
        upsertGaps: [],
        resolveGapIds: [],
        suggestedTitle: null,
        extractionNotes: '自由漫谈演示：静默跳过寒暄',
      };
    }

    const autoTitle =
      isFreeTalk && (!brain?.subject || brain.subject === '自由漫谈')
        ? teaching
            .replace(/[，。！？、：\s""'']+/g, ' ')
            .trim()
            .split(' ')[0]
            ?.slice(0, 12) || '自由漫谈'
        : null;

    // 1. Physics: Newton's 1st Law
    if (/惯性|匀速直线|改变运动状态|摩擦力.*导致/.test(teaching)) {
      return {
        upsertConcepts: [
          {
            label: '牛顿第一定律（惯性）',
            understanding: '合外力为零（无摩擦）时物体保持匀速直线运动或静止',
            confidence: 0.92,
            status: 'solid',
          },
          {
            label: '力的作用',
            understanding: '力是改变运动状态的原因，而不是维持运动的原因',
            confidence: 0.9,
            status: 'solid',
          },
        ],
        upsertRules: [
          {
            statement: '物体在不受外力（或合外力为零、无摩擦）时，将因惯性保持匀速直线运动或静止状态永不停止',
            condition: '合外力为零且无摩擦力',
            relatedConceptLabels: ['牛顿第一定律（惯性）', '力的作用'],
          },
        ],
        removeRuleIds: existingRuleIds,
        upsertGaps: [],
        resolveGapIds: (brain as unknown as { openGaps?: Array<{ id: string }> })?.openGaps?.map((g) => g.id) ?? [],
        extractionNotes: '演示模式：已纠正为牛顿第一定律完整表述',
      };
    }

    if (/不受力.*停|一直.*力|力.*推.*才能|慢慢停/.test(teaching)) {
      return {
        upsertConcepts: [
          {
            label: '力与运动',
            understanding: '物体需要持续受力推着才能运动，不受力就会自己慢慢停下来',
            confidence: 0.72,
            status: 'vague',
          },
        ],
        upsertRules: [
          {
            statement: '物体一旦不受外力推动，就会逐渐减速并最终停下来',
            condition: '未说明适用边界',
            relatedConceptLabels: ['力与运动'],
          },
        ],
        removeRuleIds: [],
        upsertGaps: [
          {
            question: '如果没有摩擦力（比如绝对光滑的冰面），不受力也会自己停下来吗？',
            relatedConceptLabels: ['力与运动'],
          },
        ],
        resolveGapIds: [],
        extractionNotes: '演示模式：忠实保留了“力维持运动”的错误直觉',
      };
    }

    // 2. CS: Recursion
    if (/终止条件|基准条件|base\s*case|栈溢出|收敛|if\s*判断/i.test(teaching)) {
      return {
        upsertConcepts: [
          {
            label: '递归与基准条件',
            understanding: '递归必须包含明确的终止条件（Base Case）并向其收敛，否则会无限压栈导致栈溢出',
            confidence: 0.92,
            status: 'solid',
          },
        ],
        upsertRules: [
          {
            statement: '递归函数缺少终止条件（Base Case）时会陷入无限调用，导致调用栈溢出（Stack Overflow）报错',
            condition: '编写任意递归函数时',
            relatedConceptLabels: ['递归与基准条件'],
          },
        ],
        removeRuleIds: existingRuleIds,
        upsertGaps: [],
        resolveGapIds: (brain as unknown as { openGaps?: Array<{ id: string }> })?.openGaps?.map((g) => g.id) ?? [],
        extractionNotes: '演示模式：已补充递归终止条件与栈溢出机制',
      };
    }

    if (/递归|自己调用自己|fact\(n\s*-\s*1\)/.test(teaching)) {
      return {
        upsertConcepts: [
          {
            label: '递归函数',
            understanding: '函数在内部直接调用自己就能一层层自动算出结果',
            confidence: 0.7,
            status: 'vague',
          },
        ],
        upsertRules: [
          {
            statement: '只要在函数体内调用自身，程序就会自动逐层算出并返回最终结果',
            condition: '未说明适用边界',
            relatedConceptLabels: ['递归函数'],
          },
        ],
        removeRuleIds: [],
        upsertGaps: [
          {
            question: '函数一直调用自己，电脑是怎么知道什么时候该停下来的呢？',
            relatedConceptLabels: ['递归函数'],
          },
        ],
        resolveGapIds: [],
        extractionNotes: '演示模式：忠实记录遗漏 Base Case 的递归理解',
      };
    }

    // 3. English: Subjunctive
    if (/虚拟语气|事实相反|were/i.test(teaching)) {
      return {
        upsertConcepts: [
          {
            label: 'if 虚拟语气',
            understanding: '表示与现在事实相反的假设时，从句 be 动词无论主语是谁统一用 were',
            confidence: 0.92,
            status: 'solid',
          },
        ],
        upsertRules: [
          {
            statement: '与现在事实相反的 if 虚拟条件句中，be 动词统一使用 were（如 If I were a bird）',
            condition: '与现在事实相反的非真实假设',
            relatedConceptLabels: ['if 虚拟语气'],
          },
        ],
        removeRuleIds: existingRuleIds,
        upsertGaps: [],
        resolveGapIds: (brain as unknown as { openGaps?: Array<{ id: string }> })?.openGaps?.map((g) => g.id) ?? [],
        extractionNotes: '演示模式：已区分真实条件句与虚拟语气边界',
      };
    }

    if (/if|主语.*I.*am|be\s*动词.*am/i.test(teaching)) {
      return {
        upsertConcepts: [
          {
            label: 'if 条件句',
            understanding: '看到 if 且主语是 I 时，be 动词一律填 am',
            confidence: 0.75,
            status: 'vague',
          },
        ],
        upsertRules: [
          {
            statement: '在 if 引导的从句中，主语是 I 时 be 动词一律填 am',
            condition: '未说明适用边界',
            relatedConceptLabels: ['if 条件句'],
          },
        ],
        removeRuleIds: [],
        upsertGaps: [
          {
            question: '如果 if 后面说的是“假如我是一只鸟”这种不可能发生的事，也填 am 吗？',
            relatedConceptLabels: ['if 条件句'],
          },
        ],
        resolveGapIds: [],
        extractionNotes: '演示模式：仅记录泛化的 if+I->am 规则',
      };
    }

    // Generic fallback for any custom subject in Demo mode
    const shortSnippet = teaching.replace(/\s+/g, ' ').slice(0, 36);
    const label = teaching.split(/[，。！？、：\s]/).find((s) => s.length >= 2)?.slice(0, 10) || '核心概念';
    return {
      upsertConcepts: [
        {
          label,
          understanding: teaching.slice(0, 80),
          confidence: 0.65,
          status: 'vague',
        },
      ],
      upsertRules: [
        {
          statement: shortSnippet + (teaching.length > 36 ? '…' : ''),
          condition: '未说明适用边界',
          relatedConceptLabels: [label],
        },
      ],
      removeRuleIds: [],
      upsertGaps: [
        {
          question: `“${label}”在极端或反例情况下也一定成立吗？适用条件是什么？`,
          relatedConceptLabels: [label],
        },
      ],
      resolveGapIds: [],
      suggestedTitle: autoTitle,
      extractionNotes: '演示模式：通用字面抽取（接入真实模型后支持深度语义抽取）',
    };
  }

  private simulateTeachReply(userContent: string, isFreeTalk = false): ApprenticeChatReply {
    const brain = tryParseEmbeddedBrain(userContent);
    const latestRule = brain?.rules[brain.rules.length - 1];
    const openGap = brain?.unresolvedGaps[0];

    if (isFreeTalk) {
      if (openGap && latestRule) {
        return {
          reply: `哇有点意思！等等，照你刚才说的这么推下去的话——${openGap.question}`,
          emotion: 'curious',
          focusedGapId: openGap.id,
          readyForExam: false,
        };
      }
      if (latestRule) {
        return {
          reply: `哦——经你这么一说画面感一下子就出来了！原来关键在「${latestRule.condition}」，感觉这部分顺了不少，待会要不随手考我一题试试？`,
          emotion: 'aha',
          focusedGapId: null,
          readyForExam: true,
        };
      }
      return {
        reply: '哈哈我在听呢！刚看懂什么有意思的东西啦？随口给我讲讲呗。',
        emotion: 'curious',
        focusedGapId: null,
        readyForExam: false,
      };
    }

    if (openGap && latestRule) {
      return {
        reply: `诶，听起来挺顺的！照这个想法推下去的话——${openGap.question}`,
        emotion: 'confused',
        focusedGapId: openGap.id,
        readyForExam: false,
      };
    }
    if (latestRule) {
      return {
        reply: `哦——原来关键卡在「${latestRule.condition}」这儿！怪不得前面老觉得哪里怪怪的。我觉得这部分差不多吃透了，老师要不直接出题考考我？`,
        emotion: 'aha',
        focusedGapId: null,
        readyForExam: true,
      };
    }
    return {
      reply: '嗯嗯我在听呢老师，你可以直接拿个例子给我讲讲！',
      emotion: 'curious',
      focusedGapId: null,
      readyForExam: false,
    };
  }

  private simulateExamAnswer(userContent: string): ApprenticeExamAnswer {
    const brain = tryParseEmbeddedBrain(userContent);
    if (!brain || (brain.rules.length === 0 && brain.concepts.length === 0)) {
      return {
        canAnswer: false,
        missingKnowledge: '大脑还是空的，老师还没有教过这道题涉及的任何概念和规则',
        thoughtSteps: [],
        finalAnswer: '老师，这块内容还没教过我呢，我现在脑子里空空的，真做不出来。',
        confidence: 0,
        emotion: 'stuck',
      };
    }

    const rule = brain.rules[brain.rules.length - 1];
    const concept = brain.concepts[brain.concepts.length - 1];
    const usedRuleIds = rule ? [rule.id] : [];
    const usedConceptIds = concept ? [concept.id] : [];

    // Check if rule has corrected science vs flawed rule
    if (rule && /不受外力.*减速|最终停下来/.test(rule.statement)) {
      return {
        canAnswer: true,
        missingKnowledge: null,
        thoughtSteps: [
          {
            step: `题目里冰壶推出去后不再施力，我按老师教的规则 ${rule.id}：${rule.statement}`,
            usedRuleIds,
            usedConceptIds,
            isGuess: false,
          },
        ],
        finalAnswer: '冰壶脱手后不再受力推动，按老师讲的规律，它会自己慢慢减速并最终停下来。',
        confidence: 0.88,
        emotion: 'confident',
      };
    }

    if (rule && /匀速直线运动/.test(rule.statement)) {
      return {
        canAnswer: true,
        missingKnowledge: null,
        thoughtSteps: [
          {
            step: `题目满足「${rule.condition}」，根据规则 ${rule.id}，物体因惯性不会停下`,
            usedRuleIds,
            usedConceptIds,
            isGuess: false,
          },
        ],
        finalAnswer: '因为冰面绝对光滑无摩擦且不再受外力，冰壶会因惯性一直保持匀速直线运动永不停止！',
        confidence: 0.95,
        emotion: 'confident',
      };
    }

    if (rule && /自动逐层算出/.test(rule.statement)) {
      return {
        canAnswer: true,
        missingKnowledge: null,
        thoughtSteps: [
          {
            step: `根据老师教的规则 ${rule.id}，只要函数调用自己就会自动算出结果，不需要别的判断`,
            usedRuleIds,
            usedConceptIds,
            isGuess: false,
          },
        ],
        finalAnswer: '没问题呀，只要写了调用自身，fact(5) 就会自动一层层算出 120 并返回结果！',
        confidence: 0.85,
        emotion: 'confident',
      };
    }

    if (rule && /栈溢出|Stack Overflow/i.test(rule.statement)) {
      return {
        canAnswer: true,
        missingKnowledge: null,
        thoughtSteps: [
          {
            step: `题目代码缺少 if 终止条件，套用规则 ${rule.id} 可知会无限调用自己`,
            usedRuleIds,
            usedConceptIds,
            isGuess: false,
          },
        ],
        finalAnswer: '因为缺少终止条件（Base Case），fact(5) 会陷入无限递归调用，最终导致调用栈溢出（Stack Overflow）崩溃！',
        confidence: 0.95,
        emotion: 'confident',
      };
    }

    if (rule && /一律填\s*am/i.test(rule.statement)) {
      return {
        canAnswer: true,
        missingKnowledge: null,
        thoughtSteps: [
          {
            step: `句子里有 if 且主语是 I，按规则 ${rule.id} 应该填 am`,
            usedRuleIds,
            usedConceptIds,
            isGuess: false,
          },
        ],
        finalAnswer: '填 am！句子是 If I am a bird, I would fly across the sea.',
        confidence: 0.9,
        emotion: 'confident',
      };
    }

    if (rule && /were/i.test(rule.statement)) {
      return {
        canAnswer: true,
        missingKnowledge: null,
        thoughtSteps: [
          {
            step: `“我是一只鸟”与现在事实相反，符合规则 ${rule.id} 的非真实虚拟条件句`,
            usedRuleIds,
            usedConceptIds,
            isGuess: false,
          },
        ],
        finalAnswer: '应该填 were（If I were a bird...），因为这是与现在事实相反的虚拟语气！',
        confidence: 0.95,
        emotion: 'confident',
      };
    }

    return {
      canAnswer: true,
      missingKnowledge: null,
      thoughtSteps: [
        {
          step: `按老师教的规则 ${rule?.id ?? 'r1'}（${rule?.statement ?? concept?.understanding}）直接套用推理`,
          usedRuleIds,
          usedConceptIds,
          isGuess: false,
        },
      ],
      finalAnswer: `按刚才学的理解来推：${rule?.statement ?? concept?.understanding}。`,
      confidence: 0.7,
      emotion: 'unsure',
    };
  }

  private simulateExaminer(userContent: string): ExamDiagnosis {
    const brain = tryParseEmbeddedBrain(userContent);
    const ruleIds = brain?.rules.map((r) => r.id) ?? [];
    const conceptIds = brain?.concepts.map((c) => c.id) ?? [];
    const apprenticeBlock = extractUserBlock(userContent, '学生的考场作答：', '请输出判卷与错因溯源 JSON');
    const sourceMatch = /\[来源：([^\]]+)\]\n([^\n]+)/.exec(userContent);
    const documentReference = sourceMatch
      ? `${sourceMatch[1]}：${sourceMatch[2].slice(0, 48)}`
      : null;

    const passed =
      apprenticeBlock.includes('匀速直线运动永不停止') ||
      apprenticeBlock.includes('Stack Overflow') ||
      apprenticeBlock.includes('应该填 were');

    if (apprenticeBlock.includes('"canAnswer": false')) {
      return {
        isCorrect: false,
        score: 0,
        verdict: '未作答：学生大脑中尚无本题所需的知识点。',
        misconceptionSummary: '学生尚未学过该概念，因此如实交了白卷（零知识泄露）。',
        blamedRuleIds: [],
        blamedConceptIds: [],
        suggestedTeachingHint: '请先回到课堂，用自己的话把核心概念和适用边界讲给小悟。',
        documentReference,
      };
    }

    if (passed) {
      return {
        isCorrect: true,
        score: 96,
        verdict: '通关！学生严格依据你教过的正确规则与边界条件作答成功。',
        misconceptionSummary: null,
        blamedRuleIds: [],
        blamedConceptIds: [],
        suggestedTeachingHint: '讲得非常透彻，可以挑战下一道变式考题。',
        documentReference,
      };
    }

    return {
      isCorrect: false,
      score: 15,
      verdict: '答错了！学生忠实执行了你之前讲偏或漏掉边界条件的规则。',
      misconceptionSummary: '学生在脑中记下了缺少关键前提（或与科学事实相反）的规律，导致考场按字面套用翻车。',
      blamedRuleIds: ruleIds.slice(-1),
      blamedConceptIds: conceptIds.slice(-1),
      suggestedTeachingHint:
        '点击溯源原话卡片回到课堂，补充适用边界或纠正核心因果后再重考。',
      documentReference,
    };
  }

  private simulateDocumentOutline(userContent: string) {
    const blockRegex = /\[来源：[^·\]]+·\s*([^\]]+)\]\n([^\[]+)/g;
    const keyPoints: Array<{ id: string; title: string; summary: string; location: string }> = [];
    let match: RegExpExecArray | null;
    while ((match = blockRegex.exec(userContent)) !== null && keyPoints.length < 6) {
      const location = match[1].trim();
      const body = match[2].trim().replace(/\s+/g, ' ');
      const firstSentence = body.split(/[。！？\n]/).find((s) => s.trim().length >= 4)?.trim() || body.slice(0, 42);
      const isGenericLoc = /^(第\s*\d+\s*页|正文|文档正文|笔记正文)/.test(location);
      const title = isGenericLoc ? firstSentence.slice(0, 14) : location.slice(0, 18);
      keyPoints.push({
        id: `kp${keyPoints.length + 1}`,
        title,
        summary: firstSentence.slice(0, 48),
        location,
      });
    }
    if (keyPoints.length === 0) {
      keyPoints.push({
        id: 'kp1',
        title: '核心原理与边界',
        summary: '掌握核心概念定义及适用前提条件',
        location: '文档正文',
      });
    }
    return { keyPoints };
  }

  private simulateQuestionGen(userContent: string) {
    const firstSourceMatch = /\[来源：([^\]]+)\]/.exec(userContent);
    const sourceCitation = firstSourceMatch?.[1] ?? null;

    if (userContent.includes('当前脑内图谱（BRAIN_JSON）')) {
      const brain = tryParseEmbeddedBrain(userContent);
      const topConcept = brain?.concepts[brain.concepts.length - 1]?.label ?? brain?.subject ?? '刚才聊的概念';
      const topRule = brain?.rules[brain.rules.length - 1];
      return {
        questions: [
          {
            id: `live_q1_${Date.now()}`,
            prompt: `结合刚才聊到的「${topConcept}」，如果在真实场景里去掉默认前提，你刚才记住的规律（${topRule?.statement.slice(0, 24) ?? topConcept}）还成立吗？为什么？`,
            referenceAnswer: '需要严格核对核心前提与边界条件，脱离前提直接套用会导致错误结论。',
            keyPoints: ['准确运用核心机制', '识别并说明适用边界'],
            targetMisconception: '忽略隐含前提条件直接机械套用',
            sourceCitation,
          },
        ],
      };
    }

    const subject = extractUserBlock(userContent, '学科主题：', '\n老师提供的教材');
    return {
      questions: [
        {
          id: `demo_gen_q1_${Date.now()}`,
          prompt: `关于「${subject || '本课题'}」，如果把题干中的默认前提条件去掉，你刚才学的结论还能直接套用吗？为什么？`,
          referenceAnswer: '不能直接套用，必须先检查该规律成立的边界条件与隐含前提。',
          keyPoints: ['识别隐含前提', '说明边界失效后的后果'],
          targetMisconception: '忽略适用边界盲目套用结论',
          sourceCitation,
        },
        {
          id: `demo_gen_q2_${Date.now()}`,
          prompt: `请举一个与「${subject || '本课题'}」直觉相反的典型反例，并解释为什么常见直觉会出错。`,
          referenceAnswer: '需结合核心机制拆解日常直觉忽略的关键变量。',
          keyPoints: ['指出核心变量', '解释因果机制'],
          targetMisconception: '仅记住表面结论而未理解底层因果',
          sourceCitation,
        },
      ],
    };
  }
}
