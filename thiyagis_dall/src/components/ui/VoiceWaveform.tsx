import { useEffect, useRef, type MutableRefObject } from 'react';

interface VoiceWaveformProps {
  active: boolean;
  mode: 'listening' | 'speaking';
  energyRef: MutableRefObject<number>;
}

const BAR_WEIGHTS = [0.42, 0.72, 0.94, 0.62, 1.0, 0.78, 0.9, 0.56, 0.4];

/**
 * Live 60fps audio equalizer waveform driven directly by real microphone volume
 * (listening) or Fish Audio / Repeat Web Audio RMS amplitude (speaking).
 */
export function VoiceWaveform({ active, mode, energyRef }: VoiceWaveformProps) {
  const barRefs = useRef<(HTMLSpanElement | null)[]>([]);

  useEffect(() => {
    if (!active) return;
    let rafId = 0;
    const t0 = performance.now();

    const draw = (now: number) => {
      const t = (now - t0) / 1000;
      const energy = Math.max(0.08, energyRef.current);

      barRefs.current.forEach((bar, i) => {
        if (!bar) return;
        const wave = 0.5 + 0.5 * Math.sin(t * (mode === 'speaking' ? 14 : 10) + i * 0.9);
        const h = Math.round(6 + Math.min(1, energy * (0.65 + wave * 0.65)) * BAR_WEIGHTS[i] * 22);
        bar.style.height = `${h}px`;
      });

      rafId = window.requestAnimationFrame(draw);
    };

    rafId = window.requestAnimationFrame(draw);
    return () => window.cancelAnimationFrame(rafId);
  }, [active, energyRef, mode]);

  if (!active) return null;

  const barClass =
    mode === 'listening'
      ? 'bg-gradient-to-t from-sky-500 to-cyan-200 shadow-[0_0_8px_rgba(56,189,248,0.6)]'
      : 'bg-gradient-to-t from-purple-600 via-fuchsia-500 to-pink-300 shadow-[0_0_8px_rgba(244,114,182,0.55)]';

  return (
    <div
      className="flex h-7 items-center justify-center gap-1"
      aria-hidden="true"
    >
      {BAR_WEIGHTS.map((_, i) => (
        <span
          key={i}
          ref={(el) => {
            barRefs.current[i] = el;
          }}
          className={`w-1 rounded-full transition-[height] duration-75 ${barClass}`}
          style={{ height: '8px' }}
        />
      ))}
    </div>
  );
}
