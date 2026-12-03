import { useEffect, useMemo, useRef, useState } from 'react';
import { FlatVessel } from '@/features/lab/FlatVessel';
import { MiniScoop } from '@/features/lab/MiniScoop';
import { useGelatoScene } from '@/features/lab/scene/useGelatoScene';
import type { StoryScene } from '@/domain/storyActs';

/** Centred (no callouts to make room for) and a little further back, so three scoops and the topping fit. */
const STAGE_FRAMING = Object.freeze({ viewShift: 0, cameraDistance: 20.5, targetY: 3.3 });

/** Low-memory devices and data-saver users get the flat gelato instead of three.js. */
function prefersLightweightStage(): boolean {
  if (typeof navigator === 'undefined') return false;
  const nav = navigator as Navigator & {
    deviceMemory?: number;
    connection?: { saveData?: boolean };
  };
  return (nav.deviceMemory !== undefined && nav.deviceMemory < 4) || nav.connection?.saveData === true;
}

/** Starts downloading the 3D chunk when the browser is idle, before the stage is needed. */
function usePreloadScene(skip: boolean) {
  useEffect(() => {
    if (skip || typeof window === 'undefined') return;
    const preload = () => {
      void import('@/features/lab/scene/GelatoScene').catch(() => undefined);
    };
    if ('requestIdleCallback' in window) {
      const id = window.requestIdleCallback(preload, { timeout: 4000 });
      return () => window.cancelIdleCallback(id);
    }
    const id = globalThis.setTimeout(preload, 2500);
    return () => globalThis.clearTimeout(id);
  }, [skip]);
}

/** Boots the stage once it is within a screen of the viewport. */
function useNearViewport(target: React.RefObject<HTMLElement | null>) {
  const [near, setNear] = useState(false);
  useEffect(() => {
    const el = target.current;
    if (!el || near) return;
    if (typeof IntersectionObserver === 'undefined') {
      setNear(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) setNear(true);
      },
      { rootMargin: '100% 0px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [target, near]);
  return near;
}

function FlatGelato({ scene }: { readonly scene: StoryScene }) {
  return (
    <div className="story-flat">
      <div className="story-flat-scoops">
        {[...scene.scoops].reverse().map((id) => (
          <div key={id} className="story-flat-scoop">
            <MiniScoop flavorId={id} size="lg" />
          </div>
        ))}
        {scene.catalystId !== 'puro' ? <span className="story-flat-crumbs" /> : null}
      </div>
      <div className="story-flat-vessel">
        <FlatVessel vesselId={scene.vesselId} />
      </div>
    </div>
  );
}

interface StoryStageProps {
  readonly scene: StoryScene;
  readonly description: string;
}

/**
 * The gelato being built. three.js when available (same scene as the Lab, centred and not
 * draggable so it never fights the page scroll), the flat gelato otherwise and while loading.
 */
export function StoryStage({ scene, description }: StoryStageProps) {
  const [lightweight] = useState(prefersLightweightStage);
  usePreloadScene(lightweight);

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
  const { mode, hostRef, canvasRef } = useGelatoScene(sceneState, {
    framing: STAGE_FRAMING,
    interactive: false,
    forceFlat: lightweight,
    enabled: near,
  });

  return (
    <div ref={frameRef} className={`story-stage is-${mode}`}>
      <p className="sr-only">{description}</p>
      {mode === 'flat' ? (
        <FlatGelato scene={scene} />
      ) : (
        <div ref={hostRef} className="story-stage-host">
          <canvas ref={canvasRef} className="story-stage-canvas" aria-hidden="true" />
          {mode === 'loading' ? <FlatGelato scene={scene} /> : null}
        </div>
      )}
    </div>
  );
}
