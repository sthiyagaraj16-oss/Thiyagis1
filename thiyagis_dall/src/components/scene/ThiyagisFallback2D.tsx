import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { MASCOT_REFERENCE_URL } from '../../config/companionConfig';
import type { AnimationState, TouchZone } from '../../types/companion';

interface ThiyagisFallback2DProps {
  animationState: AnimationState;
  onTouchZone: (zone: TouchZone) => void;
  reason?: string;
}

/**
 * Honest, lightweight 2D fallback used when WebGL is unavailable or when the user
 * switches to 2D view in Settings. Never pretends to be an animated 3D model.
 */
export function ThiyagisFallback2D({
  animationState,
  onTouchZone,
  reason,
}: ThiyagisFallback2DProps) {
  const [motionClass, setMotionClass] = useState('');

  useEffect(() => {
    switch (animationState) {
      case 'HAPPY':
        setMotionClass('animate-bounce');
        break;
      case 'LISTENING':
      case 'THINKING':
        setMotionClass('animate-pulse');
        break;
      default:
        setMotionClass('');
    }
  }, [animationState]);

  return (
    <div className="relative flex h-full w-full flex-col items-center justify-end pb-28 sm:pb-32">
      <motion.div
        initial={{ opacity: 0, scale: 0.94, y: 16 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.45, ease: 'easeOut' }}
        className="relative flex items-end justify-center"
      >
        <div
          className={`relative h-[52svh] max-h-[460px] w-[280px] overflow-hidden rounded-[2rem] border border-sunbeam-200/25 bg-black/35 shadow-glass backdrop-blur-sm sm:h-[58svh] sm:w-[320px] ${motionClass}`}
        >
          <img
            src={MASCOT_REFERENCE_URL}
            alt="THIYAGIS mascot reference in 2D fallback view"
            className="h-full w-full object-cover object-top"
          />

          {/* Subtle state halo */}
          {animationState === 'THINKING' && (
            <div className="pointer-events-none absolute inset-0 rounded-[2rem] ring-2 ring-sunbeam-400/70" />
          )}
          {animationState === 'LISTENING' && (
            <div className="pointer-events-none absolute inset-0 rounded-[2rem] ring-2 ring-cyan-300/70" />
          )}

          {/* Interactive touch zones over the 2D mascot */}
          <button
            type="button"
            aria-label="Tap Thiyagis hair"
            onClick={() => onTouchZone('head')}
            className="absolute left-1/4 top-[10%] h-[14%] w-1/2 rounded-full transition hover:bg-white/10 focus-visible:outline-sunbeam-300"
          />
          <button
            type="button"
            aria-label="Tap Thiyagis glasses"
            onClick={() => onTouchZone('glasses')}
            className="absolute left-[30%] top-[24%] h-[9%] w-[40%] rounded-full transition hover:bg-white/10 focus-visible:outline-sunbeam-300"
          />
          <button
            type="button"
            aria-label="Boop Thiyagis nose"
            onClick={() => onTouchZone('nose')}
            className="absolute left-[43%] top-[30%] h-[7%] w-[14%] rounded-full transition hover:bg-sunbeam-300/20 focus-visible:outline-sunbeam-300"
          />
          <button
            type="button"
            aria-label="Tap Thiyagis ID badge"
            onClick={() => onTouchZone('badge')}
            className="absolute left-[40%] top-[47%] h-[12%] w-[20%] rounded-lg transition hover:bg-white/10 focus-visible:outline-sunbeam-300"
          />

          <div className="absolute bottom-3 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full border border-white/15 bg-forest-950/75 px-3 py-1 text-[11px] font-semibold tracking-wide text-sunbeam-200 backdrop-blur-md">
            2D Reference Fallback {reason ? `• ${reason}` : ''}
          </div>
        </div>
      </motion.div>
    </div>
  );
}
