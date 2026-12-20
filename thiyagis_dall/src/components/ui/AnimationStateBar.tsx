import { motion } from 'framer-motion';
import { Sparkles } from 'lucide-react';
import { ANIMATION_STATE_META } from '../../config/companionConfig';
import type { AnimationState } from '../../types/companion';

const ORDERED_STATES: AnimationState[] = [
  'THINKING',
  'LISTENING',
  'SPEAKING',
  'HAPPY',
  'SURPRISED',
  'SAD',
  'IDLE',
];

interface AnimationStateBarProps {
  currentState: AnimationState;
  autoAnalyze: boolean;
  onSelectState: (state: AnimationState) => void;
  onToggleAutoAnalyze: () => void;
}

export function AnimationStateBar({
  currentState,
  autoAnalyze,
  onSelectState,
  onToggleAutoAnalyze,
}: AnimationStateBarProps) {
  return (
    <motion.aside
      initial={{ opacity: 0, x: -18 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
      aria-label="Character mood and action selector"
      className="pointer-events-auto z-10 flex w-full items-center gap-1.5 overflow-x-auto px-3 pb-1.5 no-scrollbar sm:fixed sm:left-5 sm:top-1/2 sm:w-[138px] sm:-translate-y-1/2 sm:flex-col sm:items-stretch sm:overflow-visible sm:p-0"
    >
      <div className="glass-panel flex flex-shrink-0 items-center gap-1 rounded-[1.35rem] p-1.5 sm:flex-col sm:items-stretch sm:gap-1 sm:rounded-[1.6rem] sm:p-2">
        <button
          type="button"
          onClick={onToggleAutoAnalyze}
          aria-pressed={autoAnalyze}
          title="Cycle lively attentive actions automatically"
          className={`flex flex-shrink-0 snap-start items-center justify-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-extrabold tracking-wide transition ${
            autoAnalyze
              ? 'bg-gradient-to-r from-pink-400 via-fuchsia-500 to-purple-500 text-white shadow-[0_0_18px_rgba(244,114,182,0.55)]'
              : 'text-pink-100/80 hover:bg-white/10'
          }`}
        >
          <Sparkles className="h-3.5 w-3.5" />
          <span>Auto</span>
        </button>

        <div className="mx-0.5 h-5 w-px flex-shrink-0 bg-pink-200/20 sm:mx-2 sm:my-0.5 sm:h-px sm:w-auto" />

        {ORDERED_STATES.map((state) => {
          const meta = ANIMATION_STATE_META[state];
          const active = currentState === state;
          return (
            <button
              key={state}
              type="button"
              onClick={() => onSelectState(state)}
              aria-pressed={active}
              title={meta.shortDesc}
              className={`relative z-10 flex flex-shrink-0 snap-start items-center gap-2 rounded-full px-3 py-1.5 text-xs font-bold transition ${
                active ? 'text-white' : 'text-pink-100/80 hover:bg-white/10 hover:text-white'
              }`}
            >
              {active && (
                <motion.span
                  layoutId="mood-active-pill"
                  transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                  className="absolute inset-0 -z-10 rounded-full bg-white/18 ring-1 ring-pink-300/55 shadow-[0_0_12px_rgba(244,114,182,0.3)]"
                />
              )}
              <span
                className="h-2.5 w-2.5 rounded-full shadow-sm"
                style={{ backgroundColor: meta.accent }}
              />
              <span>{meta.label}</span>
            </button>
          );
        })}
      </div>
    </motion.aside>
  );
}
