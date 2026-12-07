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
  return edge * (0.05 + hill * (0.25 + 0.11 * crest + 0.06 * peak) + ripple * hill);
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
    const ao = 1 - 0.28 * hollow;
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

/** What a pastry chef would lay on each tub: the whole ingredient, not just crumbs of it. */
function garnishFor(group: THREE.Group, id: string, seed: number, disposables: Array<{ dispose(): void }>): void {
  const rand = mulberry32(seed + 19);
  const place = (geo: THREE.BufferGeometry, color: string, x: number, z: number, lift: number, rot: [number, number, number], rough = 0.5) => {
    const mat = new THREE.MeshStandardMaterial({ color, roughness: rough });
    disposables.push(geo, mat);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, 0.11 + moundHeight(x, z, seed) + lift, z);
    mesh.rotation.set(...rot);
    mesh.castShadow = true;
    group.add(mesh);
  };
  const spread = (n: number, fn: (x: number, z: number, i: number) => void) => {
    for (let i = 0; i < n; i += 1) fn((rand() - 0.5) * 0.5, (rand() - 0.5) * 0.22 - 0.02, i);
  };
  if (id === 'pistacchio') {
    // whole shelled pistachios: pale green, a little paler at the tip
    spread(5, (x, z) => {
      const g = new THREE.SphereGeometry(0.036, 12, 10);
      g.scale(1, 0.7, 1.45);
      place(g, '#8fa24c', x, z, 0.012, [rand() * 0.6, rand() * 6, rand() * 0.6], 0.6);
    });
  } else if (id === 'nocciolotto') {
    spread(4, (x, z) => place(new THREE.SphereGeometry(0.04, 14, 12), '#8a5a30', x, z, 0.025, [0, 0, 0], 0.35));
  } else if (id === 'cioccolato' || id === 'stracciatella') {
    // chocolate shards standing in the heap
    spread(4, (x, z) => {
      const g = new THREE.BoxGeometry(0.1, 0.012, 0.055);
      place(g, '#2f170c', x, z, 0.03, [0.9 + rand() * 0.5, rand() * 6, rand() * 0.8], 0.28);
    });
  } else if (id === 'frutas-vermelhas') {
    // whole berries
    spread(5, (x, z) => {
      const g = new THREE.SphereGeometry(0.04, 14, 12);
      place(g, rand() > 0.4 ? '#8c1737' : '#c2284e', x, z, 0.03, [0, 0, 0], 0.3);
    });
  } else if (id === 'fior-di-canella') {
    const g = new THREE.CylinderGeometry(0.014, 0.014, 0.34, 10);
    place(g, '#7a4421', -0.06, -0.02, 0.03, [0, 0, Math.PI / 2 + 0.22], 0.7);
    const g2 = new THREE.CylinderGeometry(0.014, 0.014, 0.28, 10);
    place(g2, '#6a3a1b', 0.04, 0.05, 0.05, [0.2, 0.5, Math.PI / 2 - 0.15], 0.7);
  }
}

