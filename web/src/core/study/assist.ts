import { z } from 'zod';
import type { LLMClient } from '../llm/client.js';
import type { ChatMessage } from '../prompts/index.js';
import type { HelpLevel } from './types.js';

export type AssistMode = 'explain' | 'bilingual' | 'derivation_check';

export interface StudyAssistRequest {
  courseName: string;
  documentTitle: string;
  location: string;
  selectedText: string;
  surroundingContext?: string;
  mode: AssistMode;
  helpLevel: Exclude<HelpLevel, 'L3'>;
  userQuestion?: string;
  language?: 'zh' | 'en';
}

const TermItemSchema = z.object({
  term: z.preprocess((v) => (typeof v === 'string' && v.trim() ? v.trim() : '术语'), z.string()),
  translation: z.preprocess((v) => (typeof v === 'string' ? v.trim() : ''), z.string()),
  definition: z.preprocess((v) => (typeof v === 'string' ? v.trim() : ''), z.string()),
});

export const StudyAssistResultSchema = z.object({
  summary: z.preprocess(
    (v) => (typeof v === 'string' && v.trim() ? v.trim() : '已生成学习解析'),
    z.string()
  ),
  contentMarkdown: z.preprocess(
    (v) => (typeof v === 'string' && v.trim() ? v.trim() : '请结合上下文进一步思考关键前提条件。'),
    z.string()
  ),
  translation: z.preprocess(
    (v) => (typeof v === 'string' && v.trim() ? v.trim() : null),
    z.string().nullable()
  ),
  keyTerms: z.preprocess((v) => (Array.isArray(v) ? v : []), z.array(TermItemSchema)),
  selfCheckQuestion: z.preprocess(
    (v) =>
      typeof v === 'string' && v.trim()
        ? v.trim()
        : '你能用自己的话讲清楚这段内容成立的前提条件吗？',
    z.string()
  ),
});

export type StudyAssistResult = z.infer<typeof StudyAssistResultSchema>;

export function buildStudyAssistMessages(req: StudyAssistRequest): ChatMessage[] {
  const modeDesc =
    req.mode === 'bilingual'
      ? '双语专业精读与术语提炼：保留原文语境，输出地道准确的中文专业译文（translation），并提炼关键学术术语及学科定义。'
      : req.mode === 'derivation_check'
        ? '理工科公式与逻辑推导辅助：重点辨析公式符号含义、隐含前提、边界条件与常见跳步误区，数学公式一律使用 LaTeX（行内 $...$，独立 $$...$$）。'
        : '概念与重难点拆解：用直观清晰的结构帮学生理顺核心逻辑，理工科公式使用 LaTeX（$...$ / $$...$$），代码使用 fenced code block。';

  const levelRule =
    req.helpLevel === 'L1'
      ? '【帮助梯度 L1 · 仅思路启发】：绝对不要直接剧透完整答案或全套终极结论！只指出切入点、需要回忆的前置定理/概念，以及 2 个引导性思考问题，把独立思考的主动权留给学生。'
      : '【帮助梯度 L2 · 详细分步拆解】：给出清晰的逐步推导、反例对比与易错边界说明，同时在最后附带 1 道用于“电子学生反向检验”的精炼自查问题。';

  const isEn = req.language === 'en';
  return [
    {
      role: 'system',
      content: `你是 ge-fēra 的【学习精读助手】，专精大学理工科与跨学科专业阅读辅导。
任务模式：${modeDesc}
${levelRule}
输出语言：${isEn ? 'Respond in concise academic English (except translation if translating to/from Chinese).' : '使用简洁准确的中文回复。'}

请严格输出合法 JSON（不要输出 Markdown 外层包裹或多余说明）：
{
  "summary": "一句凝练核心结论（<= 40字）",
  "contentMarkdown": "支持 Markdown、LaTeX 公式（$...$ / $$...$$）与代码块的解析正文",
  "translation": "若为双语模式或选区含外文则给出精准中文译文，否则为 null",
  "keyTerms": [
    { "term": "原文术语/核心符号", "translation": "中文专业译名", "definition": "结合当前语境的一句话释义" }
  ],
  "selfCheckQuestion": "一道适合直接拿去考「电子学生」或检验自身是否真懂的自查题"
}`,
    },
    {
      role: 'user',
      content: `语言：${isEn ? 'en' : 'zh'}
课程：${req.courseName}
资料：${req.documentTitle}（${req.location}）
帮助梯度：${req.helpLevel}
辅助模式：${req.mode}
${req.userQuestion ? `学生追问：${req.userQuestion}\n` : ''}
选中原文：
"""
${req.selectedText.slice(0, 1800)}
"""
${
  req.surroundingContext
    ? `\n上下文参考：\n"""\n${req.surroundingContext.slice(0, 1200)}\n"""`
    : ''
}`,
    },
  ];
}

export class StudyAssistEngine {
  private readonly llm: LLMClient;

  constructor(llm: LLMClient) {
    this.llm = llm;
  }

  async assistSelection(req: StudyAssistRequest): Promise<StudyAssistResult> {
    const messages = buildStudyAssistMessages(req);
    return this.llm.completeJson(messages, StudyAssistResultSchema, {
      temperature: req.helpLevel === 'L1' ? 0.35 : 0.25,
    });
  }
}
