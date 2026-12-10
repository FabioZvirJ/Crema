import * as THREE from 'three';

/**
 * The photograph of real gelato (`public/textures/gelato_macro.jpg`: a tub worked with the spatula,
 * seen from above) used as a layer of light and shade, without its colour. It is multiplied into
 * each flavor's painted texture, so the folds, the torn air cells and the soft shadows of a real
 * tub sit on the 3D gelato. Next to the photographed salon behind the vitrine, a flat painted
 * colour reads as plastic; the photo's own shading does not.
 *
 * The same placement (repeat and offset) is stored on the texture, so the material can line its
 * relief up with the shading (see createGelatoMaterial).
 */

export interface PhotoLayout {
  /** How many times the photo fits across the texture's UV range, in u and v. */
  readonly repeat: readonly [number, number];
  /** Where it starts, in photo widths (so each flavor shows a different part of the tub). */
  readonly offset: readonly [number, number];
}

/** Side of the square the photo is reduced to before sampling: about one photo pixel per texel. */
const SIZE = 512;
/** How much of the photo's light and shade goes into the colour (1 = as photographed). */
const CONTRAST = 1.4;

let shading: Float32Array | null = null;
/** The photo's pixels, shared on the GPU by every relief texture (see createPhotoRelief). */
let source: THREE.TextureSource<HTMLImageElement> | null = null;
let loading = false;
const waiting: Array<() => void> = [];

function photoUrl(): string {
  const base = import.meta.env.BASE_URL ?? '/';
  return `${base.endsWith('/') ? base : `${base}/`}textures/gelato_macro.webp`;
}

function load(): void {
  if (shading || loading || typeof Image === 'undefined') return;
  loading = true;
  const image = new Image();
  image.decoding = 'async';
  image.onload = () => {
    const canvas = document.createElement('canvas');
    canvas.width = SIZE;
    canvas.height = SIZE;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;
    ctx.drawImage(image, 0, 0, SIZE, SIZE);
    const data = ctx.getImageData(0, 0, SIZE, SIZE).data;
    const lum = new Float32Array(SIZE * SIZE);
    let sum = 0;
    for (let i = 0; i < lum.length; i += 1) {
      const l = (0.2126 * data[i * 4]! + 0.7152 * data[i * 4 + 1]! + 0.0722 * data[i * 4 + 2]!) / 255;
      lum[i] = l;
      sum += l;
    }
    // relative to the photo's average: 1 where the cream is lit as usual, below in the folds
    const mean = sum / lum.length;
    for (let i = 0; i < lum.length; i += 1) {
      lum[i] = Math.min(1.25, Math.max(0.5, 1 + (lum[i]! / mean - 1) * CONTRAST));
    }
    shading = lum;
    source = new THREE.TextureSource(image);
    for (const run of waiting.splice(0)) run();
  };
  image.onerror = () => {
    // no photo (offline, tests): the painted texture stays as it is
    waiting.length = 0;
  };
  image.src = photoUrl();
}

/** The photo's shading at (u, v) in photo widths, wrapping, with bilinear filtering. */
function sample(s: Float32Array, u: number, v: number): number {
  // texture v grows upward, image rows downward
  const x = (u - Math.floor(u)) * SIZE - 0.5;
  const y = (1 - (v - Math.floor(v))) * SIZE - 0.5;
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  const wrap = (n: number) => ((n % SIZE) + SIZE) % SIZE;
  const a = s[wrap(y0) * SIZE + wrap(x0)]!;
  const b = s[wrap(y0) * SIZE + wrap(x0 + 1)]!;
  const c = s[wrap(y0 + 1) * SIZE + wrap(x0)]!;
  const d = s[wrap(y0 + 1) * SIZE + wrap(x0 + 1)]!;
  return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy;
}

function apply(texture: THREE.CanvasTexture, layout: PhotoLayout, s: Float32Array): void {
  const canvas = texture.image as HTMLCanvasElement;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const { width: W, height: H } = canvas;
  const image = ctx.getImageData(0, 0, W, H);
  const [rx, ry] = layout.repeat;
  const [ox, oy] = layout.offset;
  for (let j = 0; j < H; j += 1) {
    const v = (1 - (j + 0.5) / H) * ry + oy;
    for (let i = 0; i < W; i += 1) {
      const f = sample(s, ((i + 0.5) / W) * rx + ox, v);
      const o = (j * W + i) * 4;
      image.data[o] = Math.min(255, image.data[o]! * f);
      image.data[o + 1] = Math.min(255, image.data[o + 1]! * f);
      image.data[o + 2] = Math.min(255, image.data[o + 2]! * f);
    }
  }
  ctx.putImageData(image, 0, 0);
  texture.needsUpdate = true;
}

/**
 * The photo as a relief (bump) map, placed like its shading in the colour map, so the scene's light
 * catches the same folds. Every relief shares the photo's pixels: one upload to the GPU, each
 * texture only carries its own placement.
 */
export function createPhotoRelief(layout: PhotoLayout | undefined): THREE.Texture {
  const relief = new THREE.Texture();
  relief.wrapS = THREE.RepeatWrapping;
  relief.wrapT = THREE.RepeatWrapping;
  relief.anisotropy = 4;
  relief.repeat.set(...(layout?.repeat ?? [2, 1]));
  relief.offset.set(...(layout?.offset ?? [0, 0]));
  const attach = () => {
    relief.source = source!;
    relief.needsUpdate = true;
  };
  if (source) attach();
  else {
    waiting.push(attach);
    load();
  }
  return relief;
}

/**
 * Multiplies the photo's light and shade into a painted gelato texture, now or as soon as the photo
 * has loaded. `onReady` runs after the texture changed (scenes that are not looping re-render then).
 */
export function photoFinish(texture: THREE.CanvasTexture, layout: PhotoLayout, onReady?: () => void): void {
  texture.userData.photoLayout = layout;
  const run = () => {
    if (texture.userData.photoDone) return;
    texture.userData.photoDone = true;
    apply(texture, layout, shading!);
    onReady?.();
  };
  if (shading) {
    run();
    return;
  }
  waiting.push(run);
  load();
}

const tubCache = new Map<string, Promise<{ color: THREE.CanvasTexture; bump: THREE.CanvasTexture } | null>>();

function tubPhotoUrl(flavorId: string): string {
  const base = import.meta.env.BASE_URL ?? '/';
  return `${base.endsWith('/') ? base : `${base}/`}assets/images/vitrine/cuba-${flavorId}.webp`;
}

/**
 * Samples the real photorealistic gelato mound directly from `/assets/images/vitrine/cuba-${flavorId}.webp`
 * into a seamless horizontally-mirrored color + luminance-bump pair, plus warm collar contact-AO so the
 * scoop blends organically into the cone/cup and the scoop beneath it instead of reading as painted clay.
 */
export function applyTubPhotoToScoop(
  flavorId: string,
  material: THREE.MeshPhysicalMaterial,
  onReady?: () => void
): void {
  if (typeof Image === 'undefined' || typeof document === 'undefined') return;

  let job = tubCache.get(flavorId);
  if (!job) {
    job = new Promise((resolve) => {
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => {
        const W = 512;
        const H = 256;
        const colorCanvas = document.createElement('canvas');
        colorCanvas.width = W;
        colorCanvas.height = H;
        const ctx = colorCanvas.getContext('2d', { willReadFrequently: true });
        if (!ctx || img.naturalWidth === 0) {
          resolve(null);
          return;
        }

        // Crop strictly inside the pure swirled gelato core (above steel rim, below transparent apex)
        const sx = img.naturalWidth * 0.22;
        const sy = img.naturalHeight * 0.18;
        const sw = img.naturalWidth * 0.56;
        const sh = img.naturalHeight * 0.42;

        // Left half normal, right half horizontally mirrored -> zero vertical UV seam around 360°
        ctx.drawImage(img, sx, sy, sw, sh, 0, 0, W / 2, H);
        ctx.save();
        ctx.translate(W, 0);
        ctx.scale(-1, 1);
        ctx.drawImage(img, sx, sy, sw, sh, 0, 0, W / 2, H);
        ctx.restore();

        // Warm bottom contact-AO on the lower collar so stacked scoops & cone rim seat naturally
        const ao = ctx.createLinearGradient(0, H * 0.72, 0, H);
        ao.addColorStop(0, 'rgba(42, 20, 10, 0)');
        ao.addColorStop(1, 'rgba(42, 20, 10, 0.34)');
        ctx.fillStyle = ao;
        ctx.fillRect(0, H * 0.72, W, H * 0.28);

        // Derive crisp per-flavor luminance bump map from the real folds, crumbs and berries
        const bumpCanvas = document.createElement('canvas');
        bumpCanvas.width = W;
        bumpCanvas.height = H;
        const bctx = bumpCanvas.getContext('2d');
        if (bctx) {
          const src = ctx.getImageData(0, 0, W, H);
          const dst = bctx.createImageData(W, H);
          for (let i = 0; i < src.data.length; i += 4) {
            const lum = 0.2126 * src.data[i]! + 0.7152 * src.data[i + 1]! + 0.0722 * src.data[i + 2]!;
            const v = Math.min(255, Math.max(0, (lum - 128) * 1.45 + 128));
            dst.data[i] = v;
            dst.data[i + 1] = v;
            dst.data[i + 2] = v;
            dst.data[i + 3] = 255;
          }
          bctx.putImageData(dst, 0, 0);
        }

        const color = new THREE.CanvasTexture(colorCanvas);
        color.colorSpace = THREE.SRGBColorSpace;
        color.wrapS = THREE.RepeatWrapping;
        color.wrapT = THREE.ClampToEdgeWrapping;
        color.anisotropy = 8;

        const bump = new THREE.CanvasTexture(bumpCanvas);
        bump.wrapS = THREE.RepeatWrapping;
        bump.wrapT = THREE.ClampToEdgeWrapping;
        bump.anisotropy = 4;

        resolve({ color, bump });
      };
      img.onerror = () => resolve(null);
      img.src = tubPhotoUrl(flavorId);
    });
    tubCache.set(flavorId, job);
  }

  void job.then((pair) => {
    if (!pair) return;
    material.map = pair.color;
    material.emissiveMap = pair.color;
    material.bumpMap = pair.bump;
    material.bumpScale = 2.0;
    material.normalScale.set(0.35, 0.35);
    material.roughness = 0.9;
    material.clearcoat = 0.14;
    material.clearcoatRoughness = 0.38;
    material.needsUpdate = true;
    onReady?.();
  });
}
