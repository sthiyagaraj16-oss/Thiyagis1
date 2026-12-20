import { useEffect, useRef, useState, type MutableRefObject } from 'react';
import type { AnimationState, BackdropTheme, TouchZone } from '../../types/companion';

export type SpriteFrameId =
  | 'idle'
  | 'talk-mid'
  | 'talk-open'
  | 'blink'
  | 'listening'
  | 'thinking'
  | 'happy'
  | 'surprised'
  | 'sad';

const SPRITE_FRAMES: { id: SpriteFrameId; src: string; lockedBody: boolean }[] = [
  { id: 'idle', src: '/assets/thiyagis/idle.webp', lockedBody: true },
  { id: 'talk-mid', src: '/assets/thiyagis/talk-mid.webp', lockedBody: true },
  { id: 'talk-open', src: '/assets/thiyagis/talk-open.webp', lockedBody: true },
  { id: 'blink', src: '/assets/thiyagis/blink.webp', lockedBody: true },
  { id: 'listening', src: '/assets/thiyagis/listening.webp', lockedBody: false },
  { id: 'thinking', src: '/assets/thiyagis/thinking.webp', lockedBody: false },
  { id: 'happy', src: '/assets/thiyagis/happy.webp', lockedBody: false },
  { id: 'surprised', src: '/assets/thiyagis/surprised.webp', lockedBody: false },
  { id: 'sad', src: '/assets/thiyagis/sad.webp', lockedBody: false },
];

interface ThiyagisAnimatedCharacterProps {
  animationState: AnimationState;
  backdrop: BackdropTheme;
  parallaxStrength: number;
  speakingEnergyRef?: MutableRefObject<number>;
  micLevelRef?: MutableRefObject<number>;
  onTouchZone: (zone: TouchZone) => void;
}

/**
 * Grounded, natural, zero-wobble HD animated THIYAGIS character:
 * - Shoes stay firmly planted on the terrace floor (NO pendulum rocking or wild bouncing!)
 * - Pixel-locked mouth & blink frames (idle / talk-mid / talk-open / blink) swap
 *   instantaneously for crisp, flicker-free lip-sync without teleporting arms!
 * - Posture/mood poses (listening / thinking / happy / surprised / sad) cross-fade
 *   smoothly like real animation transitions.
 * - Live energy shows up via real-time glowing stage rings, reactive equalizer halo,
 *   natural breathing, and one subtle elastic bounce only on touch or mood change.
 */
export function ThiyagisAnimatedCharacter({
  animationState,
  backdrop,
  parallaxStrength,
  speakingEnergyRef,
  micLevelRef,
  onTouchZone,
}: ThiyagisAnimatedCharacterProps) {
  const [activeFrame, setActiveFrame] = useState<SpriteFrameId>('idle');
  const [tapBurst, setTapBurst] = useState<{ id: number; top: string; left: string } | null>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const shadowRef = useRef<HTMLDivElement>(null);
  const speakRingRef = useRef<HTMLDivElement>(null);
  const listenRingRef = useRef<HTMLDivElement>(null);
  const pointerRef = useRef({ x: 0, y: 0, smoothX: 0, smoothY: 0 });
  const popRef = useRef(0);
  const activeFrameRef = useRef<SpriteFrameId>('idle');
  const stateRef = useRef<AnimationState>(animationState);
  const isRomantic = backdrop === 'romantic';

  useEffect(() => {
    stateRef.current = animationState;
    // Tiny grounded anticipation nod only on mood change
    popRef.current = Math.max(popRef.current, 0.36);
  }, [animationState]);

  // Eagerly decode all 9 frames so lip-sync & blinks never flicker
  useEffect(() => {
    for (const frame of SPRITE_FRAMES) {
      const img = new Image();
      img.src = frame.src;
      img.decode?.().catch(() => {});
    }
  }, []);

  useEffect(() => {
    const onMove = (event: PointerEvent) => {
      pointerRef.current.x = (event.clientX / window.innerWidth - 0.5) * 2;
      pointerRef.current.y = (event.clientY / window.innerHeight - 0.5) * 2;
    };
    const onLeave = () => {
      pointerRef.current.x = 0;
      pointerRef.current.y = 0;
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerleave', onLeave);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerleave', onLeave);
    };
  }, []);

  useEffect(() => {
    let rafId = 0;
    const startTime = performance.now();
    let lastTime = startTime;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      const t = (now - startTime) / 1000;
      const currentState = stateRef.current;

      const liveEnergy = speakingEnergyRef ? speakingEnergyRef.current : 0.6;
      if (speakingEnergyRef) {
        speakingEnergyRef.current +=
          (0.18 - speakingEnergyRef.current) * (1 - Math.exp(-8 * dt));
      }

      const liveMic = micLevelRef ? micLevelRef.current : 0;
      if (micLevelRef) {
        micLevelRef.current += (0 - micLevelRef.current) * (1 - Math.exp(-8 * dt));
      }

      const pr = pointerRef.current;
      pr.smoothX += (pr.x - pr.smoothX) * (1 - Math.exp(-5.5 * dt));
      pr.smoothY += (pr.y - pr.smoothY) * (1 - Math.exp(-5.5 * dt));
      popRef.current += (0 - popRef.current) * (1 - Math.exp(-10 * dt));

      // Clean, believable frame selection — ZERO arm teleporting while speaking!
      let desired: SpriteFrameId = 'idle';
      const blinkCycle = t % 4.3;
      const isBlinking =
        blinkCycle > 4.14 || (t % 11.8 > 11.62 && t % 11.8 < 11.75);

      switch (currentState) {
        case 'IDLE':
          desired = isBlinking ? 'blink' : 'idle';
          break;
        case 'LISTENING':
          desired = isBlinking ? 'blink' : 'listening';
          break;
        case 'THINKING':
          desired = 'thinking';
          break;
        case 'HAPPY':
          desired = 'happy';
          break;
        case 'SURPRISED':
          desired = 'surprised';
          break;
        case 'SAD':
          desired = 'sad';
          break;
        case 'SPEAKING': {
          // Stay strictly on the pixel-locked talking body for razor-clean lip-sync!
          const mouthSignal =
            liveEnergy > 0.08
              ? liveEnergy * (0.76 + Math.sin(t * 21) * 0.24)
              : (Math.sin(t * 11) * 0.5 + 0.5) * 0.42;
          if (mouthSignal > 0.56) {
            desired = 'talk-open';
          } else if (mouthSignal > 0.22) {
            desired = 'talk-mid';
          } else {
            desired = 'idle';
          }
          break;
        }
      }

      if (desired !== activeFrameRef.current) {
        activeFrameRef.current = desired;
        setActiveFrame(desired);
      }

      // Grounded, rock-steady natural motion (feet NEVER slide or swing like a cutout!)
      if (stageRef.current) {
        const m = prefersReducedMotion ? 0 : 1;
        // Subtle natural chest breathing only (~0.7%)
        const breathe = Math.sin(t * 1.85) * m;
        const scaleY = 1 + breathe * 0.0075 + popRef.current * 0.018;
        const scaleX = 1 - breathe * 0.0025 - popRef.current * 0.01;
        // Gentle depth look-at tilt (tiny & realistic, max ~2.5 deg)
        const tiltY = pr.smoothX * 3.2 * parallaxStrength * m;
        const tiltX = -pr.smoothY * 1.8 * parallaxStrength * m;

        stageRef.current.style.transform = `perspective(1400px) rotateX(${tiltX.toFixed(2)}deg) rotateY(${tiltY.toFixed(2)}deg) scale(${scaleX.toFixed(4)}, ${scaleY.toFixed(4)})`;

        if (shadowRef.current) {
          shadowRef.current.style.transform = `translateX(-50%) scaleX(${(1 + breathe * 0.015).toFixed(3)})`;
          shadowRef.current.style.opacity = '0.82';
        }

        // Live audio-reactive speaking aura (instead of shaking the whole character!)
        if (speakRingRef.current) {
          if (currentState === 'SPEAKING') {
            const glowScale = 0.96 + liveEnergy * 0.28;
            speakRingRef.current.style.transform = `translateX(-50%) scale(${glowScale.toFixed(3)})`;
            speakRingRef.current.style.opacity = (0.35 + liveEnergy * 0.58).toFixed(2);
          } else {
            speakRingRef.current.style.opacity = '0';
          }
        }

        // Live voice-volume listening ring
        if (listenRingRef.current) {
          if (currentState === 'LISTENING') {
            const ringScale = 0.95 + liveMic * 0.34;
            listenRingRef.current.style.transform = `translateX(-50%) scale(${ringScale.toFixed(3)})`;
            listenRingRef.current.style.opacity = (0.42 + liveMic * 0.52).toFixed(2);
          } else {
            listenRingRef.current.style.opacity = '0';
          }
        }
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [micLevelRef, parallaxStrength, speakingEnergyRef]);

  const handleTouch = (zone: TouchZone, burstLeft = '50%', burstTop = '22%') => {
    popRef.current = 1;
    const id = Date.now();
    setTapBurst({ id, left: burstLeft, top: burstTop });
    window.setTimeout(() => {
      setTapBurst((prev) => (prev && prev.id === id ? null : prev));
    }, 700);
    onTouchZone(zone);
  };

  return (
    <div className="pointer-events-none relative flex h-full w-full items-end justify-center pb-[126px] sm:pb-[92px]">
      <div className="relative flex items-end justify-center">
        {/* Ambient rim aura matched to scene */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 top-[10%] h-[70%] w-[98%] -translate-x-1/2 rounded-full blur-3xl"
          style={{
            background: isRomantic
              ? 'radial-gradient(ellipse at center, rgba(244, 114, 182, 0.34) 0%, rgba(168, 85, 247, 0.14) 52%, rgba(0, 0, 0, 0) 78%)'
              : 'radial-gradient(ellipse at center, rgba(255, 224, 138, 0.34) 0%, rgba(255, 198, 92, 0.08) 55%, rgba(0, 0, 0, 0) 78%)',
          }}
        />

        {/* Grounded contact shadow right under his shoes */}
        <div
          ref={shadowRef}
          aria-hidden="true"
          className="pointer-events-none absolute bottom-[4.4%] left-1/2 h-[22px] w-[42%] -translate-x-1/2 rounded-full blur-[5px]"
          style={{
            background: isRomantic
              ? 'radial-gradient(ellipse at center, rgba(20, 6, 30, 0.88) 0%, rgba(42, 10, 52, 0.45) 54%, rgba(20, 6, 30, 0) 80%)'
              : 'radial-gradient(ellipse at center, rgba(16, 12, 6, 0.82) 0%, rgba(16, 12, 6, 0.44) 52%, rgba(16, 12, 6, 0) 78%)',
          }}
        />

        {/* Rock-steady grounded animated character frame */}
        <div
          ref={stageRef}
          className="doll-live-float pointer-events-auto relative aspect-[2/3] h-[63dvh] max-h-[630px] min-h-[340px] origin-bottom select-none will-change-transform sm:h-[75dvh] sm:max-h-[700px]"
        >
          {/* Voice-reactive aura & expanding ripple waves behind head when SPEAKING */}
          <div
            ref={speakRingRef}
            aria-hidden="true"
            className="pointer-events-none absolute left-1/2 top-[6%] h-[34%] w-[52%] -translate-x-1/2 rounded-full border-2 border-pink-400/90 opacity-0 shadow-[0_0_28px_rgba(244,114,182,0.75)] transition-opacity duration-200"
          />
          {animationState === 'SPEAKING' && (
            <>
              <span
                aria-hidden="true"
                className="soundwave-ring pointer-events-none absolute left-1/2 top-[6%] h-[34%] w-[52%] rounded-full border border-fuchsia-300/75"
              />
              <span
                aria-hidden="true"
                className="soundwave-ring pointer-events-none absolute left-1/2 top-[6%] h-[34%] w-[52%] rounded-full border border-pink-300/60"
                style={{ animationDelay: '0.6s' }}
              />
            </>
          )}

          {/* Voice-reactive cyan ring & expanding ripple when LISTENING */}
          <div
            ref={listenRingRef}
            aria-hidden="true"
            className="pointer-events-none absolute left-1/2 top-[6%] h-[34%] w-[52%] -translate-x-1/2 rounded-full border-2 border-sky-300/90 opacity-0 shadow-[0_0_26px_rgba(56,189,248,0.72)] transition-opacity duration-200"
          />
          {animationState === 'LISTENING' && (
            <span
              aria-hidden="true"
              className="soundwave-ring pointer-events-none absolute left-1/2 top-[6%] h-[34%] w-[52%] rounded-full border border-cyan-200/75"
            />
          )}

          {/* Analyzing / Thinking orbiting sparkles */}
          {animationState === 'THINKING' && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute left-1/2 top-[2%] h-[18%] w-[58%] -translate-x-1/2"
            >
              <span className="analyze-orb-1 absolute left-[8%] top-[40%] h-3.5 w-3.5 rounded-full bg-pink-300 shadow-[0_0_16px_rgba(244,114,182,0.95)]" />
              <span className="analyze-orb-2 absolute right-[8%] top-[30%] h-3 w-3 rounded-full bg-purple-300 shadow-[0_0_14px_rgba(192,132,252,0.95)]" />
              <span className="analyze-orb-3 absolute left-[46%] top-[0%] h-2.5 w-2.5 rounded-full bg-amber-200 shadow-[0_0_14px_rgba(253,230,138,0.95)]" />
            </div>
          )}

          {/* Happy twinkling sparkle bursts */}
          {animationState === 'HAPPY' && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute left-1/2 top-[4%] h-[28%] w-[78%] -translate-x-1/2"
            >
              <span className="happy-twinkle absolute left-[8%] top-[24%] text-lg text-amber-200 drop-shadow-[0_0_10px_rgba(253,230,138,0.9)]">✦</span>
              <span className="happy-twinkle absolute right-[10%] top-[16%] text-xl text-pink-200 drop-shadow-[0_0_12px_rgba(244,114,182,0.95)]" style={{ animationDelay: '-0.6s' }}>✦</span>
              <span className="happy-twinkle absolute left-[24%] top-[0%] text-sm text-fuchsia-200 drop-shadow-[0_0_10px_rgba(232,121,249,0.9)]" style={{ animationDelay: '-1.1s' }}>✦</span>
            </div>
          )}

          {/* Surprised starburst pop */}
          {animationState === 'SURPRISED' && (
            <span
              aria-hidden="true"
              className="soundwave-ring pointer-events-none absolute left-1/2 top-[5%] h-[36%] w-[56%] rounded-full border-2 border-amber-300/85 shadow-[0_0_24px_rgba(251,191,36,0.65)]"
            />
          )}

          {/* Sad calm drifting shimmer droplets */}
          {animationState === 'SAD' && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute left-1/2 top-[12%] h-[24%] w-[54%] -translate-x-1/2"
            >
              <span className="sad-drop absolute left-[12%] top-[10%] h-2.5 w-1.5 rounded-full bg-indigo-300/80" />
              <span className="sad-drop absolute right-[14%] top-[0%] h-2.5 w-1.5 rounded-full bg-sky-300/80" style={{ animationDelay: '-0.9s' }} />
            </div>
          )}

          {/* Crisp elastic tap sparkle burst */}
          {tapBurst && (
            <span
              key={tapBurst.id}
              aria-hidden="true"
              className="spark-pop pointer-events-none absolute h-12 w-12 rounded-full border-2 border-pink-200/95 shadow-[0_0_22px_rgba(244,114,182,0.95)]"
              style={{ left: tapBurst.left, top: tapBurst.top }}
            />
          )}

          {/* Stacked WebP layers: pixel-locked lip-sync/blink switch instantaneously, mood poses cross-fade smoothly! */}
          {SPRITE_FRAMES.map((frame) => {
            const visible = frame.id === activeFrame;
            return (
              <img
                key={frame.id}
                src={frame.src}
                alt={visible ? `THIYAGIS animated character — ${animationState.toLowerCase()} expression` : ''}
                aria-hidden={!visible}
                draggable={false}
                className="pointer-events-none absolute inset-0 h-full w-full object-contain object-bottom"
                style={{
                  opacity: visible ? 1 : 0,
                  transition: frame.lockedBody
                    ? 'none'
                    : 'opacity 220ms cubic-bezier(0.22, 1, 0.36, 1)',
                  filter: isRomantic
                    ? 'contrast(1.03) saturate(1.04) drop-shadow(0 0 18px rgba(244,114,182,0.22)) drop-shadow(0 12px 20px rgba(18,6,30,0.42))'
                    : 'contrast(1.02) saturate(1.04) drop-shadow(0 10px 22px rgba(18,14,8,0.34))',
                }}
              />
            );
          })}

          {/* Interactive touch hotspots aligned to silhouette */}
          <button
            type="button"
            aria-label="Tap Thiyagis shirt"
            onClick={() => handleTouch('body', '50%', '44%')}
            className="absolute left-[34%] top-[33%] h-[20%] w-[32%] rounded-3xl bg-transparent"
          />
          <button
            type="button"
            aria-label="Pat Thiyagis curly hair"
            onClick={() => handleTouch('head', '50%', '11%')}
            className="absolute left-[34%] top-[6%] h-[11%] w-[32%] rounded-full bg-transparent"
          />
          <button
            type="button"
            aria-label="Tap Thiyagis glasses"
            onClick={() => handleTouch('glasses', '50%', '19%')}
            className="absolute left-[38%] top-[16.5%] h-[6.5%] w-[24%] rounded-full bg-transparent"
          />
          <button
            type="button"
            aria-label="Boop Thiyagis nose"
            onClick={() => handleTouch('nose', '50%', '22.5%')}
            className="absolute left-[46.5%] top-[20.5%] h-[4.5%] w-[7%] rounded-full bg-transparent"
          />
          <button
            type="button"
            aria-label="Tap Thiyagis cheek playfully"
            onClick={() => handleTouch('face', '50%', '26%')}
            className="absolute left-[39%] top-[23%] h-[6%] w-[22%] rounded-full bg-transparent"
          />
          <button
            type="button"
            aria-label="Tap Thiyagis ID badge"
            onClick={() => handleTouch('badge', '50%', '46%')}
            className="absolute left-[45%] top-[42%] h-[9%] w-[10%] rounded-md bg-transparent"
          />
        </div>
      </div>
    </div>
  );
}
