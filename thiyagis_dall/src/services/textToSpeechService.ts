import type {
  ServiceStatusError,
  SupportedLanguageCode,
} from '../types/companion';

export interface TtsSpeakOptions {
  text: string;
  language: SupportedLanguageCode;
  rate: number;
  pitch: number;
  volume: number;
  voiceUri?: string;
  onStart?: () => void;
  onBoundary?: (energy: number) => void;
  onEnd?: () => void;
}

export interface TtsSpeakResult {
  error: ServiceStatusError | null;
  usedVoiceName?: string;
  localeMatched?: boolean;
}

export interface TextToSpeechAdapter {
  isSupported(): boolean;
  isSpeaking(): boolean;
  getAvailableVoices(): SpeechSynthesisVoice[];
  subscribeVoices(listener: (voices: SpeechSynthesisVoice[]) => void): () => void;
  pickBestVoice(
    language: SupportedLanguageCode,
    preferredVoiceUri?: string,
  ): { voice: SpeechSynthesisVoice | null; localeMatched: boolean };
  speak(options: TtsSpeakOptions): Promise<TtsSpeakResult>;
  stop(): void;
}

let keepAliveTimer: number | null = null;
let currentSpeaking = false;
let cloudAudioCtx: AudioContext | null = null;
let cloudAudioSource: AudioBufferSourceNode | null = null;
let cloudLipSyncRaf = 0;
let cachedCloudProvider: { checkedAt: number; active: boolean; name: string } | null = null;

function clearCloudAudio() {
  if (cloudLipSyncRaf) {
    window.cancelAnimationFrame(cloudLipSyncRaf);
    cloudLipSyncRaf = 0;
  }
  if (cloudAudioSource) {
    cloudAudioSource.onended = null;
    try {
      cloudAudioSource.stop();
    } catch {
      // Ignore already stopped
    }
    cloudAudioSource = null;
  }
  if (cloudAudioCtx) {
    void cloudAudioCtx.close().catch(() => {});
    cloudAudioCtx = null;
  }
}

async function isCloudVoiceReady(): Promise<{ active: boolean; name: string }> {
  const now = Date.now();
  if (cachedCloudProvider && now - cachedCloudProvider.checkedAt < 10000) {
    return { active: cachedCloudProvider.active, name: cachedCloudProvider.name };
  }
  try {
    const res = await fetch('/api/health');
    if (!res.ok) throw new Error('offline');
    const data = (await res.json()) as { voiceProviderConfigured?: string };
    const provider = data.voiceProviderConfigured ?? 'browser-or-unset';
    const active =
      provider === 'fishaudio' || provider === 'elevenlabs' || provider === 'openai';
    cachedCloudProvider = { checkedAt: now, active, name: provider };
    return { active, name: provider };
  } catch {
    cachedCloudProvider = { checkedAt: now, active: false, name: 'offline' };
    return { active: false, name: 'offline' };
  }
}

async function speakViaCloudProxy(options: TtsSpeakOptions, providerName: string): Promise<TtsSpeakResult | null> {
  try {
    const response = await fetch('/api/voice/tts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text: options.text.trim(),
        language: options.language,
        speed: options.rate,
      }),
    });

    if (!response.ok) {
      return null; // Fall back gracefully to browser TTS
    }

    const audioBytes = await response.arrayBuffer();
    const AudioCtx =
      window.AudioContext ||
      (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    const ctx = new AudioCtx();
    cloudAudioCtx = ctx;
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }

    const decoded = await ctx.decodeAudioData(audioBytes);
    const source = ctx.createBufferSource();
    source.buffer = decoded;

    const gain = ctx.createGain();
    gain.gain.value = Math.max(0, Math.min(1.4, options.volume));

    const analyser = ctx.createAnalyser();
    analyser.fftSize = 256;

    source.connect(gain);
    gain.connect(analyser);
    analyser.connect(ctx.destination);

    cloudAudioSource = source;
    currentSpeaking = true;
    options.onStart?.();

    const samples = new Uint8Array(analyser.frequencyBinCount);
    let stopped = false;
    const pump = () => {
      if (stopped || !cloudAudioCtx) return;
      analyser.getByteTimeDomainData(samples);
      let sum = 0;
      for (let i = 0; i < samples.length; i += 1) {
        const d = (samples[i] - 128) / 128;
        sum += d * d;
      }
      const rms = Math.sqrt(sum / samples.length);
      options.onBoundary?.(Math.min(1, rms * 5.6));
      cloudLipSyncRaf = window.requestAnimationFrame(pump);
    };
    cloudLipSyncRaf = window.requestAnimationFrame(pump);

    return await new Promise<TtsSpeakResult>((resolve) => {
      source.onended = () => {
        stopped = true;
        clearCloudAudio();
        currentSpeaking = false;
        options.onEnd?.();
        resolve({
          error: null,
          usedVoiceName: `Cloud Voice (${providerName})`,
          localeMatched: true,
        });
      };
      source.start(0);
    });
  } catch {
    clearCloudAudio();
    currentSpeaking = false;
    return null;
  }
}

function clearKeepAlive() {
  if (keepAliveTimer !== null) {
    window.clearInterval(keepAliveTimer);
    keepAliveTimer = null;
  }
}

function resolveTtsLocale(language: SupportedLanguageCode): string {
  return language === 'tanglish' ? 'en-IN' : language;
}

function scoreVoice(voice: SpeechSynthesisVoice, targetLocale: string): number {
  const voiceLang = voice.lang.toLowerCase().replace('_', '-');
  const target = targetLocale.toLowerCase();
  const baseLang = target.split('-')[0];
  const name = voice.name.toLowerCase();

  let score = 0;
  if (voiceLang === target) {
    score += 100;
  } else if (voiceLang.startsWith(`${baseLang}-`) || voiceLang === baseLang) {
    score += 65;
  } else {
    return -1;
  }

  // Prefer natural/neural/cloud-enhanced voices over robotic fallbacks
  if (/(natural|neural|online|wavenet|studio)/.test(name)) score += 30;
  if (/(microsoft|google|apple)/.test(name)) score += 12;

  // Strongly prefer bold, clear MALE voices (Rishi, Prabhat, David, Mark, Ravi, Madhur, Valluvar, etc.)
  if (/(male|rishi|prabhat|ravi|david|mark|george|daniel|guy|andrew|brian|christopher|eric|roger|steffan|hemant|madhur|valluvar|mohan|midhun|keita|ichiro|otto|alex)/.test(name)) {
    score += 36;
  }
  // Slightly penalize female voice names so the default picks a male voice when available
  if (/(female|aria|jenny|neerja|heera|zira|samantha|pallavi|shruti|swara|sobhana|kalpana|hazel|susan|linda|michelle|sonia|natasha|kyoko|haruka)/.test(name)) {
    score -= 22;
  }
  if (/espeak/.test(name)) score -= 25;

  return score;
}

/**
 * Browser SpeechSynthesis Text-to-Speech adapter with smart multilingual voice
 * selection, word-boundary lip-sync energy pulses, Chrome keepalive fix, and
 * clean interruption support. Structured so a cloud TTS provider can drop in later.
 */
export const textToSpeechService: TextToSpeechAdapter = {
  isSupported() {
    return typeof window !== 'undefined' && 'speechSynthesis' in window;
  },

  isSpeaking() {
    return currentSpeaking;
  },

  getAvailableVoices() {
    if (!this.isSupported()) return [];
    return window.speechSynthesis.getVoices();
  },

  subscribeVoices(listener) {
    if (!this.isSupported()) return () => {};
    const emit = () => listener(window.speechSynthesis.getVoices());
    emit();
    window.speechSynthesis.addEventListener('voiceschanged', emit);
    return () => window.speechSynthesis.removeEventListener('voiceschanged', emit);
  },

  pickBestVoice(language, preferredVoiceUri) {
    const voices = this.getAvailableVoices();
    if (!voices.length) {
      return { voice: null, localeMatched: false };
    }

    const resolvedLocale = resolveTtsLocale(language);
    if (preferredVoiceUri) {
      const exact = voices.find((v) => v.voiceURI === preferredVoiceUri);
      if (exact) {
        const base = resolvedLocale.split('-')[0].toLowerCase();
        return {
          voice: exact,
          localeMatched: exact.lang.toLowerCase().startsWith(base),
        };
      }
    }

    let bestVoice: SpeechSynthesisVoice | null = null;
    let bestScore = -1;
    for (const voice of voices) {
      const s = scoreVoice(voice, resolvedLocale);
      if (s > bestScore) {
        bestScore = s;
        bestVoice = voice;
      }
    }

    if (bestVoice) {
      return { voice: bestVoice, localeMatched: true };
    }

    // Fallback to browser default or first English voice so speech still plays cleanly
    const defaultVoice =
      voices.find((v) => v.default) ??
      voices.find((v) => v.lang.toLowerCase().startsWith('en')) ??
      voices[0] ??
      null;

    return { voice: defaultVoice, localeMatched: false };
  },

  async speak(options) {
    const text = options.text.trim();
    if (!text) {
      return {
        error: {
          code: 'EMPTY_INPUT',
          message: 'Nothing to speak yet!',
          recoverable: true,
        },
      };
    }

    // Cancel any currently playing audio (cloud or browser) so interruption is instant
    this.stop();

    // 1. Prefer secure backend cloud Voice API (/api/voice/tts) when VOICE_PROVIDER is configured in .env
    const cloud = await isCloudVoiceReady();
    if (cloud.active) {
      const cloudResult = await speakViaCloudProxy(options, cloud.name);
      if (cloudResult) return cloudResult;
    }

    // 2. Fallback to male-preferred browser SpeechSynthesis
    return new Promise((resolve) => {
      if (!this.isSupported()) {
        resolve({
          error: {
            code: 'TTS_UNAVAILABLE',
            message: 'Text-to-Speech (SpeechSynthesis) is not supported in this browser.',
            recoverable: true,
          },
        });
        return;
      }

      const synth = window.speechSynthesis;
      const utterance = new SpeechSynthesisUtterance(text);
      const { voice, localeMatched } = this.pickBestVoice(
        options.language,
        options.voiceUri,
      );

      if (voice) {
        utterance.voice = voice;
      }
      utterance.lang = localeMatched
        ? voice?.lang ?? resolveTtsLocale(options.language)
        : resolveTtsLocale(options.language);
      utterance.rate = Math.max(0.6, Math.min(1.5, options.rate));
      utterance.pitch = Math.max(0.7, Math.min(1.6, options.pitch));
      utterance.volume = Math.max(0, Math.min(1, options.volume));

      let finished = false;
      const finalize = (error: ServiceStatusError | null) => {
        if (finished) return;
        finished = true;
        currentSpeaking = false;
        clearKeepAlive();
        options.onEnd?.();
        resolve({
          error,
          usedVoiceName: voice?.name,
          localeMatched,
        });
      };

      utterance.onstart = () => {
        currentSpeaking = true;
        options.onStart?.();
        // Workaround for Chromium pausing SpeechSynthesis after ~15s on some systems
        clearKeepAlive();
        keepAliveTimer = window.setInterval(() => {
          if (synth.speaking && !synth.paused) {
            synth.pause();
            synth.resume();
          }
        }, 12000);
      };

      utterance.onboundary = (event) => {
        // Trigger lively lip-sync burst on word boundaries
        const energy = event.name === 'word' ? 1.0 : 0.72;
        options.onBoundary?.(energy);
      };

      utterance.onend = () => {
        finalize(null);
      };

      utterance.onerror = (event) => {
        if (event.error === 'interrupted' || event.error === 'canceled') {
          finalize(null);
          return;
        }
        finalize({
          code: 'AUDIO_PLAYBACK_FAILED',
          message: `Audio playback failed (${event.error}). Check your speakers or try another voice in Settings.`,
          recoverable: true,
        });
      };

      try {
        synth.resume();
        synth.speak(utterance);
      } catch {
        finalize({
          code: 'AUDIO_PLAYBACK_FAILED',
          message: 'Browser blocked voice playback. Click anywhere on the page and try again!',
          recoverable: true,
        });
      }
    });
  },

  stop() {
    clearKeepAlive();
    clearCloudAudio();
    currentSpeaking = false;
    if (this.isSupported()) {
      window.speechSynthesis.cancel();
    }
  },
};
