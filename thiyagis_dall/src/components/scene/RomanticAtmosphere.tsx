import { useMemo } from 'react';
import { Heart } from 'lucide-react';

interface RomanticAtmosphereProps {
  showHearts: boolean;
  showPetals: boolean;
}

interface FloatingHeartSpec {
  id: number;
  left: string;
  top: string;
  size: number;
  duration: number;
  delay: number;
  color: string;
}

interface PetalSpec {
  id: number;
  left: string;
  width: number;
  height: number;
  duration: number;
  delay: number;
  opacity: number;
}

/**
 * Dreamy ambient cherry-blossom petals and subtle floating glowing hearts framing
 * THIYAGIS without obstructing the character face, bubble, or controls.
 */
export function RomanticAtmosphere({
  showHearts,
  showPetals,
}: RomanticAtmosphereProps) {
  const hearts = useMemo<FloatingHeartSpec[]>(
    () => [
      { id: 0, left: '39%', top: '26%', size: 22, duration: 7.4, delay: -1.1, color: '#f9a8d4' },
      { id: 1, left: '58%', top: '22%', size: 26, duration: 8.2, delay: -3.4, color: '#f472b6' },
      { id: 2, left: '35%', top: '42%', size: 18, duration: 6.8, delay: -4.2, color: '#e879f9' },
      { id: 3, left: '61%', top: '40%', size: 22, duration: 7.9, delay: -2.0, color: '#fbcfe8' },
      { id: 4, left: '24%', top: '52%', size: 24, duration: 9.1, delay: -5.3, color: '#f472b6' },
      { id: 5, left: '78%', top: '48%', size: 20, duration: 8.5, delay: -0.7, color: '#d8b4fe' },
      { id: 6, left: '42%', top: '58%', size: 16, duration: 7.2, delay: -2.8, color: '#f9a8d4' },
    ],
    [],
  );

  const petals = useMemo<PetalSpec[]>(() => {
    let seed = 918273;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    return Array.from({ length: 18 }, (_, id) => ({
      id,
      left: `${rand() * 94 - 6}%`,
      width: 8 + rand() * 8,
      height: 5 + rand() * 5,
      duration: 9 + rand() * 9,
      delay: -rand() * 16,
      opacity: 0.48 + rand() * 0.42,
    }));
  }, []);

  if (!showHearts && !showPetals) return null;

  return (
    <div
      className="pointer-events-none fixed inset-0 z-[1] overflow-hidden"
      aria-hidden="true"
    >
      {/* Floating glowing neon pink/lavender heart outlines */}
      {showHearts &&
        hearts.map((h) => (
          <span
            key={h.id}
            className="heart-float romantic-heart-glow absolute"
            style={{
              left: h.left,
              top: h.top,
              color: h.color,
              animationDuration: `${h.duration}s`,
              animationDelay: `${h.delay}s`,
            }}
          >
            <Heart
              style={{ width: `${h.size}px`, height: `${h.size}px` }}
              strokeWidth={1.9}
              fill="rgba(244, 114, 182, 0.14)"
            />
          </span>
        ))}

      {/* Drifting cherry blossom petals */}
      {showPetals &&
        petals.map((p) => (
          <span
            key={p.id}
            className="petal-fall absolute top-0 rounded-full"
            style={{
              left: p.left,
              width: `${p.width}px`,
              height: `${p.height}px`,
              opacity: p.opacity,
              borderRadius: '70% 30% 60% 40%',
              background:
                'linear-gradient(135deg, rgba(255,214,234,0.95) 0%, rgba(244,114,182,0.82) 100%)',
              boxShadow: '0 0 8px rgba(249,168,212,0.55)',
              animationDuration: `${p.duration}s`,
              animationDelay: `${p.delay}s`,
            }}
          />
        ))}
    </div>
  );
}
