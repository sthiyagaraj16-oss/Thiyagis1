import { type MutableRefObject } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Square, Volume2 } from 'lucide-react';
import { ANIMATION_STATE_META, MIC_STATE_META } from '../../config/companionConfig';
import { VoiceWaveform } from './VoiceWaveform';
import type {
  AnimationState,
  LanguageOption,
  MicState,
  SpeechBubbleMessage,
} from '../../types/companion';

interface SpeechBubbleProps {
  message: SpeechBubbleMessage;
  animationState: AnimationState;
  micState: MicState;
  isSpeaking: boolean;
  interimTranscript: string;
  selectedLanguage: LanguageOption;
  micLevelRef: MutableRefObject<number>;
  speakingEnergyRef: MutableRefObject<number>;
  onReplayVoice: () => void;
  onStopVoice: () => void;
}

export function SpeechBubble({
  message,
  animationState,
  micState,
  isSpeaking,
  interimTranscript,
  selectedLanguage,
  micLevelRef,
  speakingEnergyRef,
  onReplayVoice,
  onStopVoice,
}: SpeechBubbleProps) {
  const meta = ANIMATION_STATE_META[animationState];
  const micMeta = MIC_STATE_META[micState];
  const isListening = micState === 'listening';
  const isProcessing = micState === 'processing';

  const displayedText =
    isListening && interimTranscript
      ? `“${interimTranscript}”`
      : message.text;

  const badgeLabel = isListening
    ? 'Listening…'
    : isProcessing
      ? 'Processing…'
      : isSpeaking
        ? 'Speaking…'
        : meta.badge;

  const badgeColor = isListening
    ? micMeta.color
    : isProcessing
      ? '#fbbf24'
      : isSpeaking
        ? '#ec4899'
        : meta.accent;

  return (
    <div className="pointer-events-none relative z-10 flex w-full justify-center px-3 pt-1 sm:justify-end sm:px-8 sm:pt-3 md:pr-[6%] lg:pr-[8%]">
      <AnimatePresence mode="wait">
        <motion.div
          key={isListening && interimTranscript ? 'live-interim' : message.id}
          initial={{ opacity: 0, y: 10, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -6, scale: 0.96 }}
          transition={{ duration: 0.22, ease: 'easeOut' }}
          className="glass-bubble pointer-events-auto relative max-w-[340px] rounded-[1.6rem] px-4 py-3 text-[#230b2e] sm:max-w-[360px] sm:rounded-[1.75rem] sm:px-5 sm:py-4"
          aria-live="polite"
        >
          <div className="mb-2 flex items-center gap-1.5">
            <span
              className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-extrabold tracking-wide text-[#240a30]"
              style={{ backgroundColor: `${badgeColor}33` }}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  isListening || isProcessing || isSpeaking || animationState === 'THINKING'
                    ? 'animate-ping'
                    : ''
                }`}
                style={{ backgroundColor: badgeColor }}
              />
              {badgeLabel}
            </span>

            {micState === 'recognized' && !isSpeaking && (
              <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-extrabold text-emerald-800">
                Recognized
              </span>
            )}

            <span className="ml-auto text-[10px] font-extrabold uppercase text-purple-900/60">
              {selectedLanguage.shortCode}
            </span>

            <button
              type="button"
              onClick={isSpeaking ? onStopVoice : onReplayVoice}
              aria-label={isSpeaking ? 'Stop speaking' : 'Speak message aloud'}
              title={isSpeaking ? 'Stop speaking' : 'Play aloud'}
              className="flex h-7 w-7 items-center justify-center rounded-full bg-purple-900/10 text-purple-950 transition hover:bg-pink-500/20"
            >
              {isSpeaking ? (
                <Square className="h-3 w-3 fill-current" />
              ) : (
                <Volume2 className="h-3.5 w-3.5" />
              )}
            </button>
          </div>

          <p className="font-display text-[15px] font-semibold leading-snug text-[#230b2e] sm:text-[16.5px]">
            {displayedText}
          </p>

          {(isListening || isSpeaking) && (
            <div className="mt-2">
              <VoiceWaveform
                active={isListening || isSpeaking}
                mode={isListening ? 'listening' : 'speaking'}
                energyRef={isListening ? micLevelRef : speakingEnergyRef}
              />
            </div>
          )}

          {(message.caption || isListening || isProcessing) && (
            <p className="mt-2 border-t border-purple-900/10 pt-1.5 text-[11px] font-semibold leading-tight text-purple-900/75">
              {isListening
                ? 'Listening live — pause briefly when done, or tap Stop.'
                : isProcessing
                  ? 'Finalizing your speech…'
                  : message.caption}
            </p>
          )}

          {/* Bubble tail pointing toward THIYAGIS */}
          <span
            aria-hidden="true"
            className="absolute -bottom-2.5 left-1/2 h-5 w-5 -translate-x-1/2 rotate-45 rounded-br-sm border-b-[1.5px] border-r-[1.5px] border-white/80 bg-[#f7ecfc] sm:left-10 sm:translate-x-0"
          />
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
