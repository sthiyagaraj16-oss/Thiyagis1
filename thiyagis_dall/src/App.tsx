import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CARTOON_TONE_PRESETS,
  DEFAULT_SETTINGS,
  SUPPORTED_LANGUAGES,
  WELCOME_MESSAGE,
} from './config/companionConfig';
import {
  isCapturingAudio,
  isMediaRecorderSupported,
  playCartoonShiftedAudio,
  startAudioCapture,
  stopAudioCapture,
  stopCartoonAudioPlayback,
  transcribeViaBackend,
} from './services/audioRepeatService';
import { getTouchReaction } from './services/characterAnimationService';
import {
  conversationService,
  type ConversationTurn,
} from './services/conversationService';
import { repeatService } from './services/repeatService';
import { speechRecognitionService } from './services/speechRecognitionService';
import { textToSpeechService } from './services/textToSpeechService';
import { ThiyagisScene } from './components/scene/ThiyagisScene';
import { AnimationStateBar } from './components/ui/AnimationStateBar';
import { ControlDock } from './components/ui/ControlDock';
import { ForestBackdrop } from './components/ui/ForestBackdrop';
import { HeaderBar } from './components/ui/HeaderBar';
import { SettingsDialog } from './components/ui/SettingsDialog';
import { SpeechBubble } from './components/ui/SpeechBubble';
import type {
  AnimationState,
  CartoonTonePreset,
  CompanionMode,
  CompanionSettings,
  MicState,
  SpeechBubbleMessage,
  SupportedLanguageCode,
  TouchZone,
} from './types/companion';

const SETTINGS_STORAGE_KEY = 'thiyagis.settings.v3';

const AUTO_ANALYZE_SEQUENCE: { state: AnimationState; durationMs: number }[] = [
  { state: 'IDLE', durationMs: 4200 },
  { state: 'THINKING', durationMs: 3800 },
  { state: 'LISTENING', durationMs: 3400 },
];

function loadSavedSettings(): CompanionSettings {
  if (typeof window === 'undefined') return DEFAULT_SETTINGS;
  try {
    const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<CompanionSettings> & { renderMode?: string; voiceTone?: string };
    const validTone: CartoonTonePreset =
      parsed.voiceTone && parsed.voiceTone in CARTOON_TONE_PRESETS
        ? (parsed.voiceTone as CartoonTonePreset)
        : 'crazy-men';
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
      voiceTone: validTone,
      renderMode: parsed.renderMode === 'reference' ? 'reference' : 'animated',
      backdrop: parsed.backdrop === 'forest' ? 'forest' : 'romantic',
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

function makeMessage(
  speaker: SpeechBubbleMessage['speaker'],
  text: string,
  caption?: string,
): SpeechBubbleMessage {
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    speaker,
    text,
    caption,
    timestamp: Date.now(),
  };
}

export function App() {
  const [settings, setSettings] = useState<CompanionSettings>(loadSavedSettings);
  // Default to AI Chat Mode (Groq Whisper large-v3 STT + Groq LLM + Fish Audio male voice all live!)
  const [mode, setMode] = useState<CompanionMode>('conversation');
  const [languageCode, setLanguageCode] = useState<SupportedLanguageCode>('tanglish');
  const [animationState, setAnimationState] = useState<AnimationState>('THINKING');
  const [micState, setMicState] = useState<MicState>('idle');
  const [isTemporaryOverride, setIsTemporaryOverride] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [interimTranscript, setInterimTranscript] = useState('');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [history, setHistory] = useState<ConversationTurn[]>([]);
  const [cloudSttAvailable, setCloudSttAvailable] = useState(false);

  const [bubbleMessage, setBubbleMessage] = useState<SpeechBubbleMessage>(() =>
    makeMessage(
      'thiyagis',
      WELCOME_MESSAGE,
      'Tap the glowing Mic and speak Tamil, English, or Tanglish — powered by Whisper AI + Fish Audio!',
    ),
  );

  // Check backend STT/LLM/Voice availability cleanly on startup
  useEffect(() => {
    let active = true;
    void conversationService.checkHealth().then((status) => {
      if (active) setCloudSttAvailable(status.online && status.sttFallbackConfigured);
    });
    return () => {
      active = false;
    };
  }, []);

  // Shared mutable refs driving 60fps mouth lip-sync & live mic glow (zero React re-renders)
  const speakingEnergyRef = useRef(0.35);
  const micLevelRef = useRef(0);
  const lastRecordedAudioRef = useRef<Blob | null>(null);
  const actionTimersRef = useRef<number[]>([]);
  const mountedRef = useRef(true);
  const startMicRef = useRef<() => void>(() => {});

  const clearActionTimers = useCallback(() => {
    actionTimersRef.current.forEach((id) => window.clearTimeout(id));
    actionTimersRef.current = [];
  }, []);

  const schedule = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(fn, ms);
    actionTimersRef.current.push(id);
    return id;
  }, []);

  const stopAllAudio = useCallback(() => {
    speechRecognitionService.abort();
    stopAudioCapture(false);
    stopCartoonAudioPlayback();
    textToSpeechService.stop();
    setMicState('idle');
    setIsSpeaking(false);
    setInterimTranscript('');
    speakingEnergyRef.current = 0.3;
    micLevelRef.current = 0;
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      clearActionTimers();
      stopAllAudio();
    };
  }, [clearActionTimers, stopAllAudio]);

  useEffect(() => {
    try {
      window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // Ignore storage quota / privacy mode errors
    }
  }, [settings]);

  // Ambient multi-pose Auto-Analyze cycle
  useEffect(() => {
    if (
      !settings.autoAnalyze ||
      isTemporaryOverride ||
      micState === 'listening' ||
      micState === 'processing' ||
      isSpeaking
    ) {
      return;
    }

    let stepIndex = 0;
    let timerId = 0;
    let cancelled = false;

    const advance = () => {
      if (cancelled) return;
      const step = AUTO_ANALYZE_SEQUENCE[stepIndex % AUTO_ANALYZE_SEQUENCE.length];
      setAnimationState(step.state);
      stepIndex += 1;
      timerId = window.setTimeout(advance, step.durationMs);
    };

    advance();

    return () => {
      cancelled = true;
      window.clearTimeout(timerId);
    };
  }, [settings.autoAnalyze, isTemporaryOverride, micState, isSpeaking]);

  const selectedLanguage = useMemo(
    () =>
      SUPPORTED_LANGUAGES.find((l) => l.code === languageCode) ??
      SUPPORTED_LANGUAGES[0],
    [languageCode],
  );

  // Speak any text line aloud via browser TTS (using best locale match) with lip-sync
  const speakText = useCallback(
    async (
      text: string,
      options?: {
        afterState?: AnimationState;
        returnToAutoDelayMs?: number;
        allowAutoRestartMic?: boolean;
        captionOverride?: string;
        forceSpeak?: boolean;
      },
    ) => {
      if (!settings.voiceEnabled && !options?.forceSpeak) {
        setAnimationState(options?.afterState ?? 'HAPPY');
        schedule(() => {
          setStatusNote(null);
          setIsTemporaryOverride(false);
        }, options?.returnToAutoDelayMs ?? 1800);
        return;
      }

      setIsTemporaryOverride(true);
      setStatusNote('Speaking… tap mic button to interrupt');

      const result = await textToSpeechService.speak({
        text,
        language: languageCode === 'tanglish' ? 'en-IN' : languageCode,
        rate: settings.speechRate,
        pitch: settings.speechPitch,
        volume: settings.speechVolume,
        voiceUri: settings.preferredVoiceUri || undefined,
        onStart: () => {
          if (!mountedRef.current) return;
          setIsSpeaking(true);
          setAnimationState('SPEAKING');
          speakingEnergyRef.current = 0.9;
        },
        onBoundary: (energy) => {
          speakingEnergyRef.current = Math.max(speakingEnergyRef.current, energy);
        },
        onEnd: () => {
          if (!mountedRef.current) return;
          setIsSpeaking(false);
          speakingEnergyRef.current = 0.3;
        },
      });

      if (!mountedRef.current) return;

      if (result.error) {
        setStatusNote(result.error.message);
        setAnimationState('SAD');
        schedule(() => {
          setStatusNote(null);
          setIsTemporaryOverride(false);
        }, 3200);
        return;
      }

      if (options?.captionOverride) {
        setStatusNote(options.captionOverride);
      } else {
        setStatusNote(null);
      }

      if (options?.allowAutoRestartMic && settings.autoRestartMic) {
        schedule(() => {
          if (mountedRef.current) startMicRef.current();
        }, 380);
        return;
      }

      setAnimationState(options?.afterState ?? 'HAPPY');
      schedule(() => {
        if (!mountedRef.current) return;
        setStatusNote(null);
        setIsTemporaryOverride(false);
      }, options?.returnToAutoDelayMs ?? 1300);
    },
    [
      languageCode,
      schedule,
      settings.autoRestartMic,
      settings.preferredVoiceUri,
      settings.speechPitch,
      settings.speechRate,
      settings.speechVolume,
      settings.voiceEnabled,
    ],
  );

  // Replay captured raw audio in cute pitch-shifted cartoon tone (Talking Tom Repeat Mode!)
  const replayRecordedCartoonAudio = useCallback(
    async (blob: Blob, allowAutoRestart = false) => {
      const preset = CARTOON_TONE_PRESETS[settings.voiceTone];
      lastRecordedAudioRef.current = blob;
      setIsTemporaryOverride(true);
      setMicState('recognized');

      setBubbleMessage(
        makeMessage(
          'thiyagis',
          `Repeating your voice in ${preset.label} tone!`,
          'Raw audio captured — Tamil, English & Tanglish stay 100% intact!',
        ),
      );

      if (!settings.voiceEnabled) {
        setAnimationState('SPEAKING');
        schedule(() => {
          setMicState('idle');
          setIsTemporaryOverride(false);
        }, 1600);
        return;
      }

      setStatusNote(`Playing ${preset.shortLabel} tone (${preset.playbackRate.toFixed(2)}x)… tap Stop to interrupt`);

      const err = await playCartoonShiftedAudio(
        blob,
        settings.voiceTone,
        settings.speechVolume,
        {
          onStart: () => {
            if (!mountedRef.current) return;
            setIsSpeaking(true);
            setAnimationState('SPEAKING');
          },
          onAmplitude: (level) => {
            speakingEnergyRef.current = level;
          },
          onEnd: () => {
            if (!mountedRef.current) return;
            setIsSpeaking(false);
            speakingEnergyRef.current = 0.28;
          },
        },
      );

      if (!mountedRef.current) return;

      if (err) {
        setMicState('error');
        setStatusNote(err.message);
        setBubbleMessage(makeMessage('system', err.message, 'Audio playback error'));
        schedule(() => {
          setMicState('idle');
          setStatusNote(null);
          setIsTemporaryOverride(false);
        }, 3200);
        return;
      }

      setAnimationState('HAPPY');
      setStatusNote(`Repeated in ${preset.label} tone!`);

      if (allowAutoRestart && settings.autoRestartMic) {
        schedule(() => {
          if (mountedRef.current) startMicRef.current();
        }, 420);
        return;
      }

      schedule(() => {
        if (!mountedRef.current) return;
        setMicState('idle');
        setStatusNote(null);
        setIsTemporaryOverride(false);
      }, 1500);
    },
    [schedule, settings.autoRestartMic, settings.speechVolume, settings.voiceEnabled, settings.voiceTone],
  );

  // Handles finalized text utterances (from SpeechRecognition, Whisper fallback, or text input)
  const handleFinalTextTurn = useCallback(
    async (rawText: string, source: 'voice' | 'text') => {
      const cleaned = rawText.trim();
      if (!cleaned) return;

      clearActionTimers();
      textToSpeechService.stop();
      stopCartoonAudioPlayback();
      setIsSpeaking(false);
      setIsTemporaryOverride(true);
      setMicState(source === 'voice' ? 'recognized' : 'idle');

      setAnimationState('THINKING');
      setStatusNote(mode === 'repeat' ? 'Got it! Repeating back…' : 'Analyzing your question…');
      setBubbleMessage(
        makeMessage(
          'user',
          `“${cleaned}”`,
          source === 'voice' ? 'Final recognized speech' : 'Your message',
        ),
      );

      if (mode === 'repeat') {
        schedule(async () => {
          if (!mountedRef.current) return;
          setBubbleMessage(
            makeMessage('thiyagis', cleaned, `Repeat Mode • TTS (${selectedLanguage.shortCode})`),
          );

          if (!settings.voiceEnabled) {
            setAnimationState('SPEAKING');
            schedule(() => {
              setMicState('idle');
              setStatusNote(null);
              setIsTemporaryOverride(false);
            }, 2200);
            return;
          }

          const res = await repeatService.repeatUtterance({
            text: cleaned,
            language: languageCode === 'tanglish' ? 'en-IN' : languageCode,
            rate: settings.speechRate,
            pitch: settings.speechPitch,
            volume: settings.speechVolume,
            voiceUri: settings.preferredVoiceUri || undefined,
            speakOutLoud: true,
            onStart: () => {
              if (!mountedRef.current) return;
              setIsSpeaking(true);
              setAnimationState('SPEAKING');
              speakingEnergyRef.current = 0.92;
            },
            onBoundary: (energy) => {
              speakingEnergyRef.current = Math.max(speakingEnergyRef.current, energy);
            },
            onEnd: () => {
              if (!mountedRef.current) return;
              setIsSpeaking(false);
              speakingEnergyRef.current = 0.3;
            },
          });

          if (!mountedRef.current) return;

          if (!res.ok && res.error) {
            setMicState('error');
            setStatusNote(res.error.message);
            setBubbleMessage(makeMessage('system', res.error.message, 'Voice playback issue'));
            schedule(() => {
              setMicState('idle');
              setStatusNote(null);
              setIsTemporaryOverride(false);
            }, 3400);
            return;
          }

          if (source === 'voice' && settings.autoRestartMic) {
            schedule(() => {
              if (mountedRef.current) startMicRef.current();
            }, 400);
            return;
          }

          setAnimationState('HAPPY');
          schedule(() => {
            if (!mountedRef.current) return;
            setMicState('idle');
            setStatusNote(null);
            setIsTemporaryOverride(false);
          }, 1400);
        }, 320);
        return;
      }

      // AI Conversation Mode: real backend API (/api/conversation) keeping keys in .env
      const conv = await conversationService.sendMessage(cleaned, languageCode, history);
      if (!mountedRef.current) return;

      if (!conv.ok || !conv.reply) {
        const honestMsg =
          conv.error?.message ??
          'Add GEMINI_API_KEY or OPENAI_API_KEY in .env and run `npm run server` for AI Chat replies!';
        setMicState('idle');
        setBubbleMessage(
          makeMessage(
            'system',
            honestMsg,
            'Backend .env required for AI Chat • Repeat Mode works right now!',
          ),
        );
        await speakText(
          'My AI backend key is not set yet. Add it in your dot env file, or switch to Repeat Mode!',
          {
            afterState: 'THINKING',
            returnToAutoDelayMs: 2000,
            captionOverride: 'Connect LLM key in .env for smart AI replies',
          },
        );
        return;
      }

      const nextHistory: ConversationTurn[] = [
        ...history.slice(-8),
        { role: 'user', content: cleaned, timestamp: Date.now() },
        { role: 'assistant', content: conv.reply, timestamp: Date.now() },
      ];
      setHistory(nextHistory);

      setBubbleMessage(
        makeMessage(
          'thiyagis',
          conv.reply,
          `AI reply (${conv.provider ?? 'backend'}) • ${selectedLanguage.shortCode}`,
        ),
      );

      await speakText(conv.reply, {
        afterState: 'HAPPY',
        allowAutoRestartMic: source === 'voice',
        returnToAutoDelayMs: 1400,
      });
    },
    [
      clearActionTimers,
      history,
      languageCode,
      mode,
      schedule,
      selectedLanguage.shortCode,
      settings.autoRestartMic,
      settings.preferredVoiceUri,
      settings.speechPitch,
      settings.speechRate,
      settings.speechVolume,
      settings.voiceEnabled,
      speakText,
    ],
  );

  const handleMicClick = useCallback(async () => {
    clearActionTimers();

    // 1. Interrupt active speech/audio playback immediately
    if (isSpeaking) {
      stopCartoonAudioPlayback();
      textToSpeechService.stop();
      setIsSpeaking(false);
      setMicState('idle');
      setAnimationState('IDLE');
      setIsTemporaryOverride(false);
      setStatusNote('Interrupted — ready to listen!');
      schedule(() => setStatusNote(null), 1500);
      return;
    }

    // 2. Manual stop during active recording / recognition commits the turn cleanly
    if (micState === 'listening') {
      if (isCapturingAudio()) {
        setMicState('processing');
        setAnimationState('THINKING');
        stopAudioCapture(true);
      } else {
        speechRecognitionService.stopListening(true);
      }
      return;
    }

    setIsTemporaryOverride(true);
    setInterimTranscript('');
    setAnimationState('LISTENING');

    // 3. Repeat Mode (Raw Audio Tone Shift) — captures Tamil, English & Tanglish verbatim!
    if (mode === 'repeat' && settings.repeatAudioMode === 'audio-pitch') {
      setStatusNote('Listening to your voice… speak Tamil, English, or Tanglish!');
      await startAudioCapture(
        {
          onStart: () => {
            if (!mountedRef.current) return;
            setMicState('listening');
            setAnimationState('LISTENING');
            setStatusNote(
              `Recording (${CARTOON_TONE_PRESETS[settings.voiceTone].shortLabel} tone)… pause or tap Stop`,
            );
          },
          onLevel: (level) => {
            micLevelRef.current = level;
          },
          onStop: (blob) => {
            if (!mountedRef.current) return;
            micLevelRef.current = 0;
            setMicState('processing');
            setAnimationState('THINKING');
            void replayRecordedCartoonAudio(blob, true);
          },
          onError: (err) => {
            if (!mountedRef.current) return;
            micLevelRef.current = 0;
            setMicState('error');
            setAnimationState('SAD');
            setStatusNote(err.message);
            setBubbleMessage(makeMessage('system', err.message, 'Microphone notice'));
            schedule(() => {
              setMicState('idle');
              setStatusNote(null);
              setIsTemporaryOverride(false);
            }, 4000);
          },
        },
        { autoStopOnSilence: true, silenceMs: 1900, maxDurationMs: 18000 },
      );
      return;
    }

    // 4. Primary Studio AI STT (Groq Whisper large-v3 via backend!) — WAY clearer than Chrome Web Speech API for Tamil & Tanglish!
    if (cloudSttAvailable && isMediaRecorderSupported()) {
      setStatusNote(`Listening with Whisper AI (${selectedLanguage.nativeLabel})…`);
      await startAudioCapture(
        {
          onStart: () => {
            if (!mountedRef.current) return;
            setMicState('listening');
            setAnimationState('LISTENING');
            setStatusNote(`Speak clearly (${selectedLanguage.nativeLabel})… pause when done or tap Stop`);
          },
          onLevel: (level) => {
            micLevelRef.current = level;
          },
          onStop: async (blob, mimeType) => {
            if (!mountedRef.current) return;
            micLevelRef.current = 0;
            setMicState('processing');
            setAnimationState('THINKING');
            setStatusNote('Understanding your speech (Whisper AI)…');

            const res = await transcribeViaBackend(blob, mimeType, languageCode);
            if (!mountedRef.current) return;
            if (!res.ok) {
              setMicState('error');
              setAnimationState('SAD');
              const msg = res.error?.message ?? 'Speech transcription failed. Please try again!';
              setStatusNote(msg);
              setBubbleMessage(makeMessage('system', msg, 'Whisper STT notice'));
              schedule(() => {
                setMicState('idle');
                setStatusNote(null);
                setIsTemporaryOverride(false);
              }, 4000);
              return;
            }
            const cleanText = (res.transcript ?? '').trim();
            if (!cleanText) {
              setMicState('error');
              setAnimationState('SAD');
              const msg = "I didn't hear clear words that time — speak a bit closer to the mic!";
              setStatusNote(msg);
              setBubbleMessage(makeMessage('system', msg, 'No clear speech heard'));
              schedule(() => {
                setMicState('idle');
                setStatusNote(null);
                setIsTemporaryOverride(false);
              }, 3400);
              return;
            }
            void handleFinalTextTurn(cleanText, 'voice');
          },
          onError: (err) => {
            if (!mountedRef.current) return;
            micLevelRef.current = 0;
            setMicState('error');
            setAnimationState('SAD');
            setStatusNote(err.message);
            setBubbleMessage(makeMessage('system', err.message, 'Microphone notice'));
            schedule(() => {
              setMicState('idle');
              setStatusNote(null);
              setIsTemporaryOverride(false);
            }, 3800);
          },
        },
        { autoStopOnSilence: true, silenceMs: 2200, maxDurationMs: 20000 },
      );
      return;
    }

    // 5. Fallback: Browser Web Speech API (if backend STT is offline)
    const sttSupport = speechRecognitionService.getSupport();
    if (sttSupport.supported) {
      await speechRecognitionService.startListening({
        language: languageCode,
        pauseGraceMs: 2100,
        maxSilenceMs: 12000,
        onStateChange: (next) => {
          if (!mountedRef.current) return;
          setMicState(next);
          if (next === 'listening') {
            setAnimationState('LISTENING');
            setStatusNote(`Listening (${selectedLanguage.nativeLabel})… pause when done`);
          } else if (next === 'processing') {
            setAnimationState('THINKING');
            setStatusNote('Finalizing your sentence…');
          }
        },
        onInterim: (transcript) => {
          if (!mountedRef.current) return;
          setInterimTranscript(transcript);
          // Pulse halo subtly when words arrive
          micLevelRef.current = Math.max(micLevelRef.current, 0.45);
        },
        onFinal: (completeSentence) => {
          if (!mountedRef.current) return;
          setInterimTranscript('');
          micLevelRef.current = 0;
          void handleFinalTextTurn(completeSentence, 'voice');
        },
        onError: (err) => {
          if (!mountedRef.current) return;
          setInterimTranscript('');
          micLevelRef.current = 0;
          setMicState('error');
          setAnimationState('SAD');
          setStatusNote(err.message);
          setBubbleMessage(
            makeMessage('system', err.message, 'Use Repeat raw audio or text input anytime'),
          );
          schedule(() => {
            setMicState('idle');
            setStatusNote(null);
            setIsTemporaryOverride(false);
          }, 4200);
        },
      });
      return;
    }

    // 5. Fallback when Web Speech API is unsupported: MediaRecorder -> backend Whisper STT proxy
    if (isMediaRecorderSupported()) {
      setStatusNote('Browser STT unavailable — recording for backend Whisper transcription…');
      await startAudioCapture(
        {
          onStart: () => {
            if (!mountedRef.current) return;
            setMicState('listening');
            setAnimationState('LISTENING');
          },
          onLevel: (level) => {
            micLevelRef.current = level;
          },
          onStop: async (blob, mimeType) => {
            if (!mountedRef.current) return;
            micLevelRef.current = 0;
            setMicState('processing');
            setAnimationState('THINKING');
            setStatusNote('Transcribing via backend /api/voice/transcribe…');

            const res = await transcribeViaBackend(blob, mimeType, languageCode);
            if (!mountedRef.current) return;
            if (!res.ok || !res.transcript) {
              setMicState('error');
              setAnimationState('SAD');
              const msg =
                res.error?.message ??
                'Could not transcribe audio. Configure OPENAI_API_KEY in .env or type below.';
              setStatusNote(msg);
              setBubbleMessage(makeMessage('system', msg, 'Cloud STT fallback notice'));
              schedule(() => {
                setMicState('idle');
                setStatusNote(null);
                setIsTemporaryOverride(false);
              }, 4400);
              return;
            }
            void handleFinalTextTurn(res.transcript, 'voice');
          },
          onError: (err) => {
            if (!mountedRef.current) return;
            micLevelRef.current = 0;
            setMicState('error');
            setAnimationState('SAD');
            setStatusNote(err.message);
            schedule(() => {
              setMicState('idle');
              setStatusNote(null);
              setIsTemporaryOverride(false);
            }, 4000);
          },
        },
        { autoStopOnSilence: true, silenceMs: 2000, maxDurationMs: 16000 },
      );
      return;
    }

    setMicState('error');
    setAnimationState('SAD');
    setBubbleMessage(
      makeMessage(
        'system',
        'Neither Web Speech API nor MediaRecorder is supported in this browser. Type your message below!',
        'Browser unsupported',
      ),
    );
  }, [
    clearActionTimers,
    cloudSttAvailable,
    handleFinalTextTurn,
    isSpeaking,
    languageCode,
    micState,
    mode,
    replayRecordedCartoonAudio,
    schedule,
    selectedLanguage.nativeLabel,
    settings.repeatAudioMode,
    settings.voiceTone,
  ]);

  useEffect(() => {
    startMicRef.current = () => {
      void handleMicClick();
    };
  }, [handleMicClick]);

  const handleUpdateSettings = useCallback((patch: Partial<CompanionSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleToggleVoice = useCallback(() => {
    setSettings((prev) => {
      const next = !prev.voiceEnabled;
      if (!next) {
        stopCartoonAudioPlayback();
        textToSpeechService.stop();
        setIsSpeaking(false);
        setStatusNote('Voice muted');
      } else {
        setStatusNote('Voice enabled');
      }
      schedule(() => setStatusNote(null), 1600);
      return { ...prev, voiceEnabled: next };
    });
  }, [schedule]);

  const handleSelectLanguage = useCallback(
    (code: SupportedLanguageCode) => {
      setLanguageCode(code);
      clearActionTimers();
      stopAllAudio();
      const chosen = SUPPORTED_LANGUAGES.find((l) => l.code === code);
      if (chosen) {
        setStatusNote(`Language: ${chosen.label}`);
        setBubbleMessage(makeMessage('thiyagis', chosen.welcomeHint, chosen.speechNote));
        setIsTemporaryOverride(true);
        setAnimationState('HAPPY');
        schedule(() => {
          setStatusNote(null);
          setIsTemporaryOverride(false);
        }, 2400);
      }
    },
    [clearActionTimers, schedule, stopAllAudio],
  );

  const handleChangeMode = useCallback(
    (nextMode: CompanionMode) => {
      setMode(nextMode);
      clearActionTimers();
      stopAllAudio();
      setIsTemporaryOverride(true);
      setAnimationState(nextMode === 'repeat' ? 'LISTENING' : 'THINKING');
      const line =
        nextMode === 'repeat'
          ? 'Repeat Mode ready! Speak Tamil, English, or Tanglish and I will replay your voice in a cute cartoon tone!'
          : 'AI Chat Mode ready! Connect your LLM API key inside .env and run the backend for smart Tanglish replies.';
      setBubbleMessage(
        makeMessage(
          'thiyagis',
          line,
          nextMode === 'repeat'
            ? 'Raw Audio Tone Shift • Zero STT errors'
            : 'Requires backend server (`npm run server`)',
        ),
      );
      schedule(() => {
        setIsTemporaryOverride(false);
      }, 2800);
    },
    [clearActionTimers, schedule, stopAllAudio],
  );

  const handleChangeTone = useCallback(
    (tone: CartoonTonePreset) => {
      setSettings((prev) => ({ ...prev, voiceTone: tone }));
      const preset = CARTOON_TONE_PRESETS[tone];
      setStatusNote(`Repeat tone: ${preset.label} (${preset.playbackRate.toFixed(2)}x)`);
      // If the user already recorded audio, replay it right away in the newly picked tone!
      if (lastRecordedAudioRef.current && mode === 'repeat' && settings.repeatAudioMode === 'audio-pitch') {
        void replayRecordedCartoonAudio(lastRecordedAudioRef.current, false);
        return;
      }
      schedule(() => setStatusNote(null), 1800);
    },
    [mode, replayRecordedCartoonAudio, schedule, settings.repeatAudioMode],
  );

  const handleSelectState = useCallback(
    (state: AnimationState) => {
      clearActionTimers();
      stopAllAudio();
      setSettings((prev) => ({ ...prev, autoAnalyze: false }));
      setIsTemporaryOverride(true);
      setAnimationState(state);
      setStatusNote(`Action: ${state.toLowerCase()}`);
    },
    [clearActionTimers, stopAllAudio],
  );

  const handleToggleAutoAnalyze = useCallback(() => {
    clearActionTimers();
    setIsTemporaryOverride(false);
    setStatusNote(null);
    setSettings((prev) => ({ ...prev, autoAnalyze: !prev.autoAnalyze }));
  }, [clearActionTimers]);

  const handleTouchZone = useCallback(
    (zone: TouchZone) => {
      const reaction = getTouchReaction(zone);
      clearActionTimers();
      speechRecognitionService.abort();
      stopAudioCapture(false);
      setMicState('idle');
      setIsTemporaryOverride(true);
      setAnimationState(reaction.state);
      setBubbleMessage(makeMessage('thiyagis', reaction.message, reaction.caption));
      setStatusNote(reaction.caption);

      if (settings.voiceEnabled) {
        void speakText(reaction.message, {
          afterState: reaction.state,
          returnToAutoDelayMs: 900,
        });
      } else {
        schedule(() => {
          setStatusNote(null);
          setIsTemporaryOverride(false);
        }, reaction.durationMs);
      }
    },
    [clearActionTimers, schedule, settings.voiceEnabled, speakText],
  );

  const handleReplayBubbleVoice = useCallback(() => {
    clearActionTimers();
    if (lastRecordedAudioRef.current && mode === 'repeat' && bubbleMessage.speaker === 'thiyagis' && bubbleMessage.text.startsWith('Repeating your voice')) {
      void replayRecordedCartoonAudio(lastRecordedAudioRef.current, false);
      return;
    }
    void speakText(bubbleMessage.text, { afterState: 'HAPPY', forceSpeak: true });
  }, [bubbleMessage.speaker, bubbleMessage.text, clearActionTimers, mode, replayRecordedCartoonAudio, speakText]);

  const handleStopVoice = useCallback(() => {
    stopCartoonAudioPlayback();
    textToSpeechService.stop();
    setIsSpeaking(false);
    setIsTemporaryOverride(false);
    setMicState('idle');
    setStatusNote('Voice stopped');
    schedule(() => setStatusNote(null), 1400);
  }, [schedule]);

  const handleTestVoice = useCallback(() => {
    clearActionTimers();
    setBubbleMessage(makeMessage('thiyagis', WELCOME_MESSAGE, 'Voice test'));
    void speakText(WELCOME_MESSAGE, { afterState: 'HAPPY', forceSpeak: true });
  }, [clearActionTimers, speakText]);

  const liveStatusLine =
    statusNote ??
    (micState === 'listening'
      ? mode === 'repeat' && settings.repeatAudioMode === 'audio-pitch'
        ? 'Listening… speak Tamil, English, or Tanglish!'
        : `Listening in ${selectedLanguage.nativeLabel}…`
      : micState === 'processing'
        ? 'Processing speech…'
        : isSpeaking
          ? 'Speaking… tap Stop to interrupt'
          : mode === 'repeat'
            ? `Repeat (${CARTOON_TONE_PRESETS[settings.voiceTone].shortLabel}) • Tap Mic & talk!`
            : `AI Chat • ${selectedLanguage.nativeLabel}`);

  return (
    <div className="relative flex h-[100dvh] w-full flex-col justify-between overflow-hidden bg-[#160924]">
      <ForestBackdrop
        backdrop={settings.backdrop}
        parallaxStrength={settings.parallaxStrength}
        readabilityScrim={settings.readabilityScrim}
      />

      <main className="fixed inset-0 z-[2]">
        <ThiyagisScene
          animationState={animationState}
          renderMode={settings.renderMode}
          backdrop={settings.backdrop}
          showHearts={settings.showHearts}
          showPetals={settings.showPetals}
          sunMotes={settings.sunMotes}
          parallaxStrength={settings.parallaxStrength}
          speakingEnergyRef={speakingEnergyRef}
          micLevelRef={micLevelRef}
          onTouchZone={handleTouchZone}
        />
      </main>

      <div className="pointer-events-none relative z-20 flex flex-col">
        <div className="pointer-events-auto">
          <HeaderBar
            selectedLanguage={selectedLanguage}
            voiceEnabled={settings.voiceEnabled}
            onToggleVoice={handleToggleVoice}
            onSelectLanguage={handleSelectLanguage}
            onOpenSettings={() => setSettingsOpen(true)}
          />
        </div>
        <SpeechBubble
          message={bubbleMessage}
          animationState={animationState}
          micState={micState}
          isSpeaking={isSpeaking}
          interimTranscript={interimTranscript}
          selectedLanguage={selectedLanguage}
          micLevelRef={micLevelRef}
          speakingEnergyRef={speakingEnergyRef}
          onReplayVoice={handleReplayBubbleVoice}
          onStopVoice={handleStopVoice}
        />
      </div>

      <div className="pointer-events-none relative z-20 flex flex-col">
        <div className="pointer-events-auto">
          <AnimationStateBar
            currentState={animationState}
            autoAnalyze={settings.autoAnalyze}
            onSelectState={handleSelectState}
            onToggleAutoAnalyze={handleToggleAutoAnalyze}
          />
        </div>
        <div className="pointer-events-auto">
          <ControlDock
            mode={mode}
            micState={micState}
            isSpeaking={isSpeaking}
            voiceTone={settings.voiceTone}
            repeatAudioMode={settings.repeatAudioMode}
            micLevelRef={micLevelRef}
            statusLine={liveStatusLine}
            onChangeMode={handleChangeMode}
            onChangeTone={handleChangeTone}
            onMicClick={() => void handleMicClick()}
            onSubmitText={(text) => void handleFinalTextTurn(text, 'text')}
          />
        </div>
      </div>

      <SettingsDialog
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        settings={settings}
        onUpdateSettings={handleUpdateSettings}
        onSelectTone={handleChangeTone}
        onTestVoice={handleTestVoice}
      />
    </div>
  );
}
