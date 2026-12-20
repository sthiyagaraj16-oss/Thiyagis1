import { Component, Suspense, type ReactNode } from 'react';
import { Canvas } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import type { TouchZone } from '../../types/companion';

interface ThiyagisGlbViewerProps {
  url: string;
  onTouchZone: (zone: TouchZone) => void;
  fallback: ReactNode;
}

function RiggedGlbMesh({
  url,
  onTouchZone,
}: {
  url: string;
  onTouchZone: (zone: TouchZone) => void;
}) {
  const gltf = useGLTF(url);
  return (
    <primitive
      object={gltf.scene}
      onClick={(e: { stopPropagation: () => void }) => {
        e.stopPropagation();
        onTouchZone('body');
      }}
    />
  );
}

class GlbErrorBoundary extends Component<
  { fallback: ReactNode; children: ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };
  static getDerivedStateFromError(): { hasError: boolean } {
    return { hasError: true };
  }
  render() {
    return this.state.hasError ? this.props.fallback : this.props.children;
  }
}

/**
 * Lazy-loadable rigged GLB viewer for whenever a custom Blender/Tripo3D
 * character model is exported to /public/models/thiyagis.glb.
 */
export function ThiyagisGlbViewer({ url, onTouchZone, fallback }: ThiyagisGlbViewerProps) {
  return (
    <GlbErrorBoundary fallback={fallback}>
      <Suspense fallback={fallback}>
        <Canvas
          shadows
          dpr={[1, 2]}
          gl={{ alpha: true, antialias: true }}
          camera={{ fov: 38, position: [0, 1.0, 4.2] }}
        >
          <hemisphereLight args={['#e8f5d8', '#4f462d', 1.15]} />
          <directionalLight position={[-2.6, 4.4, 3.6]} intensity={2.3} color="#ffe5b4" />
          <directionalLight position={[1.4, 2.8, -3.2]} intensity={1.4} color="#ffd582" />
          <RiggedGlbMesh url={url} onTouchZone={onTouchZone} />
        </Canvas>
      </Suspense>
    </GlbErrorBoundary>
  );
}
