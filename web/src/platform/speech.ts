export interface VoiceDictationController {
  stop: () => void;
}

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}

interface SpeechRecognitionErrorEventLike {
  error?: string;
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: SpeechRecognitionEventLike) => void) | null;
  onerror: ((e: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export function isSpeechRecognitionSupported(): boolean {
  return getSpeechRecognitionCtor() !== null;
}

export function startVoiceDictation(options: {
  lang: 'zh' | 'en';
  continuous?: boolean;
  onFinalSegment: (segment: string) => void;
  onInterim?: (interim: string) => void;
  onEnd?: () => void;
  onError?: (message: string) => void;
}): VoiceDictationController | null {
  const Ctor = getSpeechRecognitionCtor();
  if (!Ctor) {
    options.onError?.(
      options.lang === 'en'
        ? 'Voice input is not supported in this browser.'
        : '当前运行环境不支持语音听写。'
    );
    return null;
  }

  const recognition = new Ctor();
  recognition.lang = options.lang === 'en' ? 'en-US' : 'zh-CN';
  recognition.continuous = options.continuous ?? true;
  recognition.interimResults = true;

  let stopped = false;

  recognition.onresult = (event) => {
    let interim = '';
    for (let i = event.resultIndex; i < event.results.length; i += 1) {
      const result = event.results[i];
      const text = result[0]?.transcript ?? '';
      if (result.isFinal) {
        if (text.trim()) options.onFinalSegment(text.trim());
      } else {
        interim += text;
      }
    }
    options.onInterim?.(interim.trim());
  };

  recognition.onerror = (event) => {
    const code = event.error || 'unknown';
    if (code === 'aborted' || code === 'no-speech') return;
    const msg =
      code === 'not-allowed' || code === 'service-not-allowed'
        ? options.lang === 'en'
          ? 'Microphone permission denied.'
          : '麦克风权限未开启。'
        : options.lang === 'en'
          ? `Voice input error (${code}).`
          : `语音听写异常（${code}）。`;
    options.onError?.(msg);
  };

  recognition.onend = () => {
    options.onInterim?.('');
    if (!stopped) {
      options.onEnd?.();
    }
  };

  try {
    recognition.start();
  } catch (err) {
    options.onError?.(err instanceof Error ? err.message : String(err));
    return null;
  }

  return {
    stop: () => {
      stopped = true;
      try {
        recognition.stop();
      } catch {
        // ignore stop errors
      }
      options.onInterim?.('');
      options.onEnd?.();
    },
  };
}

export interface SpeechVoiceOption {
  voiceURI: string;
  name: string;
  lang: string;
  isNatural: boolean;
  localService: boolean;
}

export interface SpeakOptions {
  voiceURI?: string;
  rate?: number;
}

export function isSpeechSynthesisSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

function isNeuralVoiceName(name: string): boolean {
  return /natural|neural|xiaoxiao|yunxi|xiaoyi|yunjian|yunyang|aria|jenny|guy|google|siri|enhanced|premium/i.test(
    name
  );
}

function matchesTargetLang(voiceLang: string, targetLang: 'zh' | 'en'): boolean {
  const lower = voiceLang.toLowerCase();
  if (targetLang === 'en') return lower.startsWith('en');
  return lower.startsWith('zh') || lower.startsWith('cmn');
}

function scoreVoice(voice: SpeechSynthesisVoice, targetLang: 'zh' | 'en'): number {
  const name = voice.name || '';
  const lang = (voice.lang || '').toLowerCase();
  let score = 0;

  if (matchesTargetLang(lang, targetLang)) score += 100;
  if (targetLang === 'zh' && (lang === 'zh-cn' || lang === 'zh_cn')) score += 25;
  if (targetLang === 'en' && (lang === 'en-us' || lang === 'en_us')) score += 25;

  // Strongly prefer neural / natural voices over legacy robotic Windows SAPI5 voices
  if (/natural|neural/i.test(name)) score += 140;
  if (/xiaoxiao|yunxi|xiaoyi|yunyang|aria|jenny|guy/i.test(name)) score += 60;
  if (/google/i.test(name)) score += 90;
  if (/siri|enhanced|premium|tingting|samantha/i.test(name)) score += 70;
  if (/online/i.test(name) && /microsoft/i.test(name)) score += 45;

  // Demote legacy mechanical voices
  if (/huihui|kangkang|yaoyao|david|zira|espeak/i.test(name)) score -= 35;

  return score;
}

function getRawVoicesSorted(lang: 'zh' | 'en'): SpeechSynthesisVoice[] {
  if (!isSpeechSynthesisSupported()) return [];
  const voices = window.speechSynthesis.getVoices();
  if (voices.length === 0) return [];
  const matched = voices.filter((v) => matchesTargetLang(v.lang, lang));
  const pool = matched.length > 0 ? matched : voices;
  return [...pool].sort((a, b) => scoreVoice(b, lang) - scoreVoice(a, lang));
}

export function listSpeechVoices(lang: 'zh' | 'en'): SpeechVoiceOption[] {
  return getRawVoicesSorted(lang).map((v) => ({
    voiceURI: v.voiceURI,
    name: v.name,
    lang: v.lang,
    isNatural: isNeuralVoiceName(v.name),
    localService: v.localService,
  }));
}

export function subscribeVoicesChanged(listener: () => void): () => void {
  if (!isSpeechSynthesisSupported()) return () => undefined;
  const synth = window.speechSynthesis;
  // Trigger initial async voice enumeration in Chromium / Edge WebView2
  void synth.getVoices();
  const handler = () => listener();
  if (typeof synth.addEventListener === 'function') {
    synth.addEventListener('voiceschanged', handler);
    return () => synth.removeEventListener('voiceschanged', handler);
  }
  const prev = synth.onvoiceschanged;
  synth.onvoiceschanged = handler;
  return () => {
    synth.onvoiceschanged = prev;
  };
}

function cleanTextForSpeech(raw: string): string {
  return raw
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/\$\$[\s\S]*?\$\$/g, ' ')
    .replace(/\$([^$]+)\$/g, '$1')
    .replace(/[#>*_`~]/g, '')
    .replace(/\\[a-zA-Z]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function stopSpeaking(): void {
  if (!isSpeechSynthesisSupported()) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // ignore
  }
}

export function speakText(raw: string, lang: 'zh' | 'en', options?: SpeakOptions): void {
  if (!isSpeechSynthesisSupported()) return;
  const text = cleanTextForSpeech(raw);
  if (!text) return;
  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    const allVoices = window.speechSynthesis.getVoices();
    const explicit = options?.voiceURI
      ? allVoices.find((v) => v.voiceURI === options.voiceURI || v.name === options.voiceURI)
      : undefined;
    const chosen = explicit ?? getRawVoicesSorted(lang)[0];
    if (chosen) {
      utterance.voice = chosen;
      utterance.lang = chosen.lang;
    } else {
      utterance.lang = lang === 'en' ? 'en-US' : 'zh-CN';
    }
    const rawRate = options?.rate ?? 1.05;
    utterance.rate = Math.min(1.5, Math.max(0.7, Number.isFinite(rawRate) ? rawRate : 1.05));
    utterance.pitch = 1.0;
    window.speechSynthesis.speak(utterance);
  } catch {
    // ignore speech synthesis failures
  }
}
