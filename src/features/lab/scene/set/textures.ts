import * as THREE from 'three';
import { PALETTE } from './palette';

/** Textures of the house. Callers own them: register them for disposal. */

/** Long soft reflections running along the curved glass. */
export function createGlassGlintTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 8;
  const ctx = canvas.getContext('2d')!;
  const band = (at: number, width: number, alpha: number) => {
    const g = ctx.createLinearGradient((at - width) * 256, 0, (at + width) * 256, 0);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(0.5, `rgba(255,250,240,${alpha})`);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 8);
  };
  band(0.18, 0.025, 0.9);
  band(0.27, 0.07, 0.35);
  band(0.62, 0.04, 0.25);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}


/** One soft band across the curved glass, moved along the counter by the texture's offset. */
export function createSweepTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 8;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const band = ctx.createLinearGradient(0, 96, 0, 160);
  band.addColorStop(0, 'rgba(255,250,240,0)');
  band.addColorStop(0.5, 'rgba(255,250,240,0.9)');
  band.addColorStop(1, 'rgba(255,250,240,0)');
  ctx.fillStyle = band;
  ctx.fillRect(0, 96, 8, 64);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Terracotta with the pressed diamond relief of the Batel facade. */
export function createFacadeTexture(repeatX: number, repeatY: number): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = PALETTE.terracotta;
  ctx.fillRect(0, 0, size, size);
  const line = (x0: number, y0: number, x1: number, y1: number, color: string, width: number) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();
  };
  for (const o of [-size, 0, size]) {
    line(o, 0, o + size, size, 'rgba(255,235,215,0.22)', 3);
    line(o + 3, 0, o + size + 3, size, 'rgba(60,20,10,0.25)', 2);
    line(o + size, 0, o, size, 'rgba(255,235,215,0.22)', 3);
    line(o + size + 3, 0, o + 3, size, 'rgba(60,20,10,0.25)', 2);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 8;
  return tex;
}
