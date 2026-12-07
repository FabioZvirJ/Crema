import * as THREE from 'three';
import { getFlavorLook } from '../flavorLook';
import { buildChunkGeometry } from '../geometry';
import { hashString, mulberry32 } from '../textures';
import { BASE_H, PER_ROW, TUB_STEP } from './palette';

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
}

/** The vitrine's tubs: two rows tilted towards the guest, heaped like in an Italian vitrine. */
export function createTubRow(options: TubRowOptions): { group: THREE.Group; tubs: Tub[] } {
  const { disposables } = options;
  const out = new THREE.Group();
  const tubs: Tub[] = [];
  const panGeo = new THREE.BoxGeometry(TUB_STEP - 0.1, 0.24, 0.66);
  const lidPlateGeo = new THREE.BoxGeometry(TUB_STEP - 0.08, 0.024, 0.68);
  const lidBellGeo = new THREE.CylinderGeometry(0.22, 0.27, 0.075, 28);
  const knobGeo = new THREE.SphereGeometry(0.042, 16, 12);
  // brushed steel, but mostly lit rather than mirrored: a mirror would only show the dark room
  const lidMat = new THREE.MeshStandardMaterial({ color: '#e4dfd8', roughness: 0.34, metalness: 0.55 });
  const brassKnobMat = new THREE.MeshStandardMaterial({ color: '#d4a24c', roughness: 0.28, metalness: 0.82 });
  disposables.push(panGeo, lidPlateGeo, lidBellGeo, knobGeo, lidMat, brassKnobMat);

  options.flavorIds.forEach((id, i) => {
    const rowIndex = i < PER_ROW ? 0 : 1; // 0 = back row
    const col = rowIndex === 0 ? i : i - PER_ROW;
    const x = (col - (PER_ROW - 1) / 2) * TUB_STEP;
    const group = new THREE.Group();
    const baseY = BASE_H + (rowIndex === 0 ? 0.3 : 0.12);
    group.position.set(x, baseY, rowIndex === 0 ? -0.42 : 0.36);
    group.rotation.x = 0.2;
    group.userData.baseY = baseY;

    const panMaterial = new THREE.MeshStandardMaterial({ color: '#e6e1da', roughness: 0.3, metalness: 0.55 });
    disposables.push(panMaterial);
    const pan = new THREE.Mesh(panGeo, panMaterial);
    pan.castShadow = true;
    pan.receiveShadow = true;
    group.add(pan);

    const unavailable = options.unavailableIds?.includes(id) ?? false;
    let mound: THREE.Mesh;
    if (unavailable) {
      // Closed Italian carapina/pozzetto dome lid in brushed steel with a brass acorn finial
      mound = new THREE.Mesh(lidPlateGeo, lidMat);
      mound.position.y = 0.132;
      const bell = new THREE.Mesh(lidBellGeo, lidMat);
      bell.position.y = 0.178;
      bell.castShadow = true;
      const knob = new THREE.Mesh(knobGeo, brassKnobMat);
      knob.position.y = 0.238;
      knob.castShadow = true;
      group.add(bell, knob);
    } else {
      const geometry = moundGeometry(hashString(id));
      disposables.push(geometry);
      mound = new THREE.Mesh(geometry, options.moundMaterial(id));
      mound.position.y = 0.11;
      decorate(group, id, disposables);
    }
    mound.castShadow = true;
    mound.receiveShadow = true;
    group.add(mound);

    out.add(group);
    group.updateMatrixWorld(true);
    const top = group.localToWorld(new THREE.Vector3(0, 0.5, 0));
    if (!unavailable) tubs.push({ id, group, pan, panMaterial, mound, top });
  });
  return { group: out, tubs };
}

/**
 * The height of a heaped tub at (x, z), in the tub's frame: a tall Italian heap, well above the
 * rim, sculpted by the spatula into long curved crests, with one higher peak. The garnish uses
 * the same function, so each piece rests on the gelato.
 */
function moundHeight(x: number, z: number, seed: number): number {
  const w = TUB_STEP - 0.16;
  const d = 0.6;
  const nx = (2 * x) / w;
  const nz = (2 * z) / d;
  const s = (seed % 1000) / 97;
  const edge =
    Math.max(0, 1 - Math.pow(Math.abs(nx), 6)) * Math.max(0, 1 - Math.pow(Math.abs(nz), 6));
  const hill = Math.pow(Math.max(0, 1 - nx * nx * 0.55 - nz * nz * 0.75), 0.7);
  // the spatula's crests: long, curved, sharp on top and soft in the hollows
  const a = 0.5 + (s % 1.2);
  const q = nx * Math.cos(a) + nz * Math.sin(a) + 0.22 * Math.sin(2.4 * nz + s);
  const crest = Math.pow(1 - Math.abs(Math.sin(Math.PI * 1.1 * q + s)), 1.6);
  const px = Math.sin(s * 1.7) * 0.3;
  const pz = -0.15 + Math.cos(s * 2.3) * 0.15;
  const peak = Math.exp(-((nx - px) ** 2 + (nz - pz) ** 2) / 0.18);
  const ripple = 0.008 * Math.sin(23 * x + 17 * z + s) * Math.sin(19 * z - 13 * x + 2 * s);
  return edge * (0.055 + hill * (0.27 + 0.135 * crest + 0.075 * peak) + ripple * hill);
}

function moundGeometry(seed: number): THREE.BufferGeometry {
  const w = TUB_STEP - 0.16;
  const d = 0.6;
  const geo = new THREE.PlaneGeometry(w, d, 72, 40);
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
    // positive where the surface sits below its neighbours (a hollow)
    const hollow = Math.max(0, Math.min(1, (around - h) * 90));
    const ao = 1 - 0.34 * hollow;
    colors[i * 3] = ao;
    colors[i * 3 + 1] = ao;
    colors[i * 3 + 2] = ao;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geo;
}

/** Pieces of the real ingredient resting on the heap, mostly along its top. */
function decorate(group: THREE.Group, id: string, disposables: Array<{ dispose(): void }>): void {
  const look = getFlavorLook(id);
  const chunkColors = (look.bits ?? []).filter((b) => b.shape === 'chunk').map((b) => b.color);
  const colors = chunkColors.length > 0 ? chunkColors : [look.swirl ?? look.dark];
  const seed = hashString(id);
  const rand = mulberry32(seed + 3);
  const geo = buildChunkGeometry();
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.5 });
  const count = 9;
  const mesh = new THREE.InstancedMesh(geo, mat, count);
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  for (let k = 0; k < count; k += 1) {
    const x = (rand() - 0.5) * 0.62;
    const z = (rand() - 0.5) * 0.3 - 0.03;
    dummy.position.set(x, 0.11 + moundHeight(x, z, seed) + 0.008, z);
    dummy.rotation.set(rand() * 6, rand() * 6, rand() * 6);
    dummy.scale.setScalar(0.03 + rand() * 0.028);
    dummy.updateMatrix();
    mesh.setMatrixAt(k, dummy.matrix);
    mesh.setColorAt(k, color.set(colors[Math.floor(rand() * colors.length)]!));
  }
  mesh.castShadow = true;
  group.add(mesh);
  garnishFor(group, id, seed, disposables);
}

/** Glossy 3D variegato / syrup ribbon draped along the sculpted crest of a gelato tub. */
function addDrizzle(
  group: THREE.Group,
  seed: number,
  color: string,
  disposables: Array<{ dispose(): void }>,
  ribbons = 2,
): void {
  const rand = mulberry32(seed + 71);
  const mat = new THREE.MeshPhysicalMaterial({
    color,
    roughness: 0.12,
    metalness: 0.02,
    clearcoat: 1,
    clearcoatRoughness: 0.08,
  });
  disposables.push(mat);

  for (let r = 0; r < ribbons; r += 1) {
    const pts: THREE.Vector3[] = [];
    const steps = 14;
    const zShift = (r - (ribbons - 1) / 2) * 0.14;
    const phase = rand() * Math.PI * 2;
    for (let s = 0; s <= steps; s += 1) {
      const t = s / steps;
      const x = -0.3 + t * 0.6;
      const z = zShift + Math.sin(t * Math.PI * 2.2 + phase) * 0.095;
      const y = 0.11 + moundHeight(x, z, seed) + 0.011;
      pts.push(new THREE.Vector3(x, y, z));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const tube = new THREE.TubeGeometry(curve, 24, 0.014, 7, false);
    disposables.push(tube);
    const mesh = new THREE.Mesh(tube, mat);
    mesh.castShadow = true;
    group.add(mesh);
  }
}

/** What a pastry chef would lay on each tub: whole ingredients, glossy drizzles, and fresh accents. */
function garnishFor(group: THREE.Group, id: string, seed: number, disposables: Array<{ dispose(): void }>): void {
  const rand = mulberry32(seed + 19);
  const place = (
    geo: THREE.BufferGeometry,
    color: string,
    x: number,
    z: number,
    lift: number,
    rot: [number, number, number],
    rough = 0.42,
    clearcoat = 0.25,
  ) => {
    const mat = new THREE.MeshPhysicalMaterial({ color, roughness: rough, clearcoat, clearcoatRoughness: 0.2 });
    disposables.push(geo, mat);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, 0.11 + moundHeight(x, z, seed) + lift, z);
    mesh.rotation.set(...rot);
    mesh.castShadow = true;
    group.add(mesh);
  };
  const spread = (n: number, fn: (x: number, z: number, i: number) => void) => {
    for (let i = 0; i < n; i += 1) fn((rand() - 0.5) * 0.52, (rand() - 0.5) * 0.24 - 0.02, i);
  };
  if (id === 'pistacchio') {
    // Whole roasted pistachios + dense pistachio farofinha along the peak
    spread(7, (x, z) => {
      const g = new THREE.SphereGeometry(0.036, 12, 10);
      g.scale(1, 0.72, 1.45);
      place(g, rand() > 0.35 ? '#8aa145' : '#b7c474', x, z, 0.014, [rand() * 0.6, rand() * 6, rand() * 0.6], 0.48, 0.2);
    });
    spread(10, (x, z) => {
      const g = new THREE.DodecahedronGeometry(0.018 + rand() * 0.012, 0);
      place(g, rand() > 0.4 ? '#6e8433' : '#cbb678', x * 0.75, z * 0.75, 0.01, [rand() * 5, rand() * 5, 0], 0.65, 0.05);
    });
  } else if (id === 'nocciolotto') {
    addDrizzle(group, seed, '#5c3318', disposables, 2);
    spread(6, (x, z) => place(new THREE.SphereGeometry(0.04, 14, 12), '#8b572a', x, z, 0.024, [0, 0, 0], 0.28, 0.55));
  } else if (id === 'cioccolato' || id === 'stracciatella') {
    addDrizzle(group, seed, '#261008', disposables, 2);
    spread(5, (x, z) => {
      const g = new THREE.BoxGeometry(0.11, 0.012, 0.06);
      place(g, '#2b1309', x, z, 0.032, [0.9 + rand() * 0.5, rand() * 6, rand() * 0.8], 0.18, 0.85);
    });
  } else if (id === 'frutas-vermelhas') {
    addDrizzle(group, seed, '#7d0f2d', disposables, 2);
    spread(6, (x, z) => {
      const g = new THREE.SphereGeometry(0.04, 14, 12);
      place(g, rand() > 0.4 ? '#7c1130' : '#c9264d', x, z, 0.028, [0, 0, 0], 0.18, 0.9);
    });
    // Fresh mint leaf crown
    const leaf = new THREE.SphereGeometry(0.055, 10, 8);
    leaf.scale(1.3, 0.16, 0.65);
    place(leaf, '#3d7a38', 0.02, -0.02, 0.036, [0.2, 0.5, -0.2], 0.45, 0.25);
  } else if (id === 'cuca-doce-de-leite') {
    addDrizzle(group, seed, '#8f4c1a', disposables, 3);
    spread(9, (x, z) => {
      const g = new THREE.DodecahedronGeometry(0.024 + rand() * 0.016, 0);
      place(g, rand() > 0.5 ? '#e4bf7c' : '#c9934c', x, z, 0.016, [rand() * 5, rand() * 5, 0], 0.68, 0.05);
    });
  } else if (id === 'doppio-di-latte') {
    addDrizzle(group, seed, '#9c5822', disposables, 3);
  } else if (id === 'cocco-mango-cioccolato') {
    addDrizzle(group, seed, '#e9961d', disposables, 2);
    spread(5, (x, z) => {
      const g = new THREE.BoxGeometry(0.085, 0.01, 0.045);
      place(g, rand() > 0.45 ? '#fbf7ee' : '#35180c', x, z, 0.024, [0.5 + rand() * 0.6, rand() * 6, 0.3], 0.32, 0.4);
    });
  } else if (id === 'brigadeiro-limao-siciliano') {
    // Sicilian lemon zest curls + white chocolate pearls
    spread(7, (x, z) => {
      const g = new THREE.TorusGeometry(0.024, 0.006, 6, 12, Math.PI * 1.1);
      place(g, '#e5c624', x, z, 0.018, [rand() * 2, rand() * 6, rand() * 2], 0.35, 0.5);
    });
    spread(4, (x, z) => place(new THREE.SphereGeometry(0.028, 12, 10), '#fff6e0', x * 0.7, z * 0.7, 0.02, [0, 0, 0], 0.22, 0.75));
  } else if (id === 'baunilha') {
    const pod = new THREE.CylinderGeometry(0.011, 0.014, 0.36, 10);
    place(pod, '#2b1810', -0.02, 0, 0.025, [0.1, 0.35, Math.PI / 2 + 0.14], 0.32, 0.55);
  } else if (id === 'creme-de-la-crema') {
    addDrizzle(group, seed, '#c8892c', disposables, 2);
  } else if (id === 'milho-doro') {
    spread(8, (x, z) => {
      const g = new THREE.SphereGeometry(0.024, 10, 8);
      g.scale(1.15, 0.75, 0.9);
      place(g, '#eab826', x, z, 0.016, [rand(), rand() * 6, 0], 0.25, 0.7);
    });
  } else if (id === 'pina-colada') {
    addDrizzle(group, seed, '#e7b52b', disposables, 2);
    spread(4, (x, z) => {
      const g = new THREE.BoxGeometry(0.075, 0.014, 0.055);
      place(g, '#f3c63b', x, z, 0.024, [0.5, rand() * 6, 0.4], 0.24, 0.65);
    });
  } else if (id === 'fior-di-canella') {
    const g = new THREE.CylinderGeometry(0.015, 0.015, 0.34, 10);
    place(g, '#7a4421', -0.06, -0.02, 0.03, [0, 0, Math.PI / 2 + 0.22], 0.65, 0.1);
    const g2 = new THREE.CylinderGeometry(0.015, 0.015, 0.28, 10);
    place(g2, '#6a3a1b', 0.04, 0.05, 0.05, [0.2, 0.5, Math.PI / 2 - 0.15], 0.65, 0.1);
  }
}

