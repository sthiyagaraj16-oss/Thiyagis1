import { useMemo } from 'react';

interface SunlitMotesProps {
  enabled: boolean;
}

interface MoteSpec {
  id: number;
  left: string;
  top: string;
  size: number;
  duration: number;
  delay: number;
  opacity: number;
}

/**
 * Lightweight GPU-composited golden forest dust/pollen motes matching the warm
 * dappled sunbeams of the uploaded forest trail.
 */
export function SunlitMotes({ enabled }: SunlitMotesProps) {
  const motes = useMemo<MoteSpec[]>(() => {
    let seed = 20261219;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    return Array.from({ length: 24 }, (_, id) => ({
      id,
      left: `${8 + rand() * 84}%`,
      top: `${10 + rand() * 78}%`,
      size: 3 + rand() * 6,
      duration: 7 + rand() * 10,
      delay: -rand() * 12,
      opacity: 0.28 + rand() * 0.45,
    }));
  }, []);

  if (!enabled) return null;

  return (
    <div
      className="pointer-events-none fixed inset-0 z-[1] overflow-hidden"
      aria-hidden="true"
    >
      {motes.map((m) => (
        <span
          key={m.id}
          className="sun-mote absolute rounded-full"
          style={{
            left: m.left,
            top: m.top,
            width: `${m.size}px`,
            height: `${m.size}px`,
            opacity: m.opacity,
            background:
              'radial-gradient(circle, rgba(255,248,214,0.95) 0%, rgba(255,220,126,0.45) 45%, rgba(255,205,96,0) 75%)',
            animationDuration: `${m.duration}s`,
            animationDelay: `${m.delay}s`,
          }}
        />
      ))}
    </div>
  );
}
