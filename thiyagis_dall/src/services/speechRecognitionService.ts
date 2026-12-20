import type {
  MicState,
  ServiceStatusError,
  SupportedLanguageCode,
} from '../types/companion';
import { SUPPORTED_LANGUAGES } from '../config/companionConfig';

export interface SpeechRecognitionSupport {
  supported: boolean;
  engine: 'WebSpeechAPI' | 'none';
  reason?: string;
}

export interface StartListeningOptions {
  language: SupportedLanguageCode;
  pauseGraceMs?: number;
  maxSilenceMs?: number;
  onStateChange?: (state: MicState) => void;
  onInterim?: (transcript: string) => void;
  onFinal?: (transcript: string) => void;
  onEnd?: () => void;
  onError?: (error: ServiceStatusError) => void;
}

export interface SpeechRecognitionAdapter {
  getSupport(): SpeechRecognitionSupport;
  isListening(): boolean;
  getState(): MicState;
  startListening(options: StartListeningOptions): Promise<void>;
  stopListening(finalizeNow?: boolean): void;
  abort(): void;
}

interface SpeechRecognitionResultAlternativeLike {
  transcript: string;
  confidence: number;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionResultAlternativeLike;
}

interface SpeechRecognitionEventLike extends Event {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}

interface SpeechRecognitionErrorEventLike extends Event {
  error: string;
  message?: string;
}

interface WebSpeechRecognitionInstance {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onstart: ((this: WebSpeechRecognitionInstance, ev: Event) => void) | null;
  onresult: ((this: WebSpeechRecognitionInstance, ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((this: WebSpeechRecognitionInstance, ev: SpeechRecognitionErrorEventLike) => void) | null;
  onend: ((this: WebSpeechRecognitionInstance, ev: Event) => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}

interface SpeechRecognitionWindow extends Window {
  SpeechRecognition?: new () => WebSpeechRecognitionInstance;
  webkitSpeechRecognition?: new () => WebSpeechRecognitionInstance;
}

export function getSpeechRecognitionSupport(): SpeechRecognitionSupport {
  if (typeof window === 'undefined') {
    return {
      supported: false,
      engine: 'none',
      reason: 'Speech recognition requires a browser environment.',
    };
  }

  const win = window as SpeechRecognitionWindow;
  if (win.SpeechRecognition || win.webkitSpeechRecognition) {
    return { supported: true, engine: 'WebSpeechAPI' };
  }

  return {
    supported: false,
    engine: 'none',
    reason:
      'Browser Web Speech API is unavailable here (use Chrome or Edge for live captions). Repeat Mode still captures your raw voice audio directly!',
  };
}

function getLocaleForLanguage(code: SupportedLanguageCode): string {
  const match = SUPPORTED_LANGUAGES.find((l) => l.code === code);
  return match?.recognitionLocale ?? 'en-IN';
}

/**
 * Deduplicates overlapping phrases frequently re-emitted by Android/mobile Chrome
 * Web Speech API when continuous=true or during session auto-restarts.
 */
export function mergeDeduplicatedText(base: string, addition: string): string {
  const cleanBase = base.trim().replace(/\s+/g, ' ');
  const cleanAdd = addition.trim().replace(/\s+/g, ' ');
  if (!cleanBase) return cleanAdd;
  if (!cleanAdd) return cleanBase;

  const lowerBase = cleanBase.toLowerCase();
  const lowerAdd = cleanAdd.toLowerCase();
  if (lowerBase.endsWith(lowerAdd)) return cleanBase;

  const baseWords = cleanBase.split(' ');
  const addWords = cleanAdd.split(' ');
  const maxOverlap = Math.min(baseWords.length, addWords.length, 10);

  for (let len = maxOverlap; len >= 1; len -= 1) {
    const tail = baseWords.slice(-len).join(' ').toLowerCase();
    const head = addWords.slice(0, len).join(' ').toLowerCase();
    if (tail === head) {
      return [...baseWords, ...addWords.slice(len)].join(' ');
    }
  }

  return `${cleanBase} ${cleanAdd}`;
}

/**
 * Removes immediate repeated consecutive tokens emitted by noisy interim engines
 * (e.g. "hello hello how are you" -> "hello how are you") while preserving natural phrases.
 */
function collapseStutteredChunks(text: string): string {
  const words = text.trim().replace(/\s+/g, ' ').split(' ');
  const out: string[] = [];
  for (const w of words) {
    const prev = out[out.length - 1];
    if (prev && prev.toLowerCase() === w.toLowerCase() && w.length > 2) {
      continue;
    }
    out.push(w);
  }
  return out.join(' ');
}

function mapRecognitionError(code: string): ServiceStatusError {
  switch (code) {
    case 'not-allowed':
    case 'service-not-allowed':
      return {
        code: 'MIC_PERMISSION_DENIED',
        message:
          'Microphone permission was denied. Click the lock/mic icon in your browser address bar to allow microphone access, then try again!',
        recoverable: true,
      };
    case 'audio-capture':
      return {
        code: 'MIC_PERMISSION_DENIED',
        message:
          'No microphone detected or another app is holding it. Check your mic device and try again.',
        recoverable: true,
      };
    case 'network':
      return {
        code: 'NETWORK_ERROR',
        message:
          'Speech recognition lost network access. Repeat Mode still works with local audio, or use text input!',
        recoverable: true,
      };
    case 'no-speech':
      return {
        code: 'RECOGNITION_TIMEOUT',
        message: "I didn't hear speech yet. Tap the mic and speak clearly — take your time!",
        recoverable: true,
      };
    default:
      return {
        code: 'STT_UNSUPPORTED',
        message: `Speech recognition encountered an issue (${code}). Try again or type below.`,
        recoverable: true,
      };
  }
}

// Module-level single-instance lock & monotonic session token preventing duplicate instances
let activeRecognition: WebSpeechRecognitionInstance | null = null;
let sessionSeq = 0;
let currentMicState: MicState = 'idle';
let userRequestedStop = false;
let pauseTimer: number | null = null;
let silenceTimer: number | null = null;
let restartTimer: number | null = null;
let activeFinalize: (() => void) | null = null;

function clearTimers() {
  if (pauseTimer !== null) {
    window.clearTimeout(pauseTimer);
    pauseTimer = null;
  }
  if (silenceTimer !== null) {
    window.clearTimeout(silenceTimer);
    silenceTimer = null;
  }
  if (restartTimer !== null) {
    window.clearTimeout(restartTimer);
    restartTimer = null;
  }
}

function setMicState(next: MicState, cb?: (s: MicState) => void) {
  currentMicState = next;
  cb?.(next);
}

/**
 * Rebuilt reliable Web Speech API engine fixing all original voice recognition issues:
 * 1. Uses continuous=true + generous pause-grace endpointing so pauses never cut sentences short.
 * 2. Eliminates the pre-start getUserMedia()+track.stop() hardware contention race.
 * 3. Rebuilds & deduplicates transcripts from event.results across segments and restarts.
 * 4. Guards with a monotonic session token so stale callbacks never create ghost states.
 * 5. Never sends incomplete interim fragments to the AI backend — only complete finalized turns.
 */
export const speechRecognitionService: SpeechRecognitionAdapter = {
  getSupport: getSpeechRecognitionSupport,

  isListening() {
    return currentMicState === 'listening';
  },

  getState() {
    return currentMicState;
  },

  async startListening({
    language,
    pauseGraceMs = 2100,
    maxSilenceMs = 12000,
    onStateChange,
    onInterim,
    onFinal,
    onEnd,
    onError,
  }) {
    const support = getSpeechRecognitionSupport();
    if (!support.supported) {
      setMicState('error', onStateChange);
      onError?.({
        code: 'STT_UNSUPPORTED',
        message: support.reason ?? 'Speech recognition is unavailable in this browser.',
        recoverable: true,
      });
      return;
    }

    // Abort any existing instance cleanly first (prevents multiple simultaneous recognizers)
    this.abort();

    const mySession = ++sessionSeq;
    userRequestedStop = false;

    const win = window as SpeechRecognitionWindow;
    const RecognitionCtor = win.SpeechRecognition ?? win.webkitSpeechRecognition;
    if (!RecognitionCtor) return;

    // Preserved across automatic engine restarts so previously recognized words are NEVER lost
    let accumulatedFinal = '';
    let latestInterim = '';
    let currentSegmentFinal = '';
    let emittedFinal = false;
    let fatalError = false;
    let restartAttempts = 0;

    const buildFullText = () =>
      collapseStutteredChunks(
        mergeDeduplicatedText(
          mergeDeduplicatedText(accumulatedFinal, currentSegmentFinal),
          latestInterim,
        ),
      );

    const finishTurn = (fromManualStop = false) => {
      if (mySession !== sessionSeq || emittedFinal) return;
      emittedFinal = true;
      userRequestedStop = true;
      clearTimers();

      // Commit everything captured before closing
      const finalText = buildFullText();
      activeFinalize = null;

      if (activeRecognition) {
        try {
          activeRecognition.stop();
        } catch {
          // Ignore already stopped
        }
        activeRecognition = null;
      }

      if (finalText) {
        setMicState('processing', onStateChange);
        window.setTimeout(() => {
          if (mySession !== sessionSeq) return;
          setMicState('recognized', onStateChange);
          onFinal?.(finalText);
          onEnd?.();
        }, fromManualStop ? 120 : 180);
      } else {
        setMicState('error', onStateChange);
        onError?.({
          code: 'EMPTY_INPUT',
          message:
            "I didn't catch any complete words that time. Tap the mic and speak a bit closer, or type below!",
          recoverable: true,
        });
        onEnd?.();
      }
    };

    activeFinalize = () => finishTurn(true);

    const resetSilenceWatchdog = () => {
      if (silenceTimer !== null) window.clearTimeout(silenceTimer);
      silenceTimer = window.setTimeout(() => {
        if (mySession !== sessionSeq || emittedFinal) return;
        const text = buildFullText();
        if (text) {
          finishTurn(false);
        } else {
          fatalError = true;
          userRequestedStop = true;
          clearTimers();
          if (activeRecognition) {
            try {
              activeRecognition.abort();
            } catch {
              // Ignore
            }
            activeRecognition = null;
          }
          setMicState('error', onStateChange);
          onError?.({
            code: 'RECOGNITION_TIMEOUT',
            message: 'Timed out waiting for speech. Tap the mic when you are ready!',
            recoverable: true,
          });
          onEnd?.();
        }
      }, maxSilenceMs);
    };

    const schedulePauseFinalize = () => {
      if (pauseTimer !== null) window.clearTimeout(pauseTimer);
      pauseTimer = window.setTimeout(() => {
        if (mySession !== sessionSeq || emittedFinal) return;
        if (buildFullText()) {
          finishTurn(false);
        }
      }, pauseGraceMs);
    };

    const spawnRecognizer = () => {
      if (mySession !== sessionSeq || userRequestedStop || emittedFinal || fatalError) {
        return;
      }

      const recognition = new RecognitionCtor();
      recognition.lang = getLocaleForLanguage(language);
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;
      currentSegmentFinal = '';
      latestInterim = '';

      recognition.onstart = () => {
        if (mySession !== sessionSeq) return;
        setMicState('listening', onStateChange);
        resetSilenceWatchdog();
      };

      recognition.onresult = (event) => {
        if (mySession !== sessionSeq || emittedFinal) return;
        restartAttempts = 0;

        let segFinal = '';
        let segInterim = '';

        // Always rebuild from index 0 cleanly to eliminate mobile Chrome duplicate echoes
        for (let i = 0; i < event.results.length; i += 1) {
          const result = event.results[i];
          const text = (result[0]?.transcript ?? '').trim();
          if (!text) continue;
          if (result.isFinal) {
            segFinal = mergeDeduplicatedText(segFinal, text);
          } else {
            segInterim = mergeDeduplicatedText(segInterim, text);
          }
        }

        currentSegmentFinal = segFinal;
        latestInterim = segInterim;

        const combined = buildFullText();
        if (combined) {
          onInterim?.(combined);
          resetSilenceWatchdog();
          // Give natural pauses plenty of grace before finalizing the complete sentence
          schedulePauseFinalize();
        }
      };

      recognition.onerror = (event) => {
        if (mySession !== sessionSeq || emittedFinal) return;

        // Ignore benign non-fatal pauses/aborts so we keep listening smoothly
        if (event.error === 'aborted') return;
        if (event.error === 'no-speech' && buildFullText()) {
          schedulePauseFinalize();
          return;
        }
        if (event.error === 'no-speech' && restartAttempts < 2 && !userRequestedStop) {
          return;
        }

        fatalError = true;
        userRequestedStop = true;
        clearTimers();
        activeFinalize = null;
        if (activeRecognition === recognition) activeRecognition = null;
        setMicState('error', onStateChange);
        onError?.(mapRecognitionError(event.error));
        onEnd?.();
      };

      recognition.onend = () => {
        if (mySession !== sessionSeq || emittedFinal) return;
        if (activeRecognition === recognition) activeRecognition = null;

        // Preserve finalized words from this segment before restarting or finishing
        if (currentSegmentFinal) {
          accumulatedFinal = mergeDeduplicatedText(accumulatedFinal, currentSegmentFinal);
          currentSegmentFinal = '';
        }

        if (fatalError) return;

        // Manual stop commits accumulated words immediately
        if (userRequestedStop) {
          finishTurn(true);
          return;
        }

        // If browser ended prematurely while the user paused mid-sentence, restart cleanly
        // without losing any previously captured words!
        if (restartAttempts < 3) {
          restartAttempts += 1;
          restartTimer = window.setTimeout(() => {
            if (mySession === sessionSeq && !userRequestedStop && !emittedFinal) {
              spawnRecognizer();
            }
          }, 180);
          return;
        }

        finishTurn(false);
      };

      activeRecognition = recognition;
      try {
        recognition.start();
      } catch {
        fatalError = true;
        userRequestedStop = true;
        clearTimers();
        activeFinalize = null;
        activeRecognition = null;
        setMicState('error', onStateChange);
        onError?.({
          code: 'STT_UNSUPPORTED',
          message: 'Could not start microphone recognition. Please tap the mic again!',
          recoverable: true,
        });
        onEnd?.();
      }
    };

    spawnRecognizer();
  },

  stopListening(finalizeNow = true) {
    if (finalizeNow && activeFinalize) {
      activeFinalize();
      return;
    }
    this.abort();
  },

  abort() {
    sessionSeq += 1;
    userRequestedStop = true;
    activeFinalize = null;
    clearTimers();
    if (activeRecognition) {
      try {
        activeRecognition.abort();
      } catch {
        // Ignore
      }
      activeRecognition = null;
    }
    currentMicState = 'idle';
  },
};
