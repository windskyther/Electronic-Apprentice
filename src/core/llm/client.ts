import type { z } from 'zod';
import type { ChatMessage } from '../prompts/index.js';

export interface LLMConfig {
  baseUrl: string;
  apiKey: string;
  model: string;
  temperature?: number;
  /** Optional custom fetch (e.g. tauri-plugin-http in Phase 3 or mock fetch in tests) */
  fetchImpl?: typeof fetch;
}

export interface CompleteJsonOptions {
  temperature?: number;
  maxRetries?: number;
}

export interface LLMClient {
  completeJson<T>(
    messages: ChatMessage[],
    schema: z.ZodType<T, z.ZodTypeDef, unknown>,
    options?: CompleteJsonOptions
  ): Promise<T>;
}

/**
 * Extracts a JSON object from raw LLM output, tolerating markdown fences or stray text.
 */
export function extractJsonObject(raw: string): unknown {
  const trimmed = raw.trim();

  // 1. Direct parse
  try {
    return JSON.parse(trimmed);
  } catch {
    // continue
  }

  // 2. Fenced code block ```json ... ```
  const fenceMatch = /```(?:json)?\s*([\s\S]*?)```/i.exec(trimmed);
  if (fenceMatch?.[1]) {
    try {
      return JSON.parse(fenceMatch[1].trim());
    } catch {
      // continue
    }
  }

  // 3. First outermost { ... } slice
  const firstBrace = trimmed.indexOf('{');
  const lastBrace = trimmed.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    const candidate = trimmed.slice(firstBrace, lastBrace + 1);
    return JSON.parse(candidate);
  }

  throw new Error(`无法从模型响应中解析 JSON：${trimmed.slice(0, 200)}`);
}

interface ChatCompletionResponse {
  choices?: Array<{
    message?: {
      content?: string | null;
    };
  }>;
  error?: {
    message?: string;
  };
}

export class OpenAICompatibleClient implements LLMClient {
  private readonly config: LLMConfig;

  constructor(config: LLMConfig) {
    this.config = {
      ...config,
      baseUrl: config.baseUrl.replace(/\/+$/, ''),
    };
  }

  private async requestRaw(
    messages: ChatMessage[],
    temperature: number,
    useJsonMode: boolean
  ): Promise<string> {
    const fetchFn = this.config.fetchImpl ?? globalThis.fetch;
    const url = `${this.config.baseUrl}/chat/completions`;

    const body: Record<string, unknown> = {
      model: this.config.model,
      messages,
      temperature,
    };
    if (useJsonMode) {
      body.response_format = { type: 'json_object' };
    }

    const res = await fetchFn(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.config.apiKey || 'ollama'}`,
      },
      body: JSON.stringify(body),
    });

    const text = await res.text();
    if (!res.ok) {
      // Some OpenAI-compatible endpoints reject response_format; fallback cleanly once
      if (useJsonMode && res.status === 400 && /response_format|json_object/i.test(text)) {
        return this.requestRaw(messages, temperature, false);
      }
      throw new Error(`LLM API 请求失败 (${res.status}): ${text.slice(0, 300)}`);
    }

    const parsed = JSON.parse(text) as ChatCompletionResponse;
    const content = parsed.choices?.[0]?.message?.content;
    if (!content) {
      throw new Error(`LLM 响应内容为空: ${text.slice(0, 200)}`);
    }
    return content;
  }

  async completeJson<T>(
    messages: ChatMessage[],
    schema: z.ZodType<T, z.ZodTypeDef, unknown>,
    options: CompleteJsonOptions = {}
  ): Promise<T> {
    const temperature = options.temperature ?? this.config.temperature ?? 0.2;
    const maxRetries = options.maxRetries ?? 1;

    let workingMessages = [...messages];
    let lastError: unknown;

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        const raw = await this.requestRaw(workingMessages, temperature, true);
        const json = extractJsonObject(raw);
        const result = schema.safeParse(json);
        if (result.success) {
          return result.data;
        }
        lastError = new Error(`JSON Schema 校验失败: ${result.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')}`);
        workingMessages = [
          ...messages,
          { role: 'assistant', content: raw },
          {
            role: 'user',
            content: `你输出的 JSON 不符合 Schema 要求：${(lastError as Error).message}。请仅输出修正后的合法 JSON。`,
          },
        ];
      } catch (err) {
        lastError = err;
        if (attempt === maxRetries) break;
      }
    }

    throw lastError instanceof Error ? lastError : new Error(String(lastError));
  }
}
