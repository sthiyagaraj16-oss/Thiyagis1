import { lazy, Suspense, type MutableRefObject } from 'react';
import { RomanticAtmosphere } from './RomanticAtmosphere';
import { SunlitMotes } from './SunlitMotes';
import { ThiyagisAnimatedCharacter } from './ThiyagisAnimatedCharacter';
import { ThiyagisFallback2D } from './ThiyagisFallback2D';
import type {
  AnimationState,
  BackdropTheme,
  RenderMode,
  TouchZone,
} from '../../types/companion';

const LazyGlbViewer = lazy(() =>
  import('./ThiyagisModelLoader').then((m) => ({ default: m.ThiyagisGlbViewer })),
);

interface ThiyagisSceneProps {
  animationState: AnimationState;
  renderMode: RenderMode;
  backdrop: BackdropTheme;
  showHearts: boolean;
  showPetals: boolean;
  sunMotes: boolean;
  parallaxStrength: number;
  speakingEnergyRef?: MutableRefObject<number>;
  micLevelRef?: MutableRefObject<number>;
  glbModelUrl?: string;
  onTouchZone: (zone: TouchZone) => void;
}

export function ThiyagisScene({
  animationState,
  renderMode,
  backdrop,
  showHearts,
  showPetals,
  sunMotes,
  parallaxStrength,
  speakingEnergyRef,
  micLevelRef,
  glbModelUrl,
  onTouchZone,
}: ThiyagisSceneProps) {
  const isRomantic = backdrop === 'romantic';

  const animatedMascot = (
    <ThiyagisAnimatedCharacter
      animationState={animationState}
      backdrop={backdrop}
      parallaxStrength={parallaxStrength}
      speakingEnergyRef={speakingEnergyRef}
      micLevelRef={micLevelRef}
      onTouchZone={onTouchZone}
    />
  );

  return (
    <div className="relative h-full w-full">
      {isRomantic ? (
        <RomanticAtmosphere showHearts={showHearts} showPetals={showPetals} />
      ) : (
        <SunlitMotes enabled={sunMotes} />
      )}

      {renderMode === 'reference' ? (
        <ThiyagisFallback2D
          animationState={animationState}
          onTouchZone={onTouchZone}
          reason="Original photo view"
        />
      ) : glbModelUrl ? (
        <Suspense fallback={animatedMascot}>
          <LazyGlbViewer
            url={glbModelUrl}
            onTouchZone={onTouchZone}
            fallback={animatedMascot}
          />
        </Suspense>
      ) : (
        animatedMascot
      )}
    </div>
  );
}
