/**
 * Lightweight runtime bridge between Browser Web and Tauri 2 Windows Desktop.
 * Safely no-ops or falls back to standard Web APIs when running in a normal browser.
 */

export function isTauriRuntime(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

/**
 * Returns Tauri's native Rust HTTP fetch when running inside the Windows desktop app
 * (eliminating all browser CORS restrictions), falling back to standard fetch on Web.
 */
export function getPlatformFetch(): typeof fetch {
  if (!isTauriRuntime()) {
    return globalThis.fetch.bind(globalThis);
  }

  return async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const { fetch: tauriFetch } = await import('@tauri-apps/plugin-http');
    return tauriFetch(input, init);
  };
}

export async function setDesktopAlwaysOnTop(pinned: boolean): Promise<boolean> {
  if (!isTauriRuntime()) return false;
  const { invoke } = await import('@tauri-apps/api/core');
  await invoke('set_always_on_top', { pinned });
  return true;
}

export async function setDesktopMiniMode(enabled: boolean): Promise<boolean> {
  if (!isTauriRuntime()) return false;
  const { invoke } = await import('@tauri-apps/api/core');
  await invoke('set_mini_mode', { enabled });
  return true;
}

export interface OllamaDetectResult {
  ok: boolean;
  models: string[];
  message: string;
}

/**
 * Probes local Ollama (`http://localhost:11434/v1/models`) using the platform HTTP adapter.
 */
export async function detectLocalOllama(): Promise<OllamaDetectResult> {
  try {
    const fetchFn = getPlatformFetch();
    const res = await fetchFn('http://localhost:11434/v1/models', { method: 'GET' });
    if (!res.ok) {
      return { ok: false, models: [], message: `Ollama 未就绪 (${res.status})` };
    }
    const data = (await res.json()) as { data?: Array<{ id?: string }> };
    const models = (data.data ?? []).map((m) => m.id).filter((id): id is string => Boolean(id));
    if (models.length === 0) {
      return { ok: false, models: [], message: '已连上 Ollama，但未拉取模型（请先执行 ollama pull）' };
    }
    return {
      ok: true,
      models,
      message: `检测到 ${models.length} 个本地模型，已选中 ${models[0]}`,
    };
  } catch {
    return {
      ok: false,
      models: [],
      message: isTauriRuntime()
        ? '未检测到本地 Ollama（请确认 Ollama 已启动）'
        : '未检测到本地 Ollama（请启动并配置 OLLAMA_ORIGINS=*，或使用 Windows 桌面端）',
    };
  }
}
