import { useEffect, useMemo, useState } from 'react';
import type { SceneState } from '@/features/lab/scene/GelatoScene';
import { useGelatoScene } from '@/features/lab/scene/useGelatoScene';

/**
 * Dev-only bench for the 3D gelato (`/?bench=gelato`). The page is a solid colour so the
 * scene can be judged the way it will be seen. `window.__gelato` lets screenshot tooling step
 * the simulation deterministically.
 */

declare global {
  interface Window {
    __gelato?: {
      setState: (state: SceneState) => void;
      advance: (seconds: number) => void;
      setFocus: (value: number) => void;
      stop: () => void;
      ready: () => boolean;
    };
  }
}

const BG: Record<string, string> = {
  pistachio: '#c9d3a6',
  cream: '#f3ece0',
  burgundy: '#5a1a28',
  terracotta: '#b5604a',
};

export function GelatoBench() {
  const params = new URLSearchParams(window.location.search);
  const bg = BG[params.get('bg') ?? 'cream'] ?? BG.cream!;
  const [state, setState] = useState<SceneState>({
    vesselId: 'casquinha-artesanal',
    catalystId: 'puro',
    scoops: [],
  });
  const framing = useMemo(
    () => ({
      viewShift: 0,
      cameraDistance: Number(params.get('d') ?? 20.5),
      targetY: Number(params.get('y') ?? 3.3),
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );
  const { mode, hostRef, canvasRef, sceneRef } = useGelatoScene(state, {
    framing,
    interactive: true,
    showTurntable: params.get('ring') === '1',
  });

  useEffect(() => {
    if (mode !== 'ready') return;
    window.__gelato = {
      setState,
      advance: (seconds) => sceneRef.current?.advance(seconds),
      setFocus: (value) => sceneRef.current?.setFocus(value),
      stop: () => sceneRef.current?.stop(),
      ready: () => sceneRef.current !== null,
    };
    return () => {
      delete window.__gelato;
    };
  }, [mode, sceneRef]);

  return (
    <div style={{ position: 'fixed', inset: 0, background: bg }}>
      <div ref={hostRef} style={{ position: 'absolute', inset: 0 }}>
        <canvas ref={canvasRef} style={{ width: '100%', height: '100%', display: 'block' }} />
      </div>
    </div>
  );
}
