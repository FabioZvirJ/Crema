import * as THREE from 'three';
import { getFlavorLook } from '../flavorLook';
import { buildChunkGeometry } from '../geometry';
import { hashString, mulberry32 } from '../textures';
import { BASE_H, COUNTER_W, PER_ROW, TUB_STEP } from './palette';

const BASE = import.meta.env.BASE_URL ?? '/';

/** Flavors that have high-resolution transparent PNG cutout photographs in `public/assets/images/vitrine/`. */
const PHOTO_TUB_IDS = new Set([
  'pistacchio',
  'cioccolato',
  'frutas-vermelhas',
  'nocciolotto',
  'cuca-doce-de-leite',
  'cocco-mango-cioccolato',
  'baunilha',
  'doppio-di-latte',
  'creme-de-la-crema',
  'milho-doro',
  'brigadeiro-limao-siciliano',
  'fior-di-canella',
  'pina-colada',
  'stracciatella',
]);

/** Whether a flavor has its photographed tub yet (the others are modelled, or shown closed). */
export function hasTubPhoto(id: string): boolean {
  return PHOTO_TUB_IDS.has(id);
}

function tubPhotoUrl(id: string): string {
  const prefix = BASE.endsWith('/') ? BASE : `${BASE}/`;
  return `${prefix}assets/images/vitrine/cuba-${id}.webp`;
}

export interface Tub {
  readonly id: string;
  readonly group: THREE.Group;
  readonly pan: THREE.Mesh;
  readonly panMaterial: THREE.MeshStandardMaterial;
  readonly mound: THREE.Mesh;
  /** World position of the middle of the gelato surface (valid once the group is in the scene). */
  readonly top: THREE.Vector3;
}

export interface TubRowOptions {
  readonly flavorIds: ReadonlyArray<string>;
  /** Out of the vitrine today: their tubs wait under a steel lid. */
  readonly unavailableIds?: ReadonlyArray<string>;
  /** The material of the heaped gelato of a flavor (shared by the caller). */
  readonly moundMaterial: (id: string) => THREE.Material;
  /** Everything created here that needs freeing goes in this list. */
  readonly disposables: Array<{ dispose(): void }>;
  /** Optional callback invoked when a tub photograph finishes loading (triggers a re-render if idle). */
  readonly onTexture?: () => void;
}

/** The vitrine's tubs: two rows tilted towards the guest, heaped like in an Italian vitrine. */
export function createTubRow(options: TubRowOptions): { group: THREE.Group; tubs: Tub[] } {
  const { disposables } = options;
  const out = new THREE.Group();
  const tubs: Tub[] = [];
  const panGeo = new THREE.BoxGeometry(TUB_STEP - 0.1, 0.24, 0.66);
  const photoTrayGeo = new THREE.BoxGeometry(TUB_STEP - 0.14, 0.032, 0.48);
  // Matches the normalized 1000x640 (1.5625:1) transparent cutout PNGs
  const photoPlaneGeo = new THREE.PlaneGeometry(TUB_STEP - 0.04, (TUB_STEP - 0.04) * 0.64);
  const lidPlateGeo = new THREE.BoxGeometry(TUB_STEP - 0.08, 0.024, 0.68);
  const lidBellGeo = new THREE.CylinderGeometry(0.22, 0.27, 0.075, 28);
  const knobGeo = new THREE.SphereGeometry(0.042, 16, 12);
  // crisp brushed Italian stainless steel pans & carapina dome lids
  const lidMat = new THREE.MeshStandardMaterial({ color: '#f0ede7', roughness: 0.26, metalness: 0.64 });
  const brassKnobMat = new THREE.MeshStandardMaterial({ color: '#d4a24c', roughness: 0.28, metalness: 0.82 });
  const texLoader = new THREE.TextureLoader();
  disposables.push(panGeo, photoTrayGeo, photoPlaneGeo, lidPlateGeo, lidBellGeo, knobGeo, lidMat, brassKnobMat);

  let backRowPhotos = false;
  options.flavorIds.forEach((id, i) => {
    const rowIndex = i < PER_ROW ? 0 : 1; // 0 = back row
    const col = rowIndex === 0 ? i : i - PER_ROW;
    const x = (col - (PER_ROW - 1) / 2) * TUB_STEP;
    const group = new THREE.Group();
    const baseY = BASE_H + (rowIndex === 0 ? 0.3 : 0.12);
    group.position.set(x, baseY, rowIndex === 0 ? -0.42 : 0.36);
    group.rotation.x = 0.2;
    group.userData.baseY = baseY;

    const unavailable = options.unavailableIds?.includes(id) ?? false;
    const hasPhoto = unavailable || PHOTO_TUB_IDS.has(id);

    const panMaterial = new THREE.MeshStandardMaterial({
      color: hasPhoto ? '#d9cfc2' : '#f2f0ec',
      roughness: 0.24,
      metalness: 0.68,
    });
    disposables.push(panMaterial);
    const pan = new THREE.Mesh(hasPhoto ? photoTrayGeo : panGeo, panMaterial);
    if (hasPhoto) {
      pan.position.set(0, -0.09, 0.02);
    }
    pan.castShadow = !hasPhoto;
    pan.receiveShadow = true;
    // under a photo the steel is already in the picture: a modelled tray there shows its sides in
    // the camera's perspective while the photo stays square, and the two read as askew
    pan.visible = !hasPhoto;
    group.add(pan);

    let mound: THREE.Mesh;
    if (hasPhoto) {
      // Photorealistic cutout photograph of the real stainless pan (sculpted gelato or closed steel lid)
      const photoTex = texLoader.load(
        tubPhotoUrl(unavailable ? 'tampada' : id),
        () => {
          options.onTexture?.();
        },
        undefined,
        () => undefined
      );
      photoTex.colorSpace = THREE.SRGBColorSpace;
      photoTex.anisotropy = 8;
      const photoMat = new THREE.MeshBasicMaterial({
        map: photoTex,
        transparent: true,
        alphaTest: 0.08,
        toneMapped: false,
      });
      disposables.push(photoTex, photoMat);
      mound = new THREE.Mesh(photoPlaneGeo, photoMat);
      mound.position.set(0, 0.21, 0.04);
      // Counter-tilt slightly so the 25°-photographed pan faces the viewer naturally inside the vitrine
      mound.rotation.x = -0.18;
      mound.renderOrder = rowIndex === 0 ? 1 : 2;
    } else {
      const geometry = moundGeometry(hashString(id));
      disposables.push(geometry);
      mound = new THREE.Mesh(geometry, options.moundMaterial(id));
      mound.position.y = 0.11;
      decorate(group, id, disposables);
      // a modelled tub (no photo yet) is deeper than the photographed ones: scaled down, it sits in
      // the row instead of jutting out of it
      if (!unavailable) group.scale.setScalar(0.84);
    }
    if (!hasPhoto) {
      mound.castShadow = true;
      mound.receiveShadow = true;
    }
    group.add(mound);

    if (rowIndex === 0 && hasPhoto) backRowPhotos = true;
    out.add(group);
    group.updateMatrixWorld(true);
    const top = group.localToWorld(new THREE.Vector3(0, 0.5, 0));
    if (!unavailable) tubs.push({ id, group, pan, panMaterial, mound, top });
  });
  if (backRowPhotos) out.add(createBackStep(disposables));
  return { group: out, tubs };
}

/**
 * The step the back row of photographed tubs stands on: one straight steel riser along the whole
 * case, wall to wall, so no end of it shows and its front edge runs parallel to the glass.
 */
function createBackStep(disposables: Array<{ dispose(): void }>): THREE.Mesh {
  // the bottom of a back-row photo: its plane is (TUB_STEP - 0.04) * 0.64 tall, centred 0.21 above
  // the tub's origin, which stands BASE_H + 0.3 up
  const top = BASE_H + 0.3 + 0.21 - ((TUB_STEP - 0.04) * 0.64) / 2;
  const bottom = BASE_H + 0.06;
  const front = -0.4;
  const back = -0.92;
  const geo = new THREE.BoxGeometry(COUNTER_W - 0.16, top - bottom, front - back);
  const mat = new THREE.MeshStandardMaterial({ color: '#b9b2a8', roughness: 0.34, metalness: 0.7 });
  disposables.push(geo, mat);
  const step = new THREE.Mesh(geo, mat);
  step.position.set(0, (top + bottom) / 2, (front + back) / 2);
  step.receiveShadow = true;
  return step;
}

/**
 * The height of a gelato tub at (x, z), in the tub's frame: heaped above the rim the way an
 * Italian vitrine is dressed, the spatula leaving two or three broad swoops with soft crests
 * across a hill that peaks off-centre, and the gelato pressed down against the steel walls.
 * (The old shape was a uniform cushion and read as a loaf of bread.)
 */
function moundHeight(x: number, z: number, seed: number): number {
  const w = TUB_STEP - 0.15;
  const d = 0.61;
  const nx = (2 * x) / w;
  const nz = (2 * z) / d;
  const s = (seed % 1000) / 97;
  // pressed against the walls: full height inside, a short rounded fall in the last tenth
  const wall = smooth(1, 0.86, Math.abs(nx)) * smooth(1, 0.8, Math.abs(nz));
  // the heap: a generous Italian mound peaking proudly above the stainless rim
  const px = 0.2 * Math.sin(s * 1.7);
  const pz = -0.16 + 0.1 * Math.cos(s * 2.3);
  const r2 = ((nx - px) / 1.28) ** 2 + ((nz - pz) / 1.18) ** 2;
  const hill = Math.max(0, 1 - r2) ** 1.32;
  // dramatic Italian spatula ribbons: lush S-curved folds with plump crests and crisp valleys
  const angle = 0.32 + (s % 0.75);
  const u = nx * Math.cos(angle) + nz * Math.sin(angle);
  const v = -nx * Math.sin(angle) + nz * Math.cos(angle);
  const phase = u * 3.25 + 0.72 * Math.sin(v * 2.4 + s) + s;
  const swoop = Math.pow(0.5 + 0.5 * Math.sin(phase), 1.65);
  const ribbon = Math.pow(0.5 + 0.5 * Math.sin(phase * 1.9 + 0.9), 2.2) * 0.028;
  // one luscious curl left where the spatula lifted off
  const cx = px + 0.16;
  const cz = pz + 0.1;
  const curl = Math.exp(-(((nx - cx) / 0.19) ** 2 + ((nz - cz) / 0.25) ** 2)) * 0.062;
  // fine drag marks of the blade
  const drag = 0.0022 * Math.sin(42 * u + 3.2 * Math.sin(9 * v + s));
  return wall * (0.055 + 0.275 * hill + (0.042 + 0.095 * hill) * swoop + ribbon * hill + curl * hill + drag);
}

/** 1 where |t| <= from, easing down to 0 at |t| = 1 (from < 1). */
function smooth(_one: 1, from: number, t: number): number {
  if (t <= from) return 1;
  const k = Math.min(1, (t - from) / (1 - from));
  return 1 - k * k * (3 - 2 * k) * 0.75;
}

function moundGeometry(seed: number): THREE.BufferGeometry {
  const w = TUB_STEP - 0.16;
  const d = 0.6;
  const geo = new THREE.PlaneGeometry(w, d, 110, 60);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i += 1) {
    pos.setY(i, moundHeight(pos.getX(i), pos.getZ(i), seed));
  }
  geo.computeVertexNormals();
  // baked occlusion: the hollows between the crests get less light, so the sculpting shows
  const colors = new Float32Array(pos.count * 3);
  const e = 0.03;
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const h = pos.getY(i);
    const around =
      (moundHeight(x + e, z, seed) +
        moundHeight(x - e, z, seed) +
        moundHeight(x, z + e, seed) +
        moundHeight(x, z - e, seed)) /
      4;
    // Warm subsurface-style occlusion: hollows deepen richly instead of turning muddy grey,
    // while spatula crests lift slightly so every fold reads creamy and appetizing.
    const hollow = Math.max(0, Math.min(1, (around - h) * 105));
    const ridge = Math.max(0, Math.min(1, (h - around) * 78));
    const lift = 1 + 0.065 * ridge;
    colors[i * 3] = Math.min(1.08, lift * (1 - 0.26 * hollow));
    colors[i * 3 + 1] = Math.min(1.07, lift * (1 - 0.32 * hollow));
    colors[i * 3 + 2] = Math.min(1.04, lift * (1 - 0.4 * hollow));
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geo;
}

/** Fine pieces of real ingredient nestled into the cream surface (never large floating gravel). */
function decorate(group: THREE.Group, id: string, disposables: Array<{ dispose(): void }>): void {
  const look = getFlavorLook(id);
  const colors = (look.bits ?? []).filter((b) => b.shape === 'chunk').map((b) => b.color);
  const seed = hashString(id);
  addGlazePools(group, id, seed, disposables);
  garnishFor(group, id, seed, disposables);
  if (id === 'pistacchio' || id === 'cioccolato' || id === 'frutas-vermelhas') {
    addSpatula(group, seed, disposables);
  }
  // only flavors that really have pieces in them get pieces on top (a sauce is not gravel)
  if (colors.length === 0) return;
  const rand = mulberry32(seed + 3);
  const geo = buildChunkGeometry();
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.78 });
  const count = 11;
  const mesh = new THREE.InstancedMesh(geo, mat, count);
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  for (let k = 0; k < count; k += 1) {
    const x = (rand() - 0.5) * 0.56;
    const z = (rand() - 0.5) * 0.34;
    dummy.position.set(x, 0.11 + moundHeight(x, z, seed) + 0.001, z);
    dummy.rotation.set(rand() * 6, rand() * 6, rand() * 6);
    dummy.scale.setScalar(0.012 + rand() * 0.012);
    dummy.updateMatrix();
    mesh.setMatrixAt(k, dummy.matrix);
    mesh.setColorAt(k, color.set(colors[Math.floor(rand() * colors.length)]!));
  }
  mesh.castShadow = true;
  group.add(mesh);
}

/**
 * Pools of sauce or crema settled in the folds (pistachio crema, ganache, berry coulis, doce de
 * leite): wetter than the gelato around them, but a soft wet sheen, not a lacquer, or they read as
 * plastic stickers.
 */
function addGlazePools(group: THREE.Group, id: string, seed: number, disposables: Array<{ dispose(): void }>): void {
  const glazeColors: Record<string, string> = {
    pistacchio: '#6d8a32',
    cioccolato: '#261108',
    'frutas-vermelhas': '#7f0e2c',
    'cuca-doce-de-leite': '#9e5c1f',
    nocciolotto: '#4c2611',
    'brigadeiro-limao-siciliano': '#3a1b0c',
  };
  const color = glazeColors[id];
  if (!color) return;

  const rand = mulberry32(seed + 77);
  const mat = new THREE.MeshPhysicalMaterial({
    color,
    roughness: 0.34,
    clearcoat: 0.45,
    clearcoatRoughness: 0.22,
    specularIntensity: 0.7,
  });
  disposables.push(mat);

  for (let p = 0; p < 3; p += 1) {
    const cx = (rand() - 0.5) * 0.34;
    const cz = (rand() - 0.5) * 0.18;
    const rx = 0.065 + rand() * 0.045;
    const rz = 0.042 + rand() * 0.032;
    const geo = new THREE.CircleGeometry(1, 18);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.getAttribute('position') as THREE.BufferAttribute;
    const rot = rand() * Math.PI;
    const cos = Math.cos(rot);
    const sin = Math.sin(rot);
    for (let i = 0; i < pos.count; i += 1) {
      const lx = pos.getX(i) * rx;
      const lz = pos.getZ(i) * rz;
      const wx = cx + lx * cos - lz * sin;
      const wz = cz + lx * sin + lz * cos;
      pos.setXYZ(i, wx, 0.11 + moundHeight(wx, wz, seed) + 0.0045, wz);
    }
    geo.computeVertexNormals();
    disposables.push(geo);
    const pool = new THREE.Mesh(geo, mat);
    group.add(pool);
  }
}

/** Authentic Italian stainless-steel gelato spatula resting in the featured tubs. */
function addSpatula(group: THREE.Group, seed: number, disposables: Array<{ dispose(): void }>): void {
  const spatula = new THREE.Group();
  const steelMat = new THREE.MeshStandardMaterial({ color: '#f4f2ee', roughness: 0.16, metalness: 0.88 });
  const handleMat = new THREE.MeshStandardMaterial({ color: '#4d301e', roughness: 0.45, metalness: 0.08 });
  const collarMat = new THREE.MeshStandardMaterial({ color: '#d4a24c', roughness: 0.26, metalness: 0.85 });

  // Broad flat stainless blade dipped partway into the gelato
  const bladeGeo = new THREE.BoxGeometry(0.095, 0.009, 0.16);
  const neckGeo = new THREE.CylinderGeometry(0.012, 0.015, 0.14, 10);
  const collarGeo = new THREE.CylinderGeometry(0.02, 0.017, 0.024, 12);
  const handleGeo = new THREE.CylinderGeometry(0.024, 0.019, 0.16, 12);
  disposables.push(steelMat, handleMat, collarMat, bladeGeo, neckGeo, collarGeo, handleGeo);

  const blade = new THREE.Mesh(bladeGeo, steelMat);
  blade.position.set(0, 0, -0.05);
  blade.castShadow = true;

  const neck = new THREE.Mesh(neckGeo, steelMat);
  neck.rotation.x = Math.PI / 2 - 0.18;
  neck.position.set(0, 0.025, 0.08);
  neck.castShadow = true;

  const collar = new THREE.Mesh(collarGeo, collarMat);
  collar.rotation.x = Math.PI / 2 - 0.18;
  collar.position.set(0, 0.044, 0.155);

  const handle = new THREE.Mesh(handleGeo, handleMat);
  handle.rotation.x = Math.PI / 2 - 0.18;
  handle.position.set(0, 0.068, 0.24);
  handle.castShadow = true;

  spatula.add(blade, neck, collar, handle);

  const side = seed % 2 === 0 ? 1 : -1;
  const x = side * 0.21;
  const z = -0.06;
  spatula.position.set(x, 0.11 + moundHeight(x, z, seed) + 0.015, z);
  spatula.rotation.set(-0.24, side * -0.35, side * 0.08);
  group.add(spatula);
}

/** Delicate, realistic pastry finishes nestled into the gelato folds. */
function garnishFor(group: THREE.Group, id: string, seed: number, disposables: Array<{ dispose(): void }>): void {
  const rand = mulberry32(seed + 19);
  const place = (
    geo: THREE.BufferGeometry,
    color: string,
    x: number,
    z: number,
    lift: number,
    rot: [number, number, number],
    rough = 0.72,
  ) => {
    const mat = new THREE.MeshStandardMaterial({ color, roughness: rough });
    disposables.push(geo, mat);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, 0.11 + moundHeight(x, z, seed) + lift, z);
    mesh.rotation.set(...rot);
    mesh.castShadow = true;
    group.add(mesh);
  };
  const spread = (n: number, fn: (x: number, z: number, i: number) => void) => {
    for (let i = 0; i < n; i += 1) fn((rand() - 0.5) * 0.48, (rand() - 0.5) * 0.24, i);
  };
  if (id === 'pistacchio') {
    // Crushed roasted pistachio farofinha & half-pistachios nestled into the cream
    spread(9, (x, z) => {
      const g = new THREE.SphereGeometry(0.021, 10, 8);
      g.scale(1, 0.56, 1.38);
      place(g, rand() > 0.38 ? '#7f983c' : '#b2c272', x, z, 0.004, [rand() * 0.5, rand() * 6, rand() * 0.5], 0.68);
    });
  } else if (id === 'nocciolotto') {
    spread(6, (x, z) => {
      const g = new THREE.SphereGeometry(0.024, 12, 10);
      g.scale(1, 0.82, 1);
      place(g, '#7c4c26', x, z, 0.006, [rand(), rand() * 6, 0], 0.52);
    });
  } else if (id === 'cioccolato' || id === 'stracciatella') {
    spread(7, (x, z) => {
      const g = new THREE.BoxGeometry(0.068, 0.007, 0.036);
      place(g, '#2e160c', x, z, 0.011, [0.55 + rand() * 0.4, rand() * 6, rand() * 0.5], 0.38);
    });
  } else if (id === 'frutas-vermelhas') {
    spread(6, (x, z) => {
      const g = new THREE.SphereGeometry(0.022, 12, 10);
      g.scale(1, 0.78, 1);
      place(g, rand() > 0.4 ? '#6e112b' : '#b02149', x, z, 0.006, [0, 0, 0], 0.42);
    });
    // two fresh mint leaves nestled on top for bright color contrast
    for (const [mx, mz, ry] of [[-0.06, -0.02, 0.4], [0.02, -0.05, -0.6]] as const) {
      const leaf = new THREE.SphereGeometry(0.026, 10, 8);
      leaf.scale(1.35, 0.16, 0.78);
      place(leaf, '#3f7d3e', mx, mz, 0.012, [0.18, ry, -0.14], 0.55);
    }
  } else if (id === 'cuca-doce-de-leite') {
    spread(11, (x, z) => {
      const g = new THREE.DodecahedronGeometry(0.014 + rand() * 0.01, 0);
      place(g, rand() > 0.5 ? '#deb875' : '#bf8a46', x, z, 0.004, [rand() * 5, rand() * 5, 0], 0.8);
    });
  } else if (id === 'cocco-mango-cioccolato') {
    spread(5, (x, z) => {
      const g = new THREE.BoxGeometry(0.055, 0.006, 0.028);
      place(g, rand() > 0.45 ? '#f5efe2' : '#33190d', x, z, 0.008, [0.35 + rand() * 0.4, rand() * 6, 0.2], 0.62);
    });
  } else if (id === 'brigadeiro-limao-siciliano') {
    spread(6, (x, z) => {
      const g = new THREE.BoxGeometry(0.036, 0.005, 0.009);
      place(g, '#dfc02c', x, z, 0.005, [0.2, rand() * 6, 0.15], 0.55);
    });
  } else if (id === 'baunilha') {
    const pod = new THREE.CylinderGeometry(0.008, 0.01, 0.28, 10);
    place(pod, '#2b1810', -0.02, 0, 0.009, [0.08, 0.35, Math.PI / 2 + 0.14], 0.52);
  } else if (id === 'fior-di-canella') {
    const g = new THREE.CylinderGeometry(0.011, 0.011, 0.26, 10);
    place(g, '#7a4421', -0.04, -0.02, 0.012, [0, 0, Math.PI / 2 + 0.22], 0.78);
  }
}

