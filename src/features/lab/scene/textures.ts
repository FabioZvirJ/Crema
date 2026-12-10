import * as THREE from 'three';
import type { FlavorLook } from './flavorLook';
import { photoFinish } from './gelatoPhoto';

/** Small deterministic PRNG so every scoop/waffle looks the same on each visit. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashString(value: string): number {
  let h = 2166136261;
  for (let i = 0; i < value.length; i += 1) {
    h ^= value.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function createCanvas(width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  // painted once, read back for the grain, then handed to WebGL: a CPU-side canvas, so reading
  // its pixels does not stall on the GPU
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('2D canvas context unavailable');
  return { canvas, ctx };
}

function toColorTexture(canvas: HTMLCanvasElement, repeatU = false): THREE.CanvasTexture {
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  if (repeatU) texture.wrapS = THREE.RepeatWrapping;
  texture.needsUpdate = true;
  return texture;
}

function toDataTexture(canvas: HTMLCanvasElement, repeatU = false): THREE.CanvasTexture {
  const texture = new THREE.CanvasTexture(canvas);
  texture.anisotropy = 4;
  if (repeatU) texture.wrapS = THREE.RepeatWrapping;
  texture.needsUpdate = true;
  return texture;
}

/* ------------------------------------------------------------------ */
/* Waffle (casquinha + biscoito)                                       */
/* ------------------------------------------------------------------ */

interface WaffleTextures {
  readonly map: THREE.CanvasTexture;
  readonly bump: THREE.CanvasTexture;
}

/**
 * Diamond waffle lattice. Horizontal period is exactly one diamond so the texture tiles
 * seamlessly around the cone; rows converge naturally toward the tip.
 */
export function createWaffleTextures(cols = 12, rows = 7): WaffleTextures {
  const W = 512;
  const H = 512;
  const dx = W / cols;
  const dy = H / rows;
  /** Groove widths were drawn for 12 columns: finer cells get finer grooves. */
  const g = dx / (512 / 12);
  const rand = mulberry32(7421);

  const color = createCanvas(W, H);
  const bump = createCanvas(W, H);

  // --- colour map: the toasted tan of the real cones on the salon's shelf (salon_backdrop.jpg)
  color.ctx.fillStyle = '#c38d4f';
  color.ctx.fillRect(0, 0, W, H);
  for (let i = 0; i < 360; i += 1) {
    const x = rand() * W;
    const y = rand() * H;
    const r = 4 + rand() * 23;
    color.ctx.fillStyle = rand() > 0.5 ? 'rgba(150,92,36,0.06)' : 'rgba(246,208,140,0.07)';
    color.ctx.beginPath();
    color.ctx.arc(x, y, r, 0, Math.PI * 2);
    color.ctx.fill();
  }

  // --- bump map: plateau grey, grooves dark
  bump.ctx.fillStyle = '#b4b4b4';
  bump.ctx.fillRect(0, 0, W, H);

  const drawLattice = (ctx: CanvasRenderingContext2D, width: number, style: string) => {
    ctx.strokeStyle = style;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let m = -rows - 1; m <= cols + 1; m += 1) {
      ctx.moveTo(m * dx, 0);
      ctx.lineTo(m * dx + rows * dx, H);
      ctx.moveTo(m * dx, 0);
      ctx.lineTo(m * dx - rows * dx, H);
    }
    ctx.stroke();
  };

  // puffy cell centres (lighter), found at lattice crossings midpoints
  for (let j = -1; j <= rows; j += 1) {
    for (let i = -1; i <= cols; i += 1) {
      const cx = i * dx + (j % 2 === 0 ? dx / 2 : dx);
      const cy = j * dy + dy / 2;
      const g = color.ctx.createRadialGradient(cx, cy, 1, cx, cy, dx * 0.5);
      g.addColorStop(0, 'rgba(236,190,120,0.3)');
      g.addColorStop(1, 'rgba(236,190,120,0)');
      color.ctx.fillStyle = g;
      color.ctx.fillRect(cx - dx, cy - dx, dx * 2, dx * 2);

      const gb = bump.ctx.createRadialGradient(cx, cy, 1, cx, cy, dx * 0.5);
      gb.addColorStop(0, 'rgba(255,255,255,0.45)');
      gb.addColorStop(1, 'rgba(255,255,255,0)');
      bump.ctx.fillStyle = gb;
      bump.ctx.fillRect(cx - dx, cy - dx, dx * 2, dx * 2);
    }
  }

  drawLattice(color.ctx, 6 * g, 'rgba(100,58,20,0.4)');
  drawLattice(color.ctx, 2.5 * g, '#74471f');
  drawLattice(bump.ctx, 8 * g, 'rgba(0,0,0,0.28)');
  drawLattice(bump.ctx, 3.5 * g, '#262626');

  // toasted specks
  for (let i = 0; i < 420; i += 1) {
    color.ctx.fillStyle = rand() > 0.6 ? 'rgba(110,64,22,0.22)' : 'rgba(255,230,170,0.2)';
    color.ctx.fillRect(rand() * W, rand() * H, 1 + rand() * 1.4, 1 + rand() * 1.4);
  }

  return {
    map: toColorTexture(color.canvas, true),
    bump: toDataTexture(bump.canvas, true),
  };
}

/* ------------------------------------------------------------------ */
/* Gelato                                                              */
/* ------------------------------------------------------------------ */

/** Integer hash → [0,1). */
function hash2(x: number, y: number, seed: number): number {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ seed;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Value noise that wraps horizontally every `periodX` cells, so it tiles around a scoop. */
function tileNoise(x: number, y: number, periodX: number, seed: number): number {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const ix0 = ((x0 % periodX) + periodX) % periodX;
  const ix1 = (ix0 + 1) % periodX;
  const a = hash2(ix0, y0, seed);
  const b = hash2(ix1, y0, seed);
  const c = hash2(ix0, y0 + 1, seed);
  const d = hash2(ix1, y0 + 1, seed);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

export interface GelatoSurface {
  readonly normal: THREE.CanvasTexture;
  readonly roughness: THREE.CanvasTexture;
}

/**
 * Micro-surface shared by every scoop: long spade streaks, soft grain, tiny ice crystals and
 * the occasional air pit. Baked into a normal map plus a roughness map so the highlight breaks
 * up the way a real, slightly moist gelato surface does (instead of a smooth plastic sheen).
 */
export function createGelatoSurface(): GelatoSurface {
  const W = 512;
  const H = 256;
  const heights = new Float32Array(W * H);

  for (let j = 0; j < H; j += 1) {
    for (let i = 0; i < W; i += 1) {
      const u = i / W;
      const v = j / H;
      // Domain-warped FBM folds (periodic in u so there is zero seam around the ball)
      // replace horizontal lathe bands with soft diagonal spatula ribbons.
      const wx = tileNoise(u * 4, v * 4, 4, 17) - 0.5;
      const wy = tileNoise(u * 4, v * 4, 4, 29) - 0.5;
      const foldPrimary = tileNoise(u * 5 + wy * 1.15, v * 5 + wx * 1.15, 5, 11);
      const foldSecondary = tileNoise(u * 11 - wx * 0.9, v * 9 + wy * 0.9, 11, 23);
      const velvet = tileNoise(u * 42, v * 42, 42, 37);
      const micro = tileNoise(u * 140, v * 140, 140, 71);
      const pits = Math.max(0, tileNoise(u * 56, v * 56, 56, 53) - 0.84) * 2.4;
      heights[j * W + i] =
        foldPrimary * 0.52 +
        foldSecondary * 0.28 +
        velvet * 0.14 +
        micro * 0.06 -
        pits * 0.18;
    }
  }

  const normal = createCanvas(W, H);
  const rough = createCanvas(W, H);
  const normalData = normal.ctx.createImageData(W, H);
  const roughData = rough.ctx.createImageData(W, H);
  // Gentle slope strength so the scoop reads as churned velvet cream rather than pitted stone
  const strength = 2.85;

  for (let j = 0; j < H; j += 1) {
    for (let i = 0; i < W; i += 1) {
      const left = heights[j * W + ((i - 1 + W) % W)]!;
      const right = heights[j * W + ((i + 1) % W)]!;
      const up = heights[Math.max(0, j - 1) * W + i]!;
      const down = heights[Math.min(H - 1, j + 1) * W + i]!;
      // canvas y grows downward, texture v grows upward → flip the green channel.
      let nx = -(right - left) * strength;
      let ny = (down - up) * strength;
      const nz = 1;
      const len = Math.hypot(nx, ny, nz);
      nx /= len;
      ny /= len;
      const o = (j * W + i) * 4;
      normalData.data[o] = (nx * 0.5 + 0.5) * 255;
      normalData.data[o + 1] = (ny * 0.5 + 0.5) * 255;
      normalData.data[o + 2] = ((nz / len) * 0.5 + 0.5) * 255;
      normalData.data[o + 3] = 255;

      // Fresh -12 °C gelato is satin: the smoothed crests a little moister (0.4..0.72), never lacquer
      const h = heights[j * W + i]!;
      const r = Math.min(0.72, Math.max(0.4, 0.58 - (h - 0.46) * 0.42));
      const gray = r * 255;
      roughData.data[o] = gray;
      roughData.data[o + 1] = gray;
      roughData.data[o + 2] = gray;
      roughData.data[o + 3] = 255;
    }
  }
  normal.ctx.putImageData(normalData, 0, 0);
  rough.ctx.putImageData(roughData, 0, 0);

  return {
    normal: toDataTexture(normal.canvas, true),
    roughness: toDataTexture(rough.canvas, true),
  };
}

/**
 * Normal map for the thin wet film on top of the gelato: sharp, tiny facets, like ice crystals
 * catching the light. Only the clear coat uses it, so the body of the scoop stays soft and matte
 * while a few points glint as the camera or the light moves.
 */
export function createCrystalNormal(): THREE.CanvasTexture {
  const W = 512;
  const H = 256;
  const { canvas, ctx } = createCanvas(W, H);
  const data = ctx.createImageData(W, H);
  for (let j = 0; j < H; j += 1) {
    for (let i = 0; i < W; i += 1) {
      // each pixel is its own tiny facet, with most of them nearly flat and a few steeply tilted
      const a = hash2(i, j, 91);
      const b = hash2(i, j, 137);
      const tilt = Math.pow(hash2(i, j, 211), 4) * 0.55;
      let nx = (a - 0.5) * 2 * tilt;
      let ny = (b - 0.5) * 2 * tilt;
      const nz = Math.sqrt(Math.max(0.05, 1 - nx * nx - ny * ny));
      const len = Math.hypot(nx, ny, nz);
      nx /= len;
      ny /= len;
      const o = (j * W + i) * 4;
      data.data[o] = (nx * 0.5 + 0.5) * 255;
      data.data[o + 1] = (ny * 0.5 + 0.5) * 255;
      data.data[o + 2] = ((nz / len) * 0.5 + 0.5) * 255;
      data.data[o + 3] = 255;
    }
  }
  ctx.putImageData(data, 0, 0);
  const texture = toDataTexture(canvas, true);
  texture.wrapT = THREE.RepeatWrapping;
  texture.generateMipmaps = true;
  return texture;
}

/** A scoop's UVs go once around the ball and from its crown to its collar: the photo fits twice around. */
const SCOOP_PHOTO_REPEAT: readonly [number, number] = [2, 1];
/**
 * A tub's UVs span its width and depth (about 0.98 × 0.6 units): the photo keeps its proportions
 * and shows the same size of fold as on the served balls of the Lab.
 */
const MOUND_PHOTO_REPEAT: readonly [number, number] = [1.3, 0.8];

/**
 * The painted ball: the flavor's colour, the soft folds of the spatula, the variegato ribbons and
 * the inclusions. The light and shade of the gelato photo are multiplied in once it has loaded
 * (see photoFinish); `onReady` runs then.
 */
export function createScoopTexture(look: FlavorLook, seed: number, onReady?: () => void): THREE.CanvasTexture {
  const W = 512;
  const H = 256;
  const { canvas, ctx } = createCanvas(W, H);
  const rand = mulberry32(seed);

  // Subtle vertical cream gradient: slightly brighter crown, richer depth near the collar
  const baseGrad = ctx.createLinearGradient(0, 0, 0, H);
  baseGrad.addColorStop(0, look.light);
  baseGrad.addColorStop(0.38, look.base);
  baseGrad.addColorStop(1, look.base);
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, W, H);

  paintGelato(ctx, W, H, look, rand, seed, {
    // 1 px of this texture is about 1/326 of a world unit on the served ball
    pxScale: 2,
    ribbons: 5,
    ribbonWidth: [9, 15],
    bitCount: 1.5,
    tileU: true,
  });

  const texture = toColorTexture(canvas, true);
  photoFinish(texture, { repeat: SCOOP_PHOTO_REPEAT, offset: [rand(), rand()] }, onReady);
  return texture;
}

/**
 * The gelato heaped in a vitrine tub, on the tub's flat UVs: the same paint as the ball (so a flavor
 * looks the same in the tub and on the cone), drawn at the tub's own scale, with broad ribbons of
 * sauce that dive under the cream and come up again, and the photo's shading over all of it.
 */
export function createMoundTexture(look: FlavorLook, seed: number, onReady?: () => void): THREE.CanvasTexture {
  const W = 512;
  const H = 320;
  const { canvas, ctx } = createCanvas(W, H);
  const rand = mulberry32(seed + 5);
  ctx.fillStyle = look.base;
  ctx.fillRect(0, 0, W, H);

  paintGelato(ctx, W, H, look, rand, seed, {
    // the tub texture is denser (about 522 px a unit): the same pieces are 1.6 times as many px
    pxScale: 3.2,
    ribbons: 4,
    ribbonWidth: [14, 24],
    bitCount: 0.5,
    tileU: false,
  });

  const texture = toColorTexture(canvas);
  photoFinish(texture, { repeat: MOUND_PHOTO_REPEAT, offset: [rand(), rand()] }, onReady);
  return texture;
}

interface PaintOptions {
  /** Pixels of this texture for one pixel of the original 256-px design. */
  readonly pxScale: number;
  readonly ribbons: number;
  /** Min / max width of a variegato ribbon, in design pixels. */
  readonly ribbonWidth: readonly [number, number];
  /** Inclusions, relative to the counts of the flavor look. */
  readonly bitCount: number;
  /** Draw everything three times across so the texture wraps around a ball without a seam. */
  readonly tileU: boolean;
}

function paintGelato(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  look: FlavorLook,
  rand: () => number,
  seed: number,
  options: PaintOptions
): void {
  const k = options.pxScale;
  const copies = options.tileU ? [-W, 0, W] : [0];

  // big soft clouds of lighter and darker cream: real gelato is never one flat colour
  ctx.filter = `blur(${Math.round(9 * k)}px)`;
  for (let i = 0; i < 10; i += 1) {
    const x = rand() * W;
    const y = rand() * H;
    const r = (26 + rand() * 40) * k;
    ctx.fillStyle = rand() > 0.5 ? look.light : look.dark;
    ctx.globalAlpha = 0.1 + rand() * 0.12;
    for (const ox of copies) {
      ctx.beginPath();
      ctx.ellipse(x + ox, y, r * 1.5, r, rand() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // sweeping diagonal spatula folds
  ctx.filter = `blur(${Math.round(3.5 * k)}px)`;
  for (let i = 0; i < 14; i += 1) {
    const startX = rand() * W;
    const startY = H * (0.14 + rand() * 0.68);
    const spanX = (70 + rand() * 110) * k * (rand() > 0.5 ? 1 : -1);
    const liftY = -(22 + rand() * 48) * k;
    const bendX = spanX * (0.3 + rand() * 0.4);
    const bendY = liftY * (0.15 + rand() * 0.7);
    ctx.strokeStyle = rand() > 0.45 ? look.light : look.dark;
    ctx.globalAlpha = 0.08 + rand() * 0.1;
    ctx.lineWidth = (10 + rand() * 16) * k;
    ctx.lineCap = 'round';
    for (const ox of copies) {
      ctx.beginPath();
      ctx.moveTo(startX + ox, startY);
      ctx.quadraticCurveTo(startX + bendX + ox, startY + bendY, startX + spanX + ox, startY + liftY);
      ctx.stroke();
    }
  }
  ctx.filter = 'none';
  ctx.globalAlpha = 1;

  if (look.swirl) paintRibbons(ctx, W, H, look.swirl, rand, options, copies);

  // Inclusions, each with a soft shadow in the cream and a faint light edge, so they read as
  // pieces sitting in it instead of flat stickers.
  for (const bit of look.bits ?? []) {
    const count = Math.round(bit.count * options.bitCount);
    for (let i = 0; i < count; i += 1) {
      const x = rand() * W;
      const y = options.tileU ? H * (0.12 + Math.pow(rand(), 0.8) * 0.62) : H * (0.06 + rand() * 0.88);
      const size = (bit.size[0] + rand() * (bit.size[1] - bit.size[0])) * 0.4 * k;
      const rot = rand() * Math.PI;
      const points: Array<[number, number]> = [];
      if (bit.shape !== 'dot') {
        const n = 5 + Math.floor(rand() * 2);
        for (let p = 0; p < n; p += 1) {
          const a = (p / n) * Math.PI * 2;
          const rr = size * (0.7 + rand() * 0.55);
          points.push([Math.cos(a) * rr * 1.35, Math.sin(a) * rr]);
        }
      }
      for (const ox of copies) {
        ctx.save();
        ctx.translate(x + ox, y);
        ctx.rotate(rot);
        const trace = () => {
          ctx.beginPath();
          if (bit.shape === 'dot') {
            ctx.ellipse(0, 0, size * 1.25, size * 0.8, 0, 0, Math.PI * 2);
          } else {
            points.forEach(([px, py], p) => (p === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)));
            ctx.closePath();
          }
        };
        ctx.fillStyle = 'rgba(40,24,10,0.16)';
        ctx.save();
        ctx.translate(size * 0.18, size * 0.22);
        trace();
        ctx.fill();
        ctx.restore();
        ctx.fillStyle = bit.color;
        trace();
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,248,230,0.28)';
        ctx.lineWidth = Math.max(0.6, size * 0.12);
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  // fine grain (the photo brings the folds, the air cells and the shadows)
  const image = ctx.getImageData(0, 0, W, H);
  for (let j = 0; j < H; j += 1) {
    for (let i = 0; i < W; i += 1) {
      const u = i / W;
      const v = j / H;
      const blotch = (tileNoise(u * 9, v * 9, 9, seed & 255) - 0.5) * 0.05;
      const grain = (hash2(i, j, seed) - 0.5) * 0.02;
      const f = 1 + blotch + grain;
      const o = (j * W + i) * 4;
      image.data[o] = Math.max(0, Math.min(255, image.data[o]! * f));
      image.data[o + 1] = Math.max(0, Math.min(255, image.data[o + 1]! * f));
      image.data[o + 2] = Math.max(0, Math.min(255, image.data[o + 2]! * f));
    }
  }
  ctx.putImageData(image, 0, 0);
}

/**
 * Variegato: ribbons of sauce folded through the cream. Each one swells and thins along its run
 * and breaks where the spatula folded it under, then comes up again; the edge is a little darker,
 * like sauce soaking into gelato. (Thin even strokes read as marker lines.)
 */
function paintRibbons(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  color: string,
  rand: () => number,
  options: PaintOptions,
  copies: ReadonlyArray<number>
): void {
  const k = options.pxScale;
  // drawn opaque on a layer of their own, so the overlapping segments do not build up
  const layer = document.createElement('canvas');
  layer.width = W;
  layer.height = H;
  const lctx = layer.getContext('2d');
  if (!lctx) return;
  lctx.lineCap = 'round';
  lctx.lineJoin = 'round';
  const [wMin, wMax] = options.ribbonWidth;

  for (let r = 0; r < options.ribbons; r += 1) {
    const x0 = rand() * W;
    const y0 = H * (0.15 + rand() * 0.7);
    const dx = (90 + rand() * 90) * k * (rand() > 0.5 ? 1 : -1);
    const dy = (rand() - 0.5) * H * 0.55;
    const c1 = [x0 + dx * 0.3, y0 + dy * 0.1 + (rand() - 0.5) * 40 * k] as const;
    const c2 = [x0 + dx * 0.7, y0 + dy * 0.9 + (rand() - 0.5) * 40 * k] as const;
    const width = (wMin + rand() * (wMax - wMin)) * k * 0.5;
    const phase = rand() * 6.28;
    // one or two places where the ribbon dives under the cream
    const dive = rand() * 0.6 + 0.2;
    const point = (t: number): [number, number] => {
      const u = 1 - t;
      return [
        u * u * u * x0 + 3 * u * u * t * c1[0] + 3 * u * t * t * c2[0] + t * t * t * (x0 + dx),
        u * u * u * y0 + 3 * u * u * t * c1[1] + 3 * u * t * t * c2[1] + t * t * t * (y0 + dy),
      ];
    };
    const steps = 60;
    for (const pass of ['edge', 'core'] as const) {
      lctx.strokeStyle = color;
      lctx.filter = pass === 'edge' ? `blur(${Math.round(1.6 * k)}px) brightness(0.72)` : `blur(${Math.max(1, Math.round(0.5 * k))}px)`;
      for (let s = 0; s < steps; s += 1) {
        const t0 = s / steps;
        const t1 = (s + 1) / steps;
        const swell = Math.sin(Math.PI * t0) ** 0.6 * (0.65 + 0.35 * Math.sin(t0 * 9 + phase));
        const under = Math.abs(t0 - dive) < 0.07 ? 0 : 1;
        const lw = width * swell * under * (pass === 'edge' ? 1.25 : 1);
        if (lw < 0.6) continue;
        const [ax, ay] = point(t0);
        const [bx, by] = point(t1);
        lctx.lineWidth = lw;
        for (const ox of copies) {
          lctx.beginPath();
          lctx.moveTo(ax + ox, ay);
          lctx.lineTo(bx + ox, by);
          lctx.stroke();
        }
      }
    }
  }
  lctx.filter = 'none';
  ctx.globalAlpha = 0.86;
  ctx.drawImage(layer, 0, 0);
  ctx.globalAlpha = 1;
}

/* ------------------------------------------------------------------ */
/* Vessels                                                             */
/* ------------------------------------------------------------------ */

/**
 * "Copinho de Ensaio" wrap: cream paper, terracotta band, CL monogram and graduated ticks.
 * The texture is centred (offset 0.5) so the monogram faces the camera at yaw 0.
 */
export function createCupTexture(): THREE.CanvasTexture {
  const W = 512;
  const H = 256;
  const { canvas, ctx } = createCanvas(W, H);
  ctx.fillStyle = '#f8efe2';
  ctx.fillRect(0, 0, W, H);

  // paper grain
  const rand = mulberry32(55);
  for (let i = 0; i < 450; i += 1) {
    ctx.fillStyle = `rgba(150,110,80,${0.03 + rand() * 0.04})`;
    ctx.fillRect(rand() * W, rand() * H, 1 + rand(), 1 + rand());
  }

  // base (bottom) + rim (top) stay cream; wall spans roughly v 0.27 → 0.93.
  const wallTop = H * (1 - 0.93);
  const wallBottom = H * (1 - 0.27);
  const bandTop = wallTop + (wallBottom - wallTop) * 0.2;
  const bandH = (wallBottom - wallTop) * 0.2;
  ctx.fillStyle = '#b0553f';
  ctx.fillRect(0, bandTop, W, bandH);
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.fillRect(0, bandTop + bandH * 0.42, W, 1.5);

  // monogram badge at centre of texture
  const cx = W / 2;
  const cy = (wallTop + wallBottom) / 2 + bandH * 0.9;
  ctx.fillStyle = '#fbf6ee';
  ctx.beginPath();
  ctx.arc(cx, cy, 41, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#b0553f';
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(cx, cy, 35, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#5c0a1e';
  ctx.font = '600 35px "Cormorant Garamond", Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('CL', cx, cy + 2);

  // graduated ticks to the right of the badge
  ctx.strokeStyle = '#8a6d56';
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 4; i += 1) {
    const y = cy - 33 + i * 22;
    const len = i % 2 === 0 ? 23 : 14;
    ctx.beginPath();
    ctx.moveTo(cx + 75, y);
    ctx.lineTo(cx + 75 + len, y);
    ctx.stroke();
  }

  const texture = toColorTexture(canvas, true);
  texture.offset.x = 0.5;
  return texture;
}

/** "Cápsula Térmica" wrap: burgundy body with a cream label band. */
export function createCapsuleTexture(): THREE.CanvasTexture {
  const W = 512;
  const H = 256;
  const { canvas, ctx } = createCanvas(W, H);
  ctx.fillStyle = '#5c0a1e';
  ctx.fillRect(0, 0, W, H);

  const rand = mulberry32(88);
  for (let i = 0; i < 350; i += 1) {
    ctx.fillStyle = `rgba(255,255,255,${0.012 + rand() * 0.02})`;
    ctx.fillRect(rand() * W, rand() * H, 1 + rand() * 1.5, 1 + rand() * 1.5);
  }

  const wallTop = H * (1 - 0.94);
  const wallBottom = H * (1 - 0.22);
  const labelTop = wallTop + (wallBottom - wallTop) * 0.24;
  const labelBottom = wallTop + (wallBottom - wallTop) * 0.8;
  ctx.fillStyle = '#f4ede4';
  // Narrow enough to stay readable on the curved wall (≈ 40% of the circumference).
  ctx.fillRect(W / 2 - 102, labelTop, 204, labelBottom - labelTop);
  ctx.strokeStyle = '#b0553f';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(W / 2 - 97, labelTop + 5.5, 194, labelBottom - labelTop - 11);

  const mid = (labelTop + labelBottom) / 2;
  ctx.fillStyle = '#5c0a1e';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '600 32px "Cormorant Garamond", Georgia, serif';
  ctx.fillText('crema lab', W / 2, mid - 8);
  ctx.fillStyle = '#b0553f';
  ctx.font = '700 8.5px system-ui, sans-serif';
  ctx.fillText('CÁPSULA TÉRMICA · -14°C', W / 2, mid + 19);

  const texture = toColorTexture(canvas, true);
  texture.offset.x = 0.5;
  return texture;
}

/* ------------------------------------------------------------------ */
/* Floor                                                               */
/* ------------------------------------------------------------------ */

/** Soft contact shadow blob. */
export function createShadowTexture(): THREE.CanvasTexture {
  const S = 256;
  const { canvas, ctx } = createCanvas(S, S);
  const g = ctx.createRadialGradient(S / 2, S / 2, 6, S / 2, S / 2, S / 2);
  g.addColorStop(0, 'rgba(58,26,16,0.42)');
  g.addColorStop(0.55, 'rgba(58,26,16,0.16)');
  g.addColorStop(1, 'rgba(58,26,16,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);
  return toColorTexture(canvas);
}

/** Lab turntable: concentric rings + degree ticks, so rotation is visible on the floor. */
export function createTurntableTexture(): THREE.CanvasTexture {
  const S = 256;
  const { canvas, ctx } = createCanvas(S, S);
  const c = S / 2;
  ctx.translate(c, c);
  ctx.strokeStyle = '#8c5a44';

  ctx.globalAlpha = 0.55;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(0, 0, c * 0.9, 0, Math.PI * 2);
  ctx.stroke();

  ctx.globalAlpha = 0.32;
  ctx.lineWidth = 1;
  ctx.setLineDash([5, 4.5]);
  ctx.beginPath();
  ctx.arc(0, 0, c * 0.7, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.globalAlpha = 0.28;
  ctx.beginPath();
  ctx.arc(0, 0, c * 0.5, 0, Math.PI * 2);
  ctx.stroke();

  ctx.globalAlpha = 0.55;
  ctx.lineWidth = 1;
  for (let i = 0; i < 72; i += 1) {
    const a = (i / 72) * Math.PI * 2;
    const long = i % 6 === 0;
    const r0 = c * 0.9;
    const r1 = c * (long ? 0.965 : 0.935);
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
    ctx.lineTo(Math.cos(a) * r1, Math.sin(a) * r1);
    ctx.stroke();
  }
  return toColorTexture(canvas);
}
