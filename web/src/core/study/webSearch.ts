/**
 * Lightweight web search adapter for ge-fēra chat.
 * - Supports DeepSeek official Search API (`POST https://api.deepseek.com/v1/tools/search`) & built-in `deepseek_web_search` tool
 * - Detects provider-native search endpoints (DeepSeek, Qwen DashScope, Zhipu GLM, OpenRouter, Perplexity)
 * - Supports optional Tavily (`tvly-...`) and Bocha (`sk-...`) API keys
 * - Provides zero-key fallback (Bing CN News RSS via native HTTP / dev proxy, plus CORS-safe OpenAlex & Wikipedia)
 */

export type NativeWebSearchProvider =
  | 'deepseek'
  | 'dashscope'
  | 'zhipu'
  | 'openrouter'
  | 'perplexity'
  | null;

export interface WebSearchResult {
  title: string;
  url: string;
  snippet: string;
}

export function detectNativeWebSearchProvider(baseUrl: string): NativeWebSearchProvider {
  const lower = baseUrl.trim().toLowerCase();
  if (!lower) return null;
  if (lower.includes('api.deepseek.com')) {
    return 'deepseek';
  }
  if (lower.includes('dashscope.aliyuncs.com') || lower.includes('dashscope-intl.aliyuncs.com')) {
    return 'dashscope';
  }
  if (lower.includes('open.bigmodel.cn') || lower.includes('api.z.ai')) {
    return 'zhipu';
  }
  if (lower.includes('openrouter.ai')) {
    return 'openrouter';
  }
  if (lower.includes('api.perplexity.ai')) {
    return 'perplexity';
  }
  return null;
}

/**
 * Applies provider-native web search parameters directly onto an OpenAI-compatible request body.
 * Returns true if a native search parameter was attached.
 */
export function applyNativeWebSearchParams(
  baseUrl: string,
  body: Record<string, unknown>
): boolean {
  const provider = detectNativeWebSearchProvider(baseUrl);
  if (provider === 'deepseek') {
    body.tools = [
      {
        type: 'deepseek_web_search',
        name: 'deepseek_web_search',
      },
    ];
    return true;
  }
  if (provider === 'dashscope') {
    body.enable_search = true;
    body.search_options = { enable_source: true };
    return true;
  }
  if (provider === 'zhipu') {
    body.tools = [
      {
        type: 'web_search',
        web_search: {
          enable: true,
          search_result: true,
        },
      },
    ];
    return true;
  }
  if (provider === 'openrouter') {
    if (typeof body.model === 'string' && !body.model.endsWith(':online')) {
      body.model = `${body.model}:online`;
    }
    return true;
  }
  if (provider === 'perplexity') {
    return true;
  }
  return false;
}

function stripHtmlTags(raw: string): string {
  return raw
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function parseBingRssItems(xml: string, limit = 5): WebSearchResult[] {
  const items: WebSearchResult[] = [];
  const itemRegex = /<item>([\s\S]*?)<\/item>/gi;
  let match: RegExpExecArray | null;
  while ((match = itemRegex.exec(xml)) !== null && items.length < limit) {
    const block = match[1];
    const titleMatch = block.match(/<title>([\s\S]*?)<\/title>/i);
    const linkMatch = block.match(/<link>([\s\S]*?)<\/link>/i);
    const descMatch = block.match(/<description>([\s\S]*?)<\/description>/i);
    const title = titleMatch ? stripHtmlTags(titleMatch[1]) : '';
    const url = linkMatch ? stripHtmlTags(linkMatch[1]) : '';
    const snippet = descMatch ? stripHtmlTags(descMatch[1]) : '';
    if (title && /^https?:\/\//i.test(url)) {
      items.push({ title, url, snippet: snippet.slice(0, 260) });
    }
  }
  return items;
}

async function searchWithDeepSeek(
  query: string,
  apiKey: string,
  fetchImpl: typeof fetch,
  limit: number
): Promise<WebSearchResult[]> {
  const res = await fetchImpl('https://api.deepseek.com/v1/tools/search', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      query: query.slice(0, 128),
      count: Math.min(Math.max(limit, 1), 10),
    }),
  });
  if (!res.ok) return [];
  const data = (await res.json()) as {
    results?: Array<{
      title?: string;
      url?: string;
      summary?: string;
      snippet?: string;
    }>;
  };
  return (data.results ?? [])
    .filter((r): r is { title: string; url: string; summary?: string; snippet?: string } =>
      Boolean(r.title && r.url)
    )
    .slice(0, limit)
    .map((r) => ({
      title: r.title.trim(),
      url: r.url.trim(),
      snippet: (r.summary || r.snippet || '').replace(/\s+/g, ' ').trim().slice(0, 320),
    }));
}

async function searchWithTavily(
  query: string,
  apiKey: string,
  fetchImpl: typeof fetch,
  limit: number
): Promise<WebSearchResult[]> {
  const res = await fetchImpl('https://api.tavily.com/search', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      api_key: apiKey,
      query,
      max_results: limit,
      search_depth: 'basic',
    }),
  });
  if (!res.ok) return [];
  const data = (await res.json()) as {
    results?: Array<{ title?: string; url?: string; content?: string }>;
  };
  return (data.results ?? [])
    .filter((r): r is { title: string; url: string; content?: string } => Boolean(r.title && r.url))
    .slice(0, limit)
    .map((r) => ({
      title: r.title.trim(),
      url: r.url.trim(),
      snippet: (r.content ?? '').replace(/\s+/g, ' ').trim().slice(0, 280),
    }));
}

async function searchWithBocha(
  query: string,
  apiKey: string,
  fetchImpl: typeof fetch,
  limit: number
): Promise<WebSearchResult[]> {
  const res = await fetchImpl('https://api.bochaai.com/v1/web-search', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      query,
      summary: true,
      count: limit,
    }),
  });
  if (!res.ok) return [];
  const data = (await res.json()) as {
    data?: {
      webPages?: {
        value?: Array<{ name?: string; url?: string; summary?: string; snippet?: string }>;
      };
    };
  };
  const pages = data.data?.webPages?.value ?? [];
  return pages
    .filter((p): p is { name: string; url: string; summary?: string; snippet?: string } =>
      Boolean(p.name && p.url)
    )
    .slice(0, limit)
    .map((p) => ({
      title: p.name.trim(),
      url: p.url.trim(),
      snippet: (p.summary || p.snippet || '').replace(/\s+/g, ' ').trim().slice(0, 280),
    }));
}

async function searchBingNewsRss(
  query: string,
  fetchImpl: typeof fetch,
  limit: number,
  useDevProxy = false
): Promise<WebSearchResult[]> {
  const url = useDevProxy
    ? `/api/bing-news?q=${encodeURIComponent(query)}&format=rss&mkt=zh-CN`
    : `https://cn.bing.com/news/search?q=${encodeURIComponent(query)}&format=rss&mkt=zh-CN`;
  const res = await fetchImpl(url, { method: 'GET' });
  if (!res.ok) return [];
  const xml = await res.text();
  return parseBingRssItems(xml, limit);
}

async function searchWikipediaCors(
  query: string,
  lang: 'zh' | 'en',
  fetchImpl: typeof fetch,
  limit: number
): Promise<WebSearchResult[]> {
  const host = lang === 'en' ? 'en.wikipedia.org' : 'zh.wikipedia.org';
  const url = `https://${host}/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(
    query
  )}&srlimit=${limit}&format=json&origin=*`;
  const res = await fetchImpl(url, { method: 'GET' });
  if (!res.ok) return [];
  const data = (await res.json()) as {
    query?: { search?: Array<{ title?: string; snippet?: string }> };
  };
  return (data.query?.search ?? [])
    .filter((r): r is { title: string; snippet?: string } => Boolean(r.title))
    .slice(0, limit)
    .map((r) => ({
      title: r.title.trim(),
      url: `https://${host}/wiki/${encodeURIComponent(r.title.replace(/ /g, '_'))}`,
      snippet: stripHtmlTags(r.snippet ?? '').slice(0, 260),
    }));
}

async function searchOpenAlexCors(
  query: string,
  fetchImpl: typeof fetch,
  limit: number
): Promise<WebSearchResult[]> {
  const url = `https://api.openalex.org/works?search=${encodeURIComponent(
    query
  )}&per-page=${limit}&select=display_name,publication_year,doi,id`;
  const res = await fetchImpl(url, { method: 'GET' });
  if (!res.ok) return [];
  const data = (await res.json()) as {
    results?: Array<{
      display_name?: string;
      publication_year?: number;
      doi?: string | null;
      id?: string;
    }>;
  };
  return (data.results ?? [])
    .filter((w) => Boolean(w.display_name && (w.doi || w.id)))
    .slice(0, limit)
    .map((w) => ({
      title: w.display_name!.trim(),
      url: (w.doi || w.id)!.trim(),
      snippet: w.publication_year ? `Academic paper (${w.publication_year})` : 'Academic paper',
    }));
}

export interface PerformWebSearchOptions {
  query: string;
  language?: 'zh' | 'en';
  /** Optional dedicated Tavily (`tvly-...`) or Bocha (`sk-...`) API key */
  searchApiKey?: string;
  /** Current LLM baseUrl + apiKey so DeepSeek official `/v1/tools/search` works out of the box */
  llmBaseUrl?: string;
  llmApiKey?: string;
  /** True on Tauri desktop or Android Capacitor native HTTP (no CORS) */
  preferNoCorsRss?: boolean;
  /** True during Vite dev server where `/api/bing-news` proxies to `cn.bing.com/news/search` */
  useDevProxy?: boolean;
  limit?: number;
  fetchImpl?: typeof fetch;
}

/**
 * Executes a best-effort web search for LLM grounding.
 * Never throws; returns [] if offline or unreachable so chat still completes cleanly.
 */
export async function performWebSearch(
  options: PerformWebSearchOptions
): Promise<WebSearchResult[]> {
  const query = options.query.trim();
  if (!query) return [];
  const limit = options.limit ?? 5;
  const fetchImpl = options.fetchImpl ?? globalThis.fetch.bind(globalThis);
  const key = options.searchApiKey?.trim() ?? '';
  const lang = options.language ?? 'zh';

  // 1. Optional dedicated search API key (Tavily `tvly-...` or Bocha `sk-...`)
  if (key) {
    try {
      const results = key.startsWith('tvly-')
        ? await searchWithTavily(query, key, fetchImpl, limit)
        : await searchWithBocha(query, key, fetchImpl, limit);
      if (results.length > 0) return results;
    } catch {
      // fall through
    }
  }

  // 2. DeepSeek official Search API (reuses user's existing DeepSeek API key — zero extra setup)
  if (
    options.llmBaseUrl &&
    detectNativeWebSearchProvider(options.llmBaseUrl) === 'deepseek' &&
    options.llmApiKey?.trim()
  ) {
    try {
      const dsResults = await searchWithDeepSeek(query, options.llmApiKey.trim(), fetchImpl, limit);
      if (dsResults.length > 0) return dsResults;
    } catch {
      // fall through to RSS / native tool
    }
  }

  // 3. Bing CN News RSS (works cleanly in mainland China via Tauri/Capacitor native HTTP or Vite dev proxy)
  if (options.preferNoCorsRss || options.useDevProxy) {
    try {
      const bing = await searchBingNewsRss(
        query,
        fetchImpl,
        limit,
        Boolean(options.useDevProxy && !options.preferNoCorsRss)
      );
      if (bing.length > 0) return bing;
    } catch {
      // fall through
    }
  }

  // 4. Universal CORS-safe zero-key fallback (Wikipedia + OpenAlex)
  const settled = await Promise.allSettled([
    searchWikipediaCors(query, lang, fetchImpl, Math.min(3, limit)),
    searchOpenAlexCors(query, fetchImpl, Math.min(2, limit)),
  ]);
  const combined: WebSearchResult[] = [];
  for (const s of settled) {
    if (s.status === 'fulfilled') {
      combined.push(...s.value);
    }
  }
  return combined.slice(0, limit);
}
