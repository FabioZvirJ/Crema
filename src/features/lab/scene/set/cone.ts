import * as THREE from 'three';
import { CONE_H } from '../geometry';
import { createShadowTexture } from '../textures';
import { GLASS_TOP, SERVE_SCALE } from './palette';

const BASE = import.meta.env.BASE_URL ?? '/';

function vitrineAssetUrl(filename: string): string {
  const prefix = BASE.endsWith('/') ? BASE : `${BASE}/`;
  // served as WebP, built from the PNG source by the Vite plugin (see vite.config.ts)
  return `${prefix}assets/images/vitrine/${filename.replace(/\.png$/i, '.webp')}`;
}

/**
 * The vessels that wait on the travertine ledge of the vitrine (Lab and the end of the home's walk):
 * real studio-photographed transparent cutouts grounded flush on the stone with a soft contact shadow.
 */

/** The served cone is this much longer than the lathe: slender, like the real ones on the shelf. */
export const CONE_STRETCH = 1.3;
/** From y = 0 down to the travertine ledge surface, in local vessel units. */
export const HOLDER_FOOT = CONE_H * (CONE_STRETCH - 1) + 0.16;
/** Local Y of the photographed cup mouth (cup base rests flush at -HOLDER_FOOT on the ledge). */
export const CUP_MOUTH_Y = -HOLDER_FOOT + 1.82;

export type ConeVariant = 'classic' | 'pistacchio';

export function createHeldCone(
  disposables: Array<{ dispose(): void }>,
  variant: ConeVariant = 'classic',
  onTexture?: () => void
): THREE.Group {
  const group = new THREE.Group();
  const isPistacchio = variant === 'pistacchio';
  const filename = isPistacchio ? 'casquinha-pistache.png' : 'casquinha.png';
  const aspect = isPistacchio ? 464 / 915 : 450 / 910;

  // Height spans from just above the brass foot (-HOLDER_FOOT + 0.1) right up to CONE_H
  const coneHeight = CONE_H + HOLDER_FOOT - 0.1;
  const coneWidth = coneHeight * aspect;

  const loader = new THREE.TextureLoader();
  const tex = loader.load(vitrineAssetUrl(filename), () => onTexture?.(), undefined, () => undefined);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    alphaTest: 0.08,
    toneMapped: false,
  });
  const geo = new THREE.PlaneGeometry(coneWidth, coneHeight);
  const coneMesh = new THREE.Mesh(geo, mat);
  coneMesh.position.set(0, -HOLDER_FOOT + 0.1 + coneHeight / 2, 0.02);
  coneMesh.renderOrder = 3;

  // Minimal brushed-brass disc foot resting flush on the travertine stone
  const brass = new THREE.MeshStandardMaterial({ color: '#c99d4f', roughness: 0.26, metalness: 0.88 });
  const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.62, 0.07, 36), brass);
  foot.position.set(0, -HOLDER_FOOT + 0.035, -0.04);
  foot.castShadow = true;

  // Soft contact shadow grounding the brass foot on the stone ledge
  const shadowMap = createShadowTexture();
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(2.4, 1.8),
    new THREE.MeshBasicMaterial({ map: shadowMap, transparent: true, depthWrite: false, opacity: 0.78 })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.set(0.06, -HOLDER_FOOT + 0.005, -0.04);

  group.add(shadow, foot, coneMesh);
  disposables.push(tex, mat, geo, brass, foot.geometry, shadowMap, shadow.geometry, shadow.material);
  return group;
}

/** Photographed matte-cream gelato cup resting flush on the travertine ledge (never floating). */
export function createHeldCup(
  disposables: Array<{ dispose(): void }>,
  onTexture?: () => void
): THREE.Group {
  const group = new THREE.Group();
  const aspect = 813 / 717;
  const cupHeight = 2.08;
  const cupWidth = cupHeight * aspect;

  const loader = new THREE.TextureLoader();
  const tex = loader.load(vitrineAssetUrl('copinho.png'), () => onTexture?.(), undefined, () => undefined);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    alphaTest: 0.08,
    toneMapped: false,
  });
  const geo = new THREE.PlaneGeometry(cupWidth, cupHeight);
  const cupMesh = new THREE.Mesh(geo, mat);
  // Bottom edge sits exactly at -HOLDER_FOOT (flush on top of the travertine ledge)
  cupMesh.position.set(0, -HOLDER_FOOT + cupHeight / 2, 0.02);
  cupMesh.renderOrder = 3;

  // Soft contact shadow directly underneath the cup base on the travertine stone
  const shadowMap = createShadowTexture();
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(2.7, 2.0),
    new THREE.MeshBasicMaterial({ map: shadowMap, transparent: true, depthWrite: false, opacity: 0.82 })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.set(0.05, -HOLDER_FOOT + 0.005, 0);

  group.add(shadow, cupMesh);
  disposables.push(tex, mat, geo, shadowMap, shadow.geometry, shadow.material);
  return group;
}

/** Where the vessel sits on the ledge at a given scale, in the counter's own frame. */
export function coneOnLedgeY(scale: number): number {
  return GLASS_TOP + 0.036 + HOLDER_FOOT * scale;
}

/** Where the vessel sits on the ledge, in the counter's own frame (before COUNTER_Z). */
export const CONE_ON_LEDGE_Y = coneOnLedgeY(SERVE_SCALE);
