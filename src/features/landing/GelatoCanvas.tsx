import { useEffect, useMemo, useRef, useState } from 'react';
import { FlatVessel } from '@/features/lab/FlatVessel';
import { MiniScoop } from '@/features/lab/MiniScoop';
import { useGelatoScene } from '@/features/lab/scene/useGelatoScene';
import type { StoryScene } from '@/domain/storyActs';
import { useNearViewport } from './hooks';

export interface CanvasFraming {
  readonly viewShift?: number;
  readonly cameraDistance?: number;
  readonly targetY?: number;
}

/** Low-memory devices and data-saver users get the flat gelato instead of three.js. */
function prefersLightweightStage(): boolean {
  if (typeof navigator === 'undefined') return false;
  const nav = navigator as Navigator & {
    deviceMemory?: number;
    connection?: { saveData?: boolean };
  };
  return (nav.deviceMemory !== undefined && nav.deviceMemory < 4) || nav.connection?.saveData === true;
}

/** Starts downloading the 3D chunk when the browser is idle, before any stage needs it. */
export function usePreloadScene(skip: boolean) {
  useEffect(() => {
    if (skip || typeof window === 'undefined') return;
    const preload = () => {
      void import('@/features/lab/scene/GelatoScene').catch(() => undefined);
    };
    if ('requestIdleCallback' in window) {
      const id = window.requestIdleCallback(preload, { timeout: 2500 });
      return () => window.cancelIdleCallback(id);
    }
    const id = globalThis.setTimeout(preload, 1500);
    return () => globalThis.clearTimeout(id);
  }, [skip]);
}

function FlatGelato({ scene }: { readonly scene: StoryScene }) {
  return (
    <div className="gelato-flat">
      <div className="gelato-flat-scoops">
        {[...scene.scoops].reverse().map((id) => (
          <div key={id} className="gelato-flat-scoop">
            <MiniScoop flavorId={id} size="lg" />
          </div>
        ))}
        {scene.catalystId !== 'puro' ? <span className="gelato-flat-crumbs" /> : null}
      </div>
      <div className="gelato-flat-vessel">
        <FlatVessel vesselId={scene.vesselId} />
      </div>
    </div>
  );
}

interface GelatoCanvasProps {
  readonly scene: StoryScene;
  readonly description: string;
  /** 0 frames the whole gelato, 1 moves in on the top ball. */
  readonly focus?: number;
  readonly framing?: CanvasFraming;
  readonly className?: string;
  /** What to show while the 3D chunk loads: the flat gelato, or nothing (the ball is born). */
  readonly loading?: 'flat' | 'none';
  /** Boot immediately instead of waiting for the stage to come near the viewport. */
  readonly eager?: boolean;
}

/**
 * The 3D gelato (three.js) on a transparent canvas, with the flat gelato as the fallback for
 * low-end devices, data saver and missing WebGL. Never draggable, so it cannot fight the scroll.
 */
export function GelatoCanvas({
  scene,
  description,
  focus = 0,
  framing,
  className = '',
  loading = 'flat',
  eager = false,
}: GelatoCanvasProps) {
  const [lightweight] = useState(prefersLightweightStage);
  usePreloadScene(lightweight || eager);

  const sceneState = useMemo(
    () => ({
      vesselId: scene.vesselId,
      catalystId: scene.catalystId,
      scoops: scene.scoops.map((id) => ({ id })),
    }),
    [scene]
  );

  const frameRef = useRef<HTMLDivElement>(null);
  const near = useNearViewport(frameRef);
  const { mode, hostRef, canvasRef, sceneRef } = useGelatoScene(sceneState, {
    framing,
    interactive: false,
    showTurntable: false,
    forceFlat: lightweight,
    enabled: eager || near,
  });

  useEffect(() => {
    if (mode === 'ready') sceneRef.current?.setFocus(focus);
  }, [focus, mode, sceneRef]);

  return (
    <div ref={frameRef} className={`gelato-canvas is-${mode} ${className}`.trim()}>
      <p className="sr-only">{description}</p>
      {mode === 'flat' ? (
        <FlatGelato scene={scene} />
      ) : (
        <div ref={hostRef} className="gelato-canvas-host">
          <canvas ref={canvasRef} className="gelato-canvas-el" aria-hidden="true" />
          {mode === 'loading' && loading === 'flat' ? <FlatGelato scene={scene} /> : null}
        </div>
      )}
    </div>
  );
}
