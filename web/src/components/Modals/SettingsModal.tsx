import { useEffect, useState } from 'react';
import { Check, Eye, EyeOff, Globe, Loader2, Lock, X } from 'lucide-react';
import { getTranslations } from '../../i18n/index.js';
import { detectLocalOllama } from '../../platform/desktop.js';
import { LLM_PROVIDER_PRESETS } from '../../presets/index.js';
import type { AppLanguage, AppSettings } from '../../store/db.js';

interface SettingsModalProps {
  open: boolean;
  settings: AppSettings;
  onClose: () => void;
  onSave: (patch: Partial<Omit<AppSettings, 'id'>>) => Promise<void>;
  onTestConnection: (
    candidate: Pick<AppSettings, 'baseUrl' | 'apiKey' | 'model'>
  ) => Promise<{ ok: boolean; message: string }>;
}

export function SettingsModal({
  open,
  settings,
  onClose,
  onSave,
  onTestConnection,
}: SettingsModalProps) {
  const [language, setLanguage] = useState<AppLanguage>(settings.language ?? 'zh');
  const [mode, setMode] = useState<'demo' | 'live'>(settings.mode);
  const [baseUrl, setBaseUrl] = useState(settings.baseUrl);
  const [apiKey, setApiKey] = useState(settings.apiKey);
  const [model, setModel] = useState(settings.model);
  const [showKey, setShowKey] = useState(false);
  const [testing, setTesting] = useState(false);
  const [detectingOllama, setDetectingOllama] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);

  useEffect(() => {
    if (open) {
      setLanguage(settings.language ?? 'zh');
      setMode(settings.mode);
      setBaseUrl(settings.baseUrl);
      setApiKey(settings.apiKey);
      setModel(settings.model);
      setTestResult(null);
    }
  }, [open, settings]);

  if (!open) return null;

  const t = getTranslations(language);

  const handleLanguageChange = (nextLang: AppLanguage) => {
    setLanguage(nextLang);
    void onSave({ language: nextLang });
  };

  const handleTest = async () => {
    setTesting(true);
    setTestResult(null);
    const res = await onTestConnection({ baseUrl, apiKey, model });
    setTestResult(res);
    setTesting(false);
  };

  const handleDetectOllama = async () => {
    setDetectingOllama(true);
    setTestResult(null);
    const res = await detectLocalOllama(language);
    if (res.ok && res.models[0]) {
      setBaseUrl('http://localhost:11434/v1');
      setApiKey('ollama');
      setModel(res.models[0]);
    }
    setTestResult({ ok: res.ok, message: res.message });
    setDetectingOllama(false);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await onSave({
      language,
      mode,
      baseUrl: baseUrl.trim(),
      apiKey: apiKey.trim(),
      model: model.trim(),
    });
    onClose();
  };

  return (
    <div
      onClick={onClose}
      className="animate-ea-fade-in fixed inset-0 z-50 flex items-center justify-center bg-[#1c1917]/35 p-4 backdrop-blur-xs"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="animate-ea-modal w-full max-w-xl overflow-hidden rounded-3xl border border-[#e7e0d9] bg-[#faf6f2] shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-[#e7e0d9] bg-white px-6 py-4">
          <h3 className="text-base font-semibold text-[#1c1917]">{t.settingsTitle}</h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1.5 text-[#78716c] hover:bg-[#f3eeea] hover:text-[#1c1917] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSave} className="p-6 space-y-4">
          {/* Language Switcher */}
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#e7e0d9] bg-white px-4 py-2.5">
            <span className="inline-flex items-center gap-2 text-xs font-medium text-[#1c1917]">
              <Globe className="h-3.5 w-3.5 text-[#6e6760]" />
              {t.settingsLanguageLabel}
            </span>
            <div className="relative grid grid-cols-2 rounded-lg bg-[#ece6df] p-0.5 text-xs">
              <span
                aria-hidden="true"
                className={`pointer-events-none absolute top-0.5 bottom-0.5 left-0.5 w-[calc(50%-2px)] rounded-md bg-[#1c1917] transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                  language === 'en' ? 'translate-x-full' : 'translate-x-0'
                }`}
              />
              <button
                type="button"
                onClick={() => handleLanguageChange('zh')}
                className={`relative z-10 rounded-md px-3 py-1 font-medium transition-colors cursor-pointer ${
                  language === 'zh' ? 'text-white' : 'text-[#6e6760] hover:text-[#1c1917]'
                }`}
              >
                中文
              </button>
              <button
                type="button"
                onClick={() => handleLanguageChange('en')}
                className={`relative z-10 rounded-md px-3 py-1 font-medium transition-colors cursor-pointer ${
                  language === 'en' ? 'text-white' : 'text-[#6e6760] hover:text-[#1c1917]'
                }`}
              >
                English
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setMode('live')}
              className={`rounded-2xl border px-4 py-3 text-left transition-all cursor-pointer ${
                mode === 'live'
                  ? 'border-[#1c1917] bg-white copilot-card-shadow'
                  : 'border-[#e7e0d9] bg-white/60 hover:bg-white'
              }`}
            >
              <div className="flex items-center justify-between text-xs font-semibold text-[#1c1917]">
                <span>{t.settingsModeLive}</span>
                {mode === 'live' && <Check className="h-3.5 w-3.5" />}
              </div>
            </button>

            <button
              type="button"
              onClick={() => setMode('demo')}
              className={`rounded-2xl border px-4 py-3 text-left transition-all cursor-pointer ${
                mode === 'demo'
                  ? 'border-[#1c1917] bg-white copilot-card-shadow'
                  : 'border-[#e7e0d9] bg-white/60 hover:bg-white'
              }`}
            >
              <div className="flex items-center justify-between text-xs font-semibold text-[#1c1917]">
                <span>{t.settingsModeDemo}</span>
                {mode === 'demo' && <Check className="h-3.5 w-3.5" />}
              </div>
            </button>
          </div>

          {mode === 'live' && (
            <div className="animate-ea-fade-up space-y-3.5 rounded-2xl border border-[#e7e0d9] bg-white p-4 copilot-card-shadow">
              <div>
                <span className="mb-1.5 block text-[11px] font-medium text-[#78716c]">
                  {t.settingsPresetsLabel}
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {LLM_PROVIDER_PRESETS.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        setBaseUrl(p.baseUrl);
                        setModel(p.defaultModel);
                        if (p.id === 'ollama' && !apiKey) setApiKey('ollama');
                      }}
                      className="rounded-full border border-[#e7e0d9] bg-[#faf6f2] px-2.5 py-1 text-[11px] font-medium text-[#44403c] hover:border-[#1c1917] hover:text-[#1c1917] transition-colors cursor-pointer"
                    >
                      {language === 'en' ? p.nameEn : p.name}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[#44403c]">Base URL</label>
                <input
                  type="url"
                  required
                  value={baseUrl}
                  onChange={(e) => setBaseUrl(e.target.value)}
                  placeholder="https://api.deepseek.com/v1"
                  className="w-full rounded-xl border border-[#e7e0d9] bg-[#faf6f2] px-3 py-2 font-mono text-xs text-[#1c1917] focus:border-[#1c1917] focus:bg-white focus:outline-none"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#44403c]">
                    {t.settingsModelName}
                  </label>
                  <input
                    type="text"
                    required
                    value={model}
                    onChange={(e) => setModel(e.target.value)}
                    placeholder="deepseek-chat"
                    className="w-full rounded-xl border border-[#e7e0d9] bg-[#faf6f2] px-3 py-2 font-mono text-xs text-[#1c1917] focus:border-[#1c1917] focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-[#44403c]">API Key</label>
                  <div className="relative">
                    <input
                      type={showKey ? 'text' : 'password'}
                      value={apiKey}
                      onChange={(e) => setApiKey(e.target.value)}
                      placeholder="sk-..."
                      className="w-full rounded-xl border border-[#e7e0d9] bg-[#faf6f2] px-3 py-2 pr-9 font-mono text-xs text-[#1c1917] focus:border-[#1c1917] focus:bg-white focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowKey((v) => !v)}
                      className="absolute right-2.5 top-2 text-[#9b938b] hover:text-[#1c1917] cursor-pointer"
                    >
                      {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 pt-1">
                <span className="inline-flex items-center gap-1.5 text-[11px] text-[#78716c]">
                  <Lock className="h-3 w-3 text-[#44403c]" />
                  {t.settingsLocalOnly}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={detectingOllama}
                    onClick={handleDetectOllama}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#e7e0d9] bg-[#faf6f2] px-3 py-1 text-xs font-medium text-[#1c1917] hover:border-[#1c1917] disabled:opacity-50 cursor-pointer"
                  >
                    {detectingOllama && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    {t.settingsDetectOllama}
                  </button>
                  <button
                    type="button"
                    disabled={testing || !baseUrl.trim() || !model.trim()}
                    onClick={handleTest}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#e7e0d9] bg-[#faf6f2] px-3 py-1 text-xs font-medium text-[#1c1917] hover:border-[#1c1917] disabled:opacity-50 cursor-pointer"
                  >
                    {testing && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    {t.settingsTestConn}
                  </button>
                </div>
              </div>

              {testResult && (
                <div
                  className={`rounded-xl border px-3 py-2 text-xs ${
                    testResult.ok
                      ? 'border-emerald-200 bg-emerald-50/70 text-emerald-900'
                      : 'border-rose-200 bg-rose-50/70 text-rose-900'
                  }`}
                >
                  {testResult.message}
                </div>
              )}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="rounded-full px-4 py-2 text-xs font-medium text-[#6e6760] hover:bg-[#efeae4] cursor-pointer"
            >
              {t.settingsCancel}
            </button>
            <button
              type="submit"
              className="rounded-full bg-[#1c1917] px-5 py-2 text-xs font-medium text-white hover:bg-[#332e2b] cursor-pointer"
            >
              {t.settingsSave}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
