import type { ChatMessage, ChatMessageContentPart } from '../prompts/index.js';

export interface RedactionSummary {
  text: string;
  count: number;
  categories: string[];
}

const REDACTION_RULES: Array<{ name: string; label: string; pattern: RegExp }> = [
  // Chinese 18-digit resident ID
  {
    name: 'id_card',
    label: 'ID_CARD',
    pattern: /\b[1-9]\d{5}(?:19|20)\d{2}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])\d{3}[\dXx]\b/g,
  },
  // Email addresses
  {
    name: 'email',
    label: 'EMAIL',
    pattern: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g,
  },
  // Mainland China mobile numbers (11 digits starting with 13-19)
  {
    name: 'phone',
    label: 'PHONE',
    pattern: /(?<!\d)1[3-9]\d{9}(?!\d)/g,
  },
  // Explicit Chinese student ID declarations (e.g. 学号：2023123456)
  {
    name: 'student_id',
    label: 'STUDENT_ID',
    pattern: /(?:学号|Student\s*ID)\s*[：:=]?\s*[A-Za-z0-9-]{6,18}/gi,
  },
];

/**
 * Redacts personal identifiers (student ID, phone, email, resident ID) on-device
 * before sending prompts to remote cloud LLM endpoints.
 */
export function redactSensitiveText(input: string): RedactionSummary {
  if (!input) return { text: input, count: 0, categories: [] };
  let out = input;
  let totalCount = 0;
  const hitCats = new Set<string>();

  for (const rule of REDACTION_RULES) {
    let idx = 0;
    out = out.replace(rule.pattern, (match) => {
      idx += 1;
      totalCount += 1;
      hitCats.add(rule.name);
      if (rule.name === 'student_id') {
        const prefix = /^[^：:=0-9A-Za-z]*(?:学号|Student\s*ID)\s*[：:=]?\s*/i.exec(match)?.[0] ?? '';
        return `${prefix}[${rule.label}_${idx}]`;
      }
      return `[${rule.label}_${idx}]`;
    });
  }

  return {
    text: out,
    count: totalCount,
    categories: Array.from(hitCats),
  };
}

export function redactChatMessages(messages: ChatMessage[]): {
  messages: ChatMessage[];
  redactedCount: number;
} {
  let redactedCount = 0;
  const next = messages.map((m): ChatMessage => {
    if (typeof m.content === 'string') {
      const res = redactSensitiveText(m.content);
      redactedCount += res.count;
      return res.count > 0 ? { ...m, content: res.text } : m;
    }
    const nextParts: ChatMessageContentPart[] = m.content.map((part) => {
      if (part.type !== 'text') return part;
      const res = redactSensitiveText(part.text);
      redactedCount += res.count;
      return res.count > 0 ? { ...part, text: res.text } : part;
    });
    return { ...m, content: nextParts };
  });
  return { messages: next, redactedCount };
}
