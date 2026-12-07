import { useEffect, useRef, useState } from 'react';
import type { GelatoScene, LayoutPoint, SceneFraming, SceneState } from './GelatoScene';

export type GelatoSceneMode = 'loading' | 'ready' | 'flat';

export function supportsWebGL(): boolean {
  if (typeof window === 'undefined' || typeof window.WebGLRenderingContext === 'undefined') {
    return false;
  }
  try {
    const probe = document.createElement('canvas');
    return Boolean(probe.getContext('webgl2') || probe.getContext('webgl'));
  } catch {
    return false;
  }
}

interface UseGelatoSceneOptions {
  readonly framing?: SceneFraming;
  readonly interactive?: boolean;
  readonly showTurntable?: boolean;
  /** Called when the projected scoop positions change (for HTML callouts). */
  readonly onLayout?: (points: ReadonlyArray<LayoutPoint>) => void;
  /** Boot is deferred until this is true (e.g. until the stage is near the viewport). */
  readonly enabled?: boolean;
  /** Skip WebGL entirely (low-end device, data saver): the caller renders its flat fallback. */
  readonly forceFlat?: boolean;
}

/**
 * Boots the three.js gelato scene (lazy chunk) on a canvas inside a host element, keeps it sized
 * to the host, pauses it while off-screen, and pushes every state change to it. Falls back to
 * `flat` when WebGL is unavailable, fails to start, or the context is lost.
 */
export function useGelatoScene(state: SceneState, options: UseGelatoSceneOptions = {}) {
  const { framing, interactive = true, showTurntable = true, enabled = true, forceFlat = false } = options;
  const [webglAvailable] = useState(() => !forceFlat && supportsWebGL());
  const [mode, setMode] = useState<GelatoSceneMode>(webglAvailable ? 'loading' : 'flat');

  const hostRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sceneRef = useRef<GelatoScene | null>(null);

  const latestState = useRef(state);
  latestState.current = state;
  const onLayoutRef = useRef(options.onLayout);
  onLayoutRef.current = options.onLayout;
  // Framing and interactivity are read once, at boot.
  const bootOptions = useRef({ framing, interactive, showTurntable });

  useEffect(() => {
    if (!webglAvailable || !enabled) return;
    const canvas = canvasRef.current;
    const host = hostRef.current;
    if (!canvas || !host) return;

    let cancelled = false;
    let scene: GelatoScene | null = null;
    let resizeObserver: ResizeObserver | null = null;
    let visibilityObserver: IntersectionObserver | null = null;

    import('./GelatoScene')
      .then(({ GelatoScene: Scene }) => {
        if (cancelled) return;
        try {
          scene = new Scene(canvas, {
            reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
            framing: bootOptions.current.framing,
            interactive: bootOptions.current.interactive,
            showTurntable: bootOptions.current.showTurntable,
            onLayout: (points) => onLayoutRef.current?.(points),
            onContextLost: () => setMode('flat'),
          });
        } catch {
          setMode('flat');
          return;
        }
        sceneRef.current = scene;

        resizeObserver = new ResizeObserver((entries) => {
          const rect = entries[0]?.contentRect;
          if (rect) scene?.resize(rect.width, rect.height);
        });
        resizeObserver.observe(host);
        const rect = host.getBoundingClientRect();
        scene.resize(rect.width, rect.height);

        scene.setState(latestState.current);
        scene.start();
        setMode('ready');
        if (import.meta.env.DEV) {
          // dev only: lets screenshot scripts step every scene of the page deterministically
          const registry = window as unknown as { __scenes?: Map<HTMLCanvasElement, GelatoScene> };
          (registry.__scenes ??= new Map()).set(canvas, scene);
        }

        if (typeof IntersectionObserver !== 'undefined') {
          visibilityObserver = new IntersectionObserver(
            (entries) => scene?.setVisible(entries.some((e) => e.isIntersecting)),
            { threshold: 0 }
          );
          visibilityObserver.observe(host);
        }
      })
      .catch(() => {
        if (!cancelled) setMode('flat');
      });

    return () => {
      cancelled = true;
      resizeObserver?.disconnect();
      visibilityObserver?.disconnect();
      scene?.dispose();
      sceneRef.current = null;
    };
  }, [webglAvailable, enabled]);

  // Push every state change to the scene (it diffs and animates the assembly).
  useEffect(() => {
    sceneRef.current?.setState(state);
  }, [state]);

  return { mode, hostRef, canvasRef, sceneRef };
}
