import { useEffect, useState } from 'react';
import {
  FOREST_BACKGROUND_URL,
  ROMANTIC_BACKGROUND_URL,
} from '../../config/companionConfig';
import type { BackdropTheme } from '../../types/companion';

interface ForestBackdropProps {
  backdrop: BackdropTheme;
  parallaxStrength: number;
  readabilityScrim: boolean;
}

/**
 * Full-screen responsive backdrop supporting the dreamy romantic cherry-blossom
 * scene (default) as well as the original forest pathway scene.
 */
export function ForestBackdrop({
  backdrop,
  parallaxStrength,
  readabilityScrim,
}: ForestBackdropProps) {
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const isRomantic = backdrop === 'romantic';

  useEffect(() => {
    if (parallaxStrength <= 0) {
      setOffset({ x: 0, y: 0 });
      return;
    }

    const handleMove = (event: PointerEvent) => {
      const nx = (event.clientX / window.innerWidth - 0.5) * 2;
      const ny = (event.clientY / window.innerHeight - 0.5) * 2;
      setOffset({
        x: -nx * 10 * parallaxStrength,
        y: -ny * 6 * parallaxStrength,
      });
    };

    window.addEventListener('pointermove', handleMove, { passive: true });
    return () => window.removeEventListener('pointermove', handleMove);
  }, [parallaxStrength]);

  return (
    <div
      className="pointer-events-none fixed inset-0 overflow-hidden"
      aria-hidden="true"
    >
      <img
        src={isRomantic ? ROMANTIC_BACKGROUND_URL : FOREST_BACKGROUND_URL}
        alt=""
        className="bg-ken-burns h-[106%] w-[106%] max-w-none -translate-x-[3%] -translate-y-[3%] object-cover object-[50%_58%] transition-transform duration-300 ease-out"
        style={{
          transform: `translate(calc(-3% + ${offset.x}px), calc(-3% + ${offset.y}px))`,
        }}
      />

      {/* Atmospheric center bloom unifying THIYAGIS with the scene lighting */}
      <div
        className="absolute inset-0"
        style={{
          background: isRomantic
            ? 'radial-gradient(ellipse 46% 42% at 50% 42%, rgba(244, 114, 182, 0.2) 0%, rgba(168, 85, 247, 0.08) 52%, rgba(0, 0, 0, 0) 100%)'
            : 'radial-gradient(ellipse 52% 38% at 44% 38%, rgba(255, 224, 138, 0.2) 0%, rgba(255, 210, 110, 0.05) 55%, rgba(0, 0, 0, 0) 100%)',
        }}
      />

      {/* Subtle edge-only scrim preserving center brightness & details */}
      {readabilityScrim && (
        <div
          className="absolute inset-0"
          style={{
            background: isRomantic
              ? 'linear-gradient(180deg, rgba(22, 8, 36, 0.42) 0%, rgba(22, 8, 36, 0.02) 24%, rgba(22, 8, 36, 0.0) 68%, rgba(18, 6, 30, 0.56) 100%)'
              : 'linear-gradient(180deg, rgba(10, 20, 8, 0.42) 0%, rgba(10, 20, 8, 0.04) 22%, rgba(10, 20, 8, 0.0) 68%, rgba(9, 17, 7, 0.56) 100%)',
          }}
        />
      )}
    </div>
  );
}
