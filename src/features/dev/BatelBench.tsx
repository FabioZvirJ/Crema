import { useEffect, useRef } from 'react';
import { BatelScene } from '@/features/home3d/BatelScene';
import { FLAVORS_CATALOG } from '@/domain/flavors';

/**
 * Dev-only bench of the miniature house (`/?bench=batel`): the full-screen scene without the
 * page around it. `window.__batel` lets screenshot tooling jump to any moment of the walk.
 */

declare global {
  interface Window {
    __batel?: {
      setProgress: (p: number) => void;
      setServe: (q: number) => void;
      setOpen: (open: boolean) => void;
      advance: (seconds: number) => void;
      stop: () => void;
      shot: (s: { position: [number, number, number]; target: [number, number, number]; fov: number } | null) => void;
      census: () => Array<{ material: string; meshes: number; instanced: number; tris: number }>;
      stats: () => { calls: number; triangles: number; geometries: number; textures: number };
    };
  }
}

export function BatelBench() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    document.body.style.margin = '0';
    const ids = FLAVORS_CATALOG.map((f) => f.id);
    const scene = new BatelScene(canvas, {
      flavorIds: ids,
      serveIds: ['frutas-vermelhas', 'cuca-doce-de-leite'],
      reducedMotion: false,
      lowPower: false,
    });
    const fit = () => scene.resize(window.innerWidth, window.innerHeight);
    fit();
    window.addEventListener('resize', fit);
    window.__batel = {
      setProgress: (p) => scene.setProgress(p, true),
      setServe: (q) => scene.setServe(q),
      setOpen: (open) => scene.setOpen(open),
      advance: (seconds) => scene.advance(seconds),
      stop: () => scene.stop(),
      shot: (s) => scene.setDebugShot(s),
      stats: () => scene.stats(),
      census: () => scene.census(),
    };
    scene.start();
    return () => {
      window.removeEventListener('resize', fit);
      delete window.__batel;
      scene.dispose();
    };
  }, []);

  return <canvas ref={canvasRef} style={{ display: 'block', width: '100vw', height: '100vh' }} />;
}
