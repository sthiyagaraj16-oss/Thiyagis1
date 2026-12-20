import { useEffect, useRef, useState, type FormEvent, type MutableRefObject } from 'react';
import { motion } from 'framer-motion';
import { Bot, Mic, Repeat2, Send, Square } from 'lucide-react';
import {
  CARTOON_TONE_PRESETS,
  MIC_STATE_META,
} from '../../config/companionConfig';
import type {
  CartoonTonePreset,
  CompanionMode,
  MicState,
} from '../../types/companion';

interface ControlDockProps {
  mode: CompanionMode;
  micState: MicState;
  isSpeaking: boolean;
  voiceTone: CartoonTonePreset;
  repeatAudioMode: 'audio-pitch' | 'tts';
  micLevelRef: MutableRefObject<number>;
  statusLine: string;
  onChangeMode: (mode: CompanionMode) => void;
  onChangeTone: (tone: CartoonTonePreset) => void;
  onMicClick: () => void;
  onSubmitText: (text: string) => void;
}

const TONE_KEYS: CartoonTonePreset[] = [
  'crazy-men',
  'cool-men',
  'hyper-men',
  'robot-men',
  'chipmunk',
  'cute',
];

export function ControlDock({
  mode,
  micState,
  isSpeaking,
  voiceTone,
  repeatAudioMode,
  micLevelRef,
  statusLine,
  onChangeMode,
  onChangeTone,
  onMicClick,
  onSubmitText,
}: ControlDockProps) {
  const [draft, setDraft] = useState('');
  const glowRef = useRef<HTMLSpanElement>(null);

  const isListening = micState === 'listening';
  const isProcessing = micState === 'processing';
  const micMeta = MIC_STATE_META[micState];

  // Live audio-reactive ring glow scaled directly by real microphone volume
  useEffect(() => {
    if (!isListening) {
      if (glowRef.current) glowRef.current.style.transform = '';
      return;
    }
    let rafId = 0;
    const pulse = () => {
      if (glowRef.current) {
        const s = 1 + micLevelRef.current * 0.48;
        glowRef.current.style.transform = `scale(${s.toFixed(3)})`;
      }
      rafId = window.requestAnimationFrame(pulse);
    };
    rafId = window.requestAnimationFrame(pulse);
    return () => window.cancelAnimationFrame(rafId);
  }, [isListening, micLevelRef]);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const cleaned = draft.trim();
    if (!cleaned) return;
    onSubmitText(cleaned);
    setDraft('');
  };

  const micLabel = isSpeaking
    ? 'Interrupt speaking'
    : isListening
      ? 'Stop listening and finish turn'
      : 'Start speaking';

  const micButtonClass = isListening
    ? 'bg-gradient-to-br from-sky-200 via-sky-400 to-fuchsia-500 text-[#180726] shadow-[0_0_0_8px_rgba(56,189,248,0.28),0_0_32px_rgba(244,114,182,0.55)]'
    : isProcessing
      ? 'bg-gradient-to-br from-amber-200 via-pink-400 to-purple-500 text-[#180726] shadow-[0_0_0_8px_rgba(251,191,36,0.26),0_0_28px_rgba(244,114,182,0.45)]'
      : isSpeaking
        ? 'bg-gradient-to-br from-rose-300 via-pink-500 to-purple-600 text-white shadow-[0_0_0_8px_rgba(251,113,133,0.28),0_0_32px_rgba(236,72,153,0.55)]'
        : 'bg-gradient-to-br from-pink-300 via-fuchsia-500 to-purple-600 text-white shadow-[0_0_0_7px_rgba(244,114,182,0.24),0_0_32px_rgba(217,70,239,0.55)]';

  return (
    <motion.footer
      initial={{ opacity: 0, y: 18 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
      className="relative z-20 flex w-full flex-col items-center gap-2 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-1 sm:px-6 sm:pb-5"
    >
      {/* Status + Mic State Pill */}
      <div className="glass-panel flex max-w-full items-center gap-2 rounded-full px-3.5 py-1 text-[11px] font-bold text-pink-50">
        <span
          className={`h-2 w-2 flex-shrink-0 rounded-full ${
            isListening || isProcessing || isSpeaking ? 'animate-pulse' : ''
          }`}
          style={{
            backgroundColor: isSpeaking ? '#ec4899' : micMeta.color,
          }}
        />
        <span className="truncate">{statusLine}</span>
        {mode === 'repeat' && repeatAudioMode === 'audio-pitch' && (
          <div className="hidden items-center gap-0.5 border-l border-white/15 pl-2 md:flex">
            {TONE_KEYS.map((key) => {
              const p = CARTOON_TONE_PRESETS[key];
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => onChangeTone(key)}
                  title={p.desc}
                  className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold transition ${
                    voiceTone === key
                      ? 'bg-gradient-to-r from-pink-400 to-purple-400 text-[#1e0629] shadow-sm'
                      : 'text-pink-100/75 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  {p.shortLabel}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Main capsule control bar */}
      <div className="glass-panel flex w-full max-w-3xl flex-wrap items-center justify-between gap-2.5 rounded-[1.8rem] p-2 sm:flex-nowrap sm:gap-3 sm:rounded-full sm:px-3 sm:py-2">
        {/* Repeat / AI Chat switch */}
        <div
          role="group"
          aria-label="Companion mode"
          className="relative flex flex-shrink-0 items-center rounded-full bg-black/35 p-1 ring-1 ring-pink-200/15"
        >
          {(['repeat', 'conversation'] as CompanionMode[]).map((item) => {
            const active = mode === item;
            return (
              <button
                key={item}
                type="button"
                onClick={() => onChangeMode(item)}
                aria-pressed={active}
                className={`relative z-10 flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-extrabold transition ${
                  active ? 'text-[#21072c]' : 'text-pink-100/80 hover:text-white'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="mode-active-pill"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className="absolute inset-0 -z-10 rounded-full bg-gradient-to-r from-pink-200 via-pink-300 to-fuchsia-300 shadow-sm"
                  />
                )}
                {item === 'repeat' ? (
                  <>
                    <Repeat2 className="h-3.5 w-3.5" />
                    <span>Repeat</span>
                  </>
                ) : (
                  <>
                    <Bot className="h-3.5 w-3.5" />
                    <span>AI Chat</span>
                  </>
                )}
              </button>
            );
          })}
        </div>

        {/* Center Glowing Microphone Button */}
        <div className="relative flex flex-shrink-0 items-center justify-center sm:mx-1">
          <span
            ref={glowRef}
            aria-hidden="true"
            className={`pointer-events-none absolute h-[58px] w-[58px] rounded-full border-2 sm:h-[66px] sm:w-[66px] ${
              isListening
                ? 'border-sky-300/90'
                : isSpeaking
                  ? 'border-rose-300/85 mic-idle-ring'
                  : 'border-pink-300/80 mic-idle-ring'
            }`}
          />
          <button
            type="button"
            onClick={onMicClick}
            aria-label={micLabel}
            title={micLabel}
            className={`relative flex h-[54px] w-[54px] items-center justify-center rounded-full hover:brightness-110 sm:h-14 sm:w-14 ${micButtonClass}`}
          >
            {isListening || isSpeaking ? (
              <Square className="h-5 w-5 fill-current" strokeWidth={2.5} />
            ) : (
              <Mic className="h-6 w-6" strokeWidth={2.4} />
            )}
          </button>
        </div>

        {/* Text input for English, Tamil, or Tanglish */}
        <form
          onSubmit={handleSubmit}
          className="flex min-w-[190px] flex-1 items-center gap-1.5 rounded-full bg-black/35 py-1 pl-3.5 pr-1 ring-1 ring-pink-200/15 focus-within:ring-pink-300/65"
        >
          <input
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={
              mode === 'repeat'
                ? 'Type Tamil, English, or Tanglish to echo…'
                : 'Ask anything in Tamil, English, or Tanglish…'
            }
            aria-label="Message input"
            className="w-full bg-transparent text-sm font-semibold text-white placeholder:text-pink-100/50 focus:outline-none"
          />
          <button
            type="submit"
            disabled={!draft.trim()}
            aria-label="Send message"
            className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-pink-400 to-purple-500 text-white transition hover:brightness-110 disabled:cursor-not-allowed disabled:bg-white/15 disabled:bg-none disabled:text-white/40"
          >
            <Send className="h-4 w-4" strokeWidth={2.4} />
          </button>
        </form>
      </div>
    </motion.footer>
  );
}
