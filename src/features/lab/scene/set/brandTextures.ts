import * as THREE from 'three';
import { PALETTE } from './palette';

/**
 * Draws the authentic Crema Lab interlocked `CL` monogram onto a 2D canvas context.
 */
export function drawMonogram(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  color: string,
): void {
  ctx.save();
  ctx.translate(cx, cy);
  const strokeW = Math.max(2, radius * 0.19);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = strokeW;
  ctx.lineCap = 'butt';

  // Open C ring (open to the right)
  ctx.beginPath();
  ctx.arc(radius * 0.06, 0, radius, 0.62, Math.PI * 2 - 0.62);
  ctx.stroke();

  // Signature inner left crescent swell inside the C
  ctx.beginPath();
  const lx = -radius * 0.86;
  ctx.moveTo(lx, -radius * 0.36);
  ctx.bezierCurveTo(lx + radius * 0.24, -radius * 0.18, lx + radius * 0.24, -radius * 0.04, lx + radius * 0.11, 0);
  ctx.bezierCurveTo(lx + radius * 0.24, radius * 0.04, lx + radius * 0.24, radius * 0.18, lx, radius * 0.36);
  ctx.bezierCurveTo(lx - radius * 0.12, radius * 0.16, lx - radius * 0.12, -radius * 0.16, lx, -radius * 0.36);
  ctx.closePath();
  ctx.fill();

  // Stencil-broken tall L stem piercing vertically through C
  const stemX = -radius * 0.12;
  ctx.lineWidth = strokeW * 0.88;
  // Upper segment above C
  ctx.beginPath();
  ctx.moveTo(stemX, -radius * 1.48);
  ctx.lineTo(stemX, -radius * 1.12);
  ctx.stroke();
  // Middle segment inside C
  ctx.beginPath();
  ctx.moveTo(stemX, -radius * 0.66);
  ctx.lineTo(stemX, radius * 0.64);
  ctx.stroke();
  // Lower curved tail below C
  ctx.beginPath();
  ctx.moveTo(stemX, radius * 1.1);
  ctx.quadraticCurveTo(stemX + radius * 0.04, radius * 1.46, stemX + radius * 0.56, radius * 1.54);
  ctx.stroke();

  ctx.restore();
}

/**
 * Circular brass-and-cream Crema Lab `CL` medallion for the front of the vitrine counter
 * and the wall of the Lab.
 */
export function createMonogramSealTexture(): THREE.CanvasTexture {
  const S = 256;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, S, S);
  // Warm porcelain disc
  ctx.fillStyle = PALETTE.cream;
  ctx.beginPath();
  ctx.arc(S / 2, S / 2, S * 0.47, 0, Math.PI * 2);
  ctx.fill();

  // Brushed brass outer & inner rings
  ctx.strokeStyle = '#c89742';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(S / 2, S / 2, S * 0.46, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(176, 85, 63, 0.42)';
  ctx.lineWidth = 2;
  ctx.setLineDash([4, 6]);
  ctx.beginPath();
  ctx.arc(S / 2, S / 2, S * 0.4, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  // Authentic CL monogram
  drawMonogram(ctx, S / 2, S / 2 - 2, 42, '#2d1c16');

  // Subtle brand mark text without temperature clutter
  ctx.fillStyle = '#8b4634';
  ctx.font = '600 13px "Plus Jakarta Sans Variable", "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('CREMA LAB', S / 2, 44);
  ctx.fillText('GELATO', S / 2, S - 42);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Clean circular brass-rimmed plaque for the central arch: only `lab`, no clutter.
 */
export function createLabPlaqueTexture(): THREE.CanvasTexture {
  const S = 384;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, S, S);
  const g = ctx.createRadialGradient(S * 0.42, S * 0.34, 24, S / 2, S / 2, S * 0.49);
  g.addColorStop(0, '#f2cf7e');
  g.addColorStop(1, '#d59a3a');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(S / 2, S / 2, S * 0.48, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = PALETTE.cream;
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.arc(S / 2, S / 2, S * 0.42, 0, Math.PI * 2);
  ctx.stroke();

  // Clean italic "lab" centerpiece only
  ctx.fillStyle = PALETTE.ink;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'italic 600 148px "Cormorant Garamond Variable", "Cormorant Garamond", Georgia, serif';
  ctx.fillText('lab', S / 2, S / 2 - 4);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Wall mural texture inspired directly by the real Batel salon (`salao-juan.webp`):
 * vertical slatted lines, line-art arch with steaming cup & botanical sprig, wordmark, and CL monogram.
 */
export function createSalonMuralTexture(): THREE.CanvasTexture {
  const W = 1024;
  const H = 512;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  // Warm plaster wall base
  ctx.fillStyle = PALETTE.cream;
  ctx.fillRect(0, 0, W, H);

  const ink = '#2d1e18';
  ctx.strokeStyle = ink;
  ctx.fillStyle = ink;

  // Top & bottom vertical tick/slat bands like the real Batel wall
  ctx.lineWidth = 2.2;
  for (let x = 24; x < W - 24; x += 18) {
    ctx.beginPath();
    ctx.moveTo(x, 18);
    ctx.lineTo(x, 82);
    ctx.stroke();
  }
  for (let x = 24; x < W - 24; x += 18) {
    ctx.beginPath();
    ctx.moveTo(x, H - 56);
    ctx.lineTo(x, H - 22);
    ctx.stroke();
  }

  // Dotted horizontal rules framing the composition
  const drawBeadRule = (y: number) => {
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(32, y);
    ctx.lineTo(W - 32, y);
    ctx.stroke();
    for (let x = 76; x < W - 60; x += 88) {
      ctx.beginPath();
      ctx.arc(x, y, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }
  };
  drawBeadRule(104);
  drawBeadRule(H - 76);

  // Left architectural arch illustration with steaming coffee cup & sun rays
  ctx.save();
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(118, 412);
  ctx.lineTo(118, 224);
  ctx.arc(178, 224, 60, Math.PI, 0);
  ctx.lineTo(238, 412);
  ctx.stroke();

  // Rising sun & rays above arch left
  ctx.beginPath();
  ctx.arc(136, 152, 18, Math.PI, 0);
  ctx.stroke();
  for (let a = -Math.PI * 0.92; a <= -0.08; a += 0.36) {
    ctx.beginPath();
    ctx.moveTo(136 + Math.cos(a) * 24, 152 + Math.sin(a) * 24);
    ctx.lineTo(136 + Math.cos(a) * 36, 152 + Math.sin(a) * 36);
    ctx.stroke();
  }

  // Minimalist espresso cup + wavy steam inside the arch
  ctx.strokeRect(160, 314, 36, 26);
  ctx.beginPath();
  ctx.arc(198, 326, 7, -Math.PI / 2, Math.PI / 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(178, 304);
  ctx.bezierCurveTo(168, 276, 188, 254, 178, 222);
  ctx.bezierCurveTo(170, 202, 184, 190, 178, 174);
  ctx.stroke();
  ctx.restore();

  // Right typography lockup matching the real Batel wall
  const cx = 640;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  ctx.font = '600 17px "Plus Jakarta Sans Variable", "Plus Jakarta Sans", sans-serif';
  ctx.fillStyle = '#5a3a2d';
  ctx.fillText('G E L A T O  +  C A F É  +  E X P E R I Ê N C I A S', cx, 168);

  ctx.fillStyle = ink;
  ctx.font = '500 84px "Plus Jakarta Sans Variable", "Plus Jakarta Sans", sans-serif';
  ctx.fillText('crema lab', cx, 248);

  ctx.font = '600 16px "Plus Jakarta Sans Variable", "Plus Jakarta Sans", sans-serif';
  ctx.fillStyle = '#5a3a2d';
  ctx.fillText('F E L I C I D A D E   A T E M P O R A L', cx, 314);

  // Bottom signature row: CHEF GELATIERE [CL] HARLEN BRANDÃO
  ctx.font = '600 14px "Plus Jakarta Sans Variable", "Plus Jakarta Sans", sans-serif';
  ctx.fillText('CHEF GELATIERE', cx - 130, 376);
  drawMonogram(ctx, cx, 374, 18, ink);
  ctx.fillText('HARLEN BRANDÃO', cx + 134, 376);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/**
 * Warm Italian limewash / travertine plaster texture for the Batel salon walls.
 */
export function createPlasterWallTexture(): THREE.CanvasTexture {
  const W = 512;
  const H = 512;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  // Warm sand-plaster gradient (slightly deeper near floor and ceiling for architectural depth)
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#e3d3bc');
  bg.addColorStop(0.45, '#efe2cf');
  bg.addColorStop(1, '#dfd0b8');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Subtle limewash trowel clouds
  for (let i = 0; i < 140; i += 1) {
    const x = ((i * 73) % W);
    const y = ((i * 137) % H);
    const rx = 28 + ((i * 29) % 70);
    const ry = 18 + ((i * 41) % 45);
    const warm = i % 2 === 0;
    const g = ctx.createRadialGradient(x, y, 2, x, y, rx);
    g.addColorStop(0, warm ? 'rgba(190, 152, 112, 0.08)' : 'rgba(255, 249, 238, 0.1)');
    g.addColorStop(1, 'rgba(239, 226, 207, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, (i % 7) * 0.4, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 1);
  tex.anisotropy = 4;
  return tex;
}

/**
 * Recessed arched alcove backdrop with warm overhead cove-light glow and soft depth vignette.
 */
export function createNicheBackdropTexture(isCenter: boolean): THREE.CanvasTexture {
  const W = 256;
  const H = 384;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  // Deep warm architectural backdrop (richer amber-terracotta glow in center, warm travertine in side niches)
  const baseGrad = ctx.createLinearGradient(0, 0, 0, H);
  if (isCenter) {
    baseGrad.addColorStop(0, '#c88c4b');
    baseGrad.addColorStop(0.32, '#e2b574');
    baseGrad.addColorStop(0.75, '#cfa064');
    baseGrad.addColorStop(1, '#9c683d');
  } else {
    baseGrad.addColorStop(0, '#bfa484');
    baseGrad.addColorStop(0.35, '#e2d0b6');
    baseGrad.addColorStop(0.8, '#d2bca0');
    baseGrad.addColorStop(1, '#a88c6c');
  }
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, W, H);

  // Subtle vertical fluted plaster ribs for artisanal depth
  ctx.fillStyle = 'rgba(72, 38, 18, 0.05)';
  for (let x = 0; x < W; x += 12) {
    ctx.fillRect(x, 0, 3, H);
  }

  // Warm cove spotlight pool at upper center of the arch
  const glow = ctx.createRadialGradient(W * 0.5, H * 0.24, 10, W * 0.5, H * 0.28, W * 0.72);
  glow.addColorStop(0, isCenter ? 'rgba(255, 240, 200, 0.55)' : 'rgba(255, 246, 224, 0.35)');
  glow.addColorStop(1, 'rgba(255, 240, 200, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  // Soft recessed cavity shadow along the left & right inner edges of the arch
  const sideAO = ctx.createLinearGradient(0, 0, W, 0);
  sideAO.addColorStop(0, 'rgba(42, 18, 10, 0.34)');
  sideAO.addColorStop(0.14, 'rgba(42, 18, 10, 0.06)');
  sideAO.addColorStop(0.5, 'rgba(42, 18, 10, 0)');
  sideAO.addColorStop(0.86, 'rgba(42, 18, 10, 0.06)');
  sideAO.addColorStop(1, 'rgba(42, 18, 10, 0.34)');
  ctx.fillStyle = sideAO;
  ctx.fillRect(0, 0, W, H);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Horizontal brushed-brass & burgundy `crema lab` nameplate for the front of the vitrine cabinet.
 */
export function createCounterWordmarkPlaqueTexture(): THREE.CanvasTexture {
  const W = 512;
  const H = 128;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#47151b';
  ctx.fillRect(0, 0, W, H);

  ctx.strokeStyle = '#d8a64e';
  ctx.lineWidth = 6;
  ctx.strokeRect(5, 5, W - 10, H - 10);

  ctx.strokeStyle = 'rgba(246, 232, 206, 0.35)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(14, 14, W - 28, H - 28);

  ctx.fillStyle = '#f8ecd8';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '500 58px "Plus Jakarta Sans Variable", "Plus Jakarta Sans", sans-serif';
  ctx.fillText('crema lab', W / 2, H / 2 - 4);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/**
 * Artisanal Italian glazed Zellige ceramic tile texture for the central vaulted alcove.
 * Warm ivory, sand, and soft honey tiles with subtle hand-thrown glaze variation,
 * top cove-light pool, and architectural side cavity AO.
 */
export function createZelligeTileTexture(): THREE.CanvasTexture {
  const W = 512;
  const H = 640;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  // Warm sand grout base
  ctx.fillStyle = '#c9b498';
  ctx.fillRect(0, 0, W, H);

  const cols = 12;
  const rows = 26;
  const tileW = W / cols;
  const tileH = H / rows;
  const tones = [
    '#f6ece0',
    '#f0e2cf',
    '#ead8be',
    '#f3e7d5',
    '#e4cfa9',
    '#f7efe3',
    '#e7d4b8',
  ];

  // Deterministic pseudo-random glaze variation per ceramic tile
  let seed = 73;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  for (let r = 0; r < rows; r += 1) {
    const offset = r % 2 === 0 ? 0 : tileW * 0.5;
    for (let c = -1; c <= cols; c += 1) {
      const x = c * tileW + offset;
      const y = r * tileH;
      const tone = tones[Math.floor(rand() * tones.length)]!;
      ctx.fillStyle = tone;
      ctx.fillRect(x + 1.4, y + 1.4, tileW - 2.8, tileH - 2.8);

      // Subtle hand-glazed top specular sheen per tile
      const sheen = ctx.createLinearGradient(x, y, x + tileW, y + tileH);
      sheen.addColorStop(0, `rgba(255, 250, 240, ${0.14 + rand() * 0.16})`);
      sheen.addColorStop(0.5, 'rgba(255, 250, 240, 0)');
      sheen.addColorStop(1, `rgba(110, 72, 38, ${0.06 + rand() * 0.08})`);
      ctx.fillStyle = sheen;
      ctx.fillRect(x + 1.4, y + 1.4, tileW - 2.8, tileH - 2.8);
    }
  }

  // Warm golden cove light pooling down from the crown of the arch
  const glow = ctx.createRadialGradient(W * 0.5, H * 0.18, 18, W * 0.5, H * 0.34, W * 0.85);
  glow.addColorStop(0, 'rgba(255, 232, 182, 0.52)');
  glow.addColorStop(0.55, 'rgba(245, 206, 142, 0.18)');
  glow.addColorStop(1, 'rgba(130, 82, 42, 0.16)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  // Architectural cavity ambient occlusion along the left, right, and bottom edges
  const sideAO = ctx.createLinearGradient(0, 0, W, 0);
  sideAO.addColorStop(0, 'rgba(46, 22, 10, 0.42)');
  sideAO.addColorStop(0.14, 'rgba(46, 22, 10, 0.08)');
  sideAO.addColorStop(0.5, 'rgba(46, 22, 10, 0)');
  sideAO.addColorStop(0.86, 'rgba(46, 22, 10, 0.08)');
  sideAO.addColorStop(1, 'rgba(46, 22, 10, 0.42)');
  ctx.fillStyle = sideAO;
  ctx.fillRect(0, 0, W, H);

  const botAO = ctx.createLinearGradient(0, H * 0.72, 0, H);
  botAO.addColorStop(0, 'rgba(46, 22, 10, 0)');
  botAO.addColorStop(1, 'rgba(46, 22, 10, 0.32)');
  ctx.fillStyle = botAO;
  ctx.fillRect(0, H * 0.72, W, H * 0.28);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}
