import * as THREE from 'three';
import { CONE_H } from '../geometry';
import { loadPbrTexture } from '../pbrAssets';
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
 * real studio-photographed transparent cutouts: the cup flush on the stone, the cones in walnut holders.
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

  // Height spans from the tip, just above the ledge (-HOLDER_FOOT + 0.1), right up to CONE_H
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

  // Nobody stands a cone on its tip: it waits in a walnut cone holder, the tip sunk in the wood and
  // a brass ring around it where it comes out, like on the counter of a gelateria
  const holder = createConeHolder(coneHeight, disposables, onTexture);

  // Soft contact shadow grounding the holder on the stone ledge
  const shadowMap = createShadowTexture();
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(2.4, 1.8),
    new THREE.MeshBasicMaterial({ map: shadowMap, transparent: true, depthWrite: false, opacity: 0.78 })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.set(0.06, -HOLDER_FOOT + 0.005, 0.02);

  group.add(shadow, holder, coneMesh);
  disposables.push(tex, mat, geo, shadowMap, shadow.geometry, shadow.material);
  return group;
}

/** How far up the cone the holder's wood comes, from the tip, in vessel units. */
const HOLDER_H = 1.2;

/**
 * A walnut block standing on the ledge with a hole for the cone and a brass ring on the hole.
 * The cone photo passes through the middle of it: the wood hides the tip, the ring's front half
 * crosses in front of the cone and its back half behind, as a real one would.
 */
function createConeHolder(
  coneHeight: number,
  disposables: Array<{ dispose(): void }>,
  onTexture?: () => void
): THREE.Group {
  const holder = new THREE.Group();
  const bottom = -HOLDER_FOOT + 0.1;
  const top = -HOLDER_FOOT + HOLDER_H;
  // the cone's half width where it comes out of the wood, measured on the photo: a straight taper
  // from about 0.12 at the tip to the full mouth, the photo being 910 px for `coneHeight`
  const px = coneHeight / 910;
  const radius = (25 + 0.255 * ((top - bottom) / px - 35)) * px;

  const wood = loadPbrTexture('walnut_wood.jpg', 0.6, 0.4, onTexture);
  const woodMat = new THREE.MeshStandardMaterial({ map: wood, color: '#a27a5c', roughness: 0.48, metalness: 0.02 });
  const blockGeo = new THREE.BoxGeometry(radius * 2 + 0.62, HOLDER_H, radius * 2 + 0.5);
  const block = new THREE.Mesh(blockGeo, woodMat);
  block.position.set(0, -HOLDER_FOOT + HOLDER_H / 2, 0.02);
  block.castShadow = true;
  block.receiveShadow = true;

  const hole = new THREE.Mesh(
    new THREE.CircleGeometry(radius, 40),
    new THREE.MeshBasicMaterial({ color: '#1c110b' })
  );
  hole.rotation.x = -Math.PI / 2;
  hole.position.set(0, top + 0.004, 0.02);

  const brass = new THREE.MeshStandardMaterial({ color: '#c99d4f', roughness: 0.26, metalness: 0.88 });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(radius + 0.02, 0.05, 12, 48), brass);
  ring.rotation.x = Math.PI / 2;
  ring.position.set(0, top + 0.03, 0.02);
  ring.castShadow = true;

  holder.add(block, hole, ring);
  disposables.push(
    wood,
    woodMat,
    blockGeo,
    hole.geometry,
    hole.material as THREE.Material,
    brass,
    ring.geometry
  );
  return holder;
}

/**
 * Real 3D tapered kraft-paper Crema Lab cup resting flush on the travertine ledge.
 * Uses true 3D geometry (never a 2D top-down cutout plane), so its rim perspective,
 * lighting, shadows, and proportions match the cones and counter from every camera angle.
 */
export function createHeldCup(
  disposables: Array<{ dispose(): void }>,
  _onTexture?: () => void
): THREE.Group {
  const group = new THREE.Group();
  const cupHeight = 1.82;
  const rTop = 0.94;
  const rBottom = 0.7;
  const baseY = -HOLDER_FOOT;

  const kraftTex = createKraftCupTexture();
  const outerMat = new THREE.MeshStandardMaterial({
    map: kraftTex,
    roughness: 0.88,
    metalness: 0.0,
  });
  const rimMat = new THREE.MeshStandardMaterial({
    color: '#e6d4b7',
    roughness: 0.82,
    metalness: 0.0,
  });
  const innerMat = new THREE.MeshStandardMaterial({
    color: '#c7ae8b',
    roughness: 0.92,
    metalness: 0.0,
    side: THREE.BackSide,
  });
  const floorMat = new THREE.MeshStandardMaterial({
    color: '#b89d7a',
    roughness: 0.94,
    metalness: 0.0,
  });

  // Outer tapered wall: thetaStart = -PI places u=0.5 directly facing +Z (camera) left-to-right
  const outerGeo = new THREE.CylinderGeometry(rTop, rBottom, cupHeight, 64, 1, true, -Math.PI, Math.PI * 2);
  const outerMesh = new THREE.Mesh(outerGeo, outerMat);
  outerMesh.position.set(0, baseY + cupHeight / 2, 0.02);
  outerMesh.castShadow = true;
  outerMesh.receiveShadow = true;

  // Rolled paper lip at the top mouth (y = -HOLDER_FOOT + 1.82 = CUP_MOUTH_Y)
  const rimGeo = new THREE.TorusGeometry(rTop - 0.01, 0.044, 16, 64);
  const rimMesh = new THREE.Mesh(rimGeo, rimMat);
  rimMesh.rotation.x = Math.PI / 2;
  rimMesh.position.set(0, baseY + cupHeight - 0.015, 0.02);
  rimMesh.castShadow = true;
  rimMesh.receiveShadow = true;

  // Recessed inner wall + inner floor so elevated angles show authentic hollow cup depth
  const innerGeo = new THREE.CylinderGeometry(rTop - 0.04, rBottom - 0.04, cupHeight - 0.1, 48, 1, true);
  const innerMesh = new THREE.Mesh(innerGeo, innerMat);
  innerMesh.position.set(0, baseY + cupHeight / 2 + 0.03, 0.02);

  const innerFloorGeo = new THREE.CircleGeometry(rBottom - 0.04, 40);
  const innerFloor = new THREE.Mesh(innerFloorGeo, floorMat);
  innerFloor.rotation.x = -Math.PI / 2;
  innerFloor.position.set(0, baseY + 0.08, 0.02);

  // Soft contact shadow directly underneath the cup base on the travertine stone
  const shadowMap = createShadowTexture();
  const shadowGeo = new THREE.PlaneGeometry(2.15, 1.85);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowMap,
    transparent: true,
    depthWrite: false,
    opacity: 0.76,
  });
  const shadow = new THREE.Mesh(shadowGeo, shadowMat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.set(0.04, baseY + 0.005, 0.02);

  group.add(shadow, outerMesh, rimMesh, innerMesh, innerFloor);
  disposables.push(
    kraftTex,
    outerMat,
    rimMat,
    innerMat,
    floorMat,
    outerGeo,
    rimGeo,
    innerGeo,
    innerFloorGeo,
    shadowMap,
    shadowGeo,
    shadowMat
  );
  return group;
}

/** Procedural natural kraft paper texture with subtle organic flecks and the Crema Lab imprint. */
function createKraftCupTexture(): THREE.CanvasTexture {
  const W = 1024;
  const H = 384;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  // Warm matte kraft paper gradient with gentle bottom grounding AO
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, '#e5d3b5');
  grad.addColorStop(0.55, '#dec9a6');
  grad.addColorStop(1, '#c9b08a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // Subtle deterministic paper pulp fibers & organic speckles
  let seed = 4219;
  const next = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < 1800; i += 1) {
    const x = next() * W;
    const y = next() * H;
    const dark = next() > 0.35;
    ctx.fillStyle = dark
      ? `rgba(116, 84, 52, ${0.04 + next() * 0.08})`
      : `rgba(255, 248, 234, ${0.05 + next() * 0.08})`;
    ctx.fillRect(x, y, 1 + next() * 2.4, 1 + next() * 1.4);
  }

  // Subtle shadow directly under the rolled paper lip
  const rimShade = ctx.createLinearGradient(0, 0, 0, 32);
  rimShade.addColorStop(0, 'rgba(66, 40, 20, 0.22)');
  rimShade.addColorStop(1, 'rgba(66, 40, 20, 0)');
  ctx.fillStyle = rimShade;
  ctx.fillRect(0, 0, W, 32);

  // Authentic Crema Lab dark-espresso imprint centered at u = 0.5 (facing +Z)
  const cx = W / 2;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#382117';

  ctx.font = '600 16px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('GELATO · CAFÉ · EXPERIÊNCIAS', cx, H * 0.34);

  ctx.font = '500 54px "Cormorant Garamond", Georgia, serif';
  ctx.fillText('crema lab', cx, H * 0.53);

  ctx.font = '600 15px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('FELICIDADE ATEMPORAL', cx, H * 0.72);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/** Where the vessel sits on the ledge at a given scale, in the counter's own frame. */
export function coneOnLedgeY(scale: number): number {
  return GLASS_TOP + 0.036 + HOLDER_FOOT * scale;
}

/** Where the vessel sits on the ledge, in the counter's own frame (before COUNTER_Z). */
export const CONE_ON_LEDGE_Y = coneOnLedgeY(SERVE_SCALE);

/** The three ways the house serves a gelato, in the order they stand on the ledge. */
export type VesselId = 'cup' | 'cone' | 'cone-pistacchio';
export const VESSEL_ORDER: ReadonlyArray<VesselId> = ['cup', 'cone', 'cone-pistacchio'];

/** Space between two vessels of the trio, in the vessels' own units (before their scale). */
export const TRIO_SPACING = 2.8;

/**
 * The cup, the cone and the pistachio cone side by side on the ledge, waiting to be chosen
 * (the Lab) or simply on show (the end of the home's walk). The group's origin is the middle one;
 * the caller scales it and sets it on the ledge with `coneOnLedgeY`.
 */
export function createVesselTrio(
  disposables: Array<{ dispose(): void }>,
  onTexture?: () => void,
  spacing: number = TRIO_SPACING
): { readonly group: THREE.Group; readonly items: ReadonlyMap<VesselId, THREE.Group> } {
  const group = new THREE.Group();
  const items = new Map<VesselId, THREE.Group>();
  VESSEL_ORDER.forEach((id, i) => {
    const item =
      id === 'cup'
        ? createHeldCup(disposables, onTexture)
        : createHeldCone(disposables, id === 'cone' ? 'classic' : 'pistacchio', onTexture);
    item.position.x = (i - 1) * spacing;
    item.userData.vessel = id;
    item.userData.baseX = item.position.x;
    group.add(item);
    items.set(id, item);
  });
  return { group, items };
}
