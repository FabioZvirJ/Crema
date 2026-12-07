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

  // Subtle top & bottom micro-labels
  ctx.fillStyle = '#8b4634';
  ctx.font = '600 13px "Plus Jakarta Sans Variable", "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('CREMA LAB', S / 2, 44);
  ctx.fillText('−12 °C', S / 2, S - 42);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Upgraded hanging arch plaque inside the Batel house: `CL` monogram + italic `lab` + `−12 °C`.
 */
export function createLabPlaqueTexture(): THREE.CanvasTexture {
  const S = 384;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, S, S);
  // Warm ochre medallion with subtle radial depth
  const g = ctx.createRadialGradient(S * 0.42, S * 0.34, 18, S / 2, S / 2, S * 0.49);
  g.addColorStop(0, '#f4d282');
  g.addColorStop(1, '#d89d3c');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(S / 2, S / 2, S * 0.48, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = PALETTE.cream;
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.arc(S / 2, S / 2, S * 0.42, 0, Math.PI * 2);
  ctx.stroke();

  // Small CL monogram at top of plaque
  drawMonogram(ctx, S / 2, 92, 22, PALETTE.ink);

  // Italic "lab" centerpiece
  ctx.fillStyle = PALETTE.ink;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'italic 600 124px "Cormorant Garamond Variable", "Cormorant Garamond", Georgia, serif';
  ctx.fillText('lab', S / 2, S / 2 + 16);

  // Temperature readout below
  ctx.fillStyle = '#4e2718';
  ctx.font = '700 22px "Plus Jakarta Sans Variable", "Plus Jakarta Sans", sans-serif';
  ctx.fillText('−12 °C · BATEL', S / 2, S - 76);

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
 * Compact vitrine thermometer display (`−12.0 °C`) mounted on the counter front rim.
 */
export function createTempBadgeTexture(): THREE.CanvasTexture {
  const W = 256;
  const H = 96;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  // Dark bronze bezel
  ctx.fillStyle = '#241813';
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = '#d4a24c';
  ctx.lineWidth = 6;
  ctx.strokeRect(4, 4, W - 8, H - 8);

  // Subtle glowing amber temperature digits
  ctx.fillStyle = '#f8ca74';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '700 42px "Plus Jakarta Sans Variable", "Plus Jakarta Sans", sans-serif';
  ctx.fillText('−12.0 °C', W / 2, H / 2 + 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}
