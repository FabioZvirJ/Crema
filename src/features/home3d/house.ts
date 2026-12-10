import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { WORDMARK_PATH } from '@/components/visuals/BrandLogo';
import { getFlavorLook } from '@/features/lab/scene/flavorLook';
import { createGelatoMaterial } from '@/features/lab/scene/gelatoMaterial';
import { loadPbrTexture } from '@/features/lab/scene/pbrAssets';
import { createCounter, createGlassSweep } from '@/features/lab/scene/set/counter';
import { createLamps, createPothos } from '@/features/lab/scene/set/props';
import { createSweepTexture } from '@/features/lab/scene/set/textures';
import {
  createMonogramSealTexture,
  createSalonMuralTexture,
} from '@/features/lab/scene/set/brandTextures';
import { coneOnLedgeY, createVesselTrio } from '@/features/lab/scene/set/cone';
import { createSalonBackdrop, createVitrineLights } from '@/features/lab/scene/set/salon';
import {
  ROOM_BACK_Z,
  ROOM_H,
  ROOM_LAMPS,
  ROOM_W,
  createRoomFloorMaterial,
  createRoomPlaster,
} from '@/features/lab/scene/set/room';
import { LEDGE_Z, PALETTE, SERVE_SCALE } from '@/features/lab/scene/set/palette';
import { createTubRow, hasTubPhoto, type Tub } from '@/features/lab/scene/set/tubs';
import {
  createCrystalNormal,
  createGelatoSurface,
  createMoundTexture,
  createShadowTexture,
  hashString,
  mulberry32,
} from '@/features/lab/scene/textures';
import { COUNTER_Z } from './journey';
import { mergeStatic } from './mergeStatic';

/**
 * "A casa em miniatura": the Batel house as a model on a table. A terracotta facade with the
 * diamond relief, ochre awnings and arches, a cutaway room with the cacos floor, the vitrine and
 * the arch of the lab at the back. Soft shapes, matte "clay" materials, only the colours of the brand.
 *
 * `buildHouse` only builds objects; the scene (light, camera, loop) lives in BatelScene.
 */

// the room inside is the Lab's room (see set/room): the same size, walls, floor and lamps
export const FACADE_W = ROOM_W;
export const FACADE_H = ROOM_H;
export const WALL_T = 0.5;
export const BACK_Z = COUNTER_Z + ROOM_BACK_Z;
const SLAB = { w: 16.6, d: 14.5, z: -2.05 };

export interface HouseOptions {
  readonly flavorIds: ReadonlyArray<string>;
  readonly lowPower: boolean;
  /** Called when a texture that loads late (the cacos floor) is ready. */
  readonly onTexture: () => void;
}

export interface House {
  readonly root: THREE.Group;
  readonly tubs: ReadonlyArray<Tub>;
  /** Parts that follow the opening hours. */
  readonly open: {
    readonly bulbMaterials: ReadonlyArray<THREE.MeshStandardMaterial>;
    readonly lamps: ReadonlyArray<THREE.PointLight>;
    readonly sign: THREE.MeshStandardMaterial;
    readonly awnings: ReadonlyArray<THREE.Group>;
  };
  readonly steam: ReadonlyArray<THREE.Sprite>;
  /** Golden sunlight shaft slanting through the arched doorway onto the cacos floor. */
  readonly sunbeam: THREE.Mesh;
  /** Soft floating dust motes catching the salon light as you step inside. */
  readonly motes: THREE.Points;
  /** The band of light that runs along the vitrine's glass while the camera travels past it. */
  readonly sweep: THREE.Mesh | null;
  /** The photographed salon on the back wall (the Lab's own), which brightens at the end of the walk. */
  readonly labArch: THREE.MeshBasicMaterial;
  setBoard(lines: ReadonlyArray<string>): void;
  readonly disposables: Array<{ dispose(): void }>;
}

const stdMat = (color: string, roughness = 0.85, extra: THREE.MeshStandardMaterialParameters = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness, ...extra });

function archPath(target: THREE.Path, cx: number, bottom: number, w: number, h: number): void {
  const r = w / 2;
  target.moveTo(cx - r, bottom);
  target.lineTo(cx - r, bottom + h - r);
  target.absarc(cx, bottom + h - r, r, Math.PI, 0, true);
  target.lineTo(cx + r, bottom);
  target.lineTo(cx - r, bottom);
}

export function buildHouse(options: HouseOptions): House {
  const disposables: Array<{ dispose(): void }> = [];
  const own = <T extends { dispose(): void }>(item: T): T => {
    disposables.push(item);
    return item;
  };
  const root = new THREE.Group();
  const shadowed = <T extends THREE.Mesh>(m: T, receive = true): T => {
    m.castShadow = true;
    m.receiveShadow = receive;
    return m;
  };

  // ------------------------------------------------------------------ the table the model sits on
  // honed travertine stone & warm Venetian plaster shared with the interior salon, so the miniature
  // keeps its charming proportions while feeling crafted from real stone, clay, walnut and brass
  const travertineTex = own(loadPbrTexture('travertine_marble.jpg', 3.5, 3, options.onTexture));
  const plasterTex = own(loadPbrTexture('plaster_venetian.jpg', 2.4, 2.4, options.onTexture));
  const walnutTex = own(loadPbrTexture('walnut_wood.jpg', 1.4, 1.4, options.onTexture));

  const plinth = shadowed(
    new THREE.Mesh(
      own(new RoundedBoxGeometry(SLAB.w, 0.6, SLAB.d, 4, 0.06)),
      own(
        new THREE.MeshStandardMaterial({
          map: travertineTex,
          bumpMap: travertineTex,
          bumpScale: 0.035,
          color: '#e5dbc9',
          roughness: 0.78,
          metalness: 0.02,
        })
      )
    )
  );
  plinth.position.set(0, -0.3, SLAB.z);
  root.add(plinth);

  // the curb where the sidewalk meets the street
  const curb = shadowed(
    new THREE.Mesh(
      own(new RoundedBoxGeometry(SLAB.w - 0.2, 0.12, 0.34, 2, 0.04)),
      own(
        new THREE.MeshStandardMaterial({
          map: travertineTex,
          bumpMap: travertineTex,
          bumpScale: 0.04,
          color: '#b4aba0',
          roughness: 0.82,
        })
      )
    )
  );
  curb.position.set(0, 0.03, SLAB.z + SLAB.d / 2 - 0.27);
  root.add(curb);

  const paving = own(createPavingTexture());
  const sidewalk = new THREE.Mesh(
    own(new THREE.PlaneGeometry(SLAB.w - 0.2, 5.1)),
    own(new THREE.MeshStandardMaterial({ map: paving, bumpMap: paving, bumpScale: 1.2, roughness: 0.95 }))
  );
  sidewalk.rotation.x = -Math.PI / 2;
  sidewalk.position.set(0, 0.012, 2.6);
  sidewalk.receiveShadow = true;
  root.add(sidewalk);

  // ------------------------------------------------------------------ the facade
  // the mycelium panels: matte, fibrous, pressed in a diamond relief (a height map, not a drawing)
  const micelio = createMicelioTextures(1.12, 1.12);
  own(micelio.map);
  own(micelio.bump);
  const facadeMat = own(
    new THREE.MeshStandardMaterial({ map: micelio.map, bumpMap: micelio.bump, bumpScale: 3.2, roughness: 0.93 })
  );
  const reveal = own(stdMat(PALETTE.terracottaDark, 0.9));

  const wall = new THREE.Shape();
  wall.moveTo(-FACADE_W / 2, -0.8);
  wall.lineTo(FACADE_W / 2, -0.8);
  wall.lineTo(FACADE_W / 2, FACADE_H);
  wall.lineTo(-FACADE_W / 2, FACADE_H);
  wall.lineTo(-FACADE_W / 2, -0.8);
  const OPENINGS = [
    { x: 0, bottom: 0, w: 3.1, h: 4.1 }, // door
    { x: -4.3, bottom: 1.15, w: 2.3, h: 3.2 }, // windows
    { x: 4.3, bottom: 1.15, w: 2.3, h: 3.2 },
  ] as const;
  // the sill of the door sits above every floor (the table top at 0, the sidewalk, the room): a
  // surface shared with another one would flicker as the camera moves
  const SILL = 0.05;
  const holeBottom = (o: (typeof OPENINGS)[number]) => (o.bottom === 0 ? SILL : o.bottom);
  for (const o of OPENINGS) {
    const hole = new THREE.Path();
    archPath(hole, o.x, holeBottom(o), o.w, o.h - (holeBottom(o) - o.bottom));
    wall.holes.push(hole);
  }
  const facade = shadowed(
    new THREE.Mesh(own(new THREE.ExtrudeGeometry(wall, { depth: WALL_T, bevelEnabled: false, curveSegments: 24 })), [
      facadeMat,
      reveal,
    ])
  );
  facade.position.z = -WALL_T;
  root.add(facade);

  // ochre frames round every opening, and architectural glass + brushed brass mullions in side windows
  const ochre = own(
    new THREE.MeshStandardMaterial({
      map: plasterTex,
      bumpMap: plasterTex,
      bumpScale: 0.025,
      color: PALETTE.ochre,
      roughness: 0.62,
      metalness: 0.04,
    })
  );
  const windowGlass = own(
    new THREE.MeshPhysicalMaterial({
      color: '#fff6e8',
      roughness: 0.06,
      metalness: 0.05,
      transparent: true,
      opacity: 0.22,
      clearcoat: 1,
      clearcoatRoughness: 0.08,
      envMapIntensity: 1.4,
      depthWrite: false,
    })
  );
  const brass = own(stdMat('#cfa254', 0.28, { metalness: 0.78 }));
  for (const o of OPENINGS) {
    const frame = new THREE.Shape();
    archPath(frame, o.x, o.bottom - (o.bottom > 0 ? 0.16 : 0.5), o.w + 0.5, o.h + 0.5 + (o.bottom > 0 ? 0.16 : 0.5));
    const hole = new THREE.Path();
    archPath(hole, o.x, holeBottom(o), o.w, o.h - (holeBottom(o) - o.bottom));
    frame.holes.push(hole);
    const mesh = shadowed(
      new THREE.Mesh(own(new THREE.ExtrudeGeometry(frame, { depth: 0.2, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 2, curveSegments: 24 })), ochre)
    );
    root.add(mesh);

    if (o.bottom > 0) {
      const paneShape = new THREE.Shape();
      archPath(paneShape, o.x, o.bottom, o.w - 0.04, o.h - 0.04);
      const pane = new THREE.Mesh(own(new THREE.ShapeGeometry(paneShape, 24)), windowGlass);
      pane.position.z = -0.18;
      root.add(pane);

      const transom = new THREE.Mesh(own(new THREE.BoxGeometry(o.w - 0.06, 0.055, 0.06)), brass);
      transom.position.set(o.x, o.bottom + o.h - o.w / 2, -0.16);
      root.add(transom);
    }
  }

  // pilasters and the cornice
  const pilasterMat = own(
    new THREE.MeshStandardMaterial({
      map: plasterTex,
      bumpMap: plasterTex,
      bumpScale: 0.035,
      color: PALETTE.terracottaDark,
      roughness: 0.84,
    })
  );
  for (const x of [-6.2, 6.2]) {
    const pilaster = shadowed(new THREE.Mesh(own(new RoundedBoxGeometry(0.5, FACADE_H, 0.42, 3, 0.08)), pilasterMat));
    pilaster.position.set(x, FACADE_H / 2, 0.1);
    root.add(pilaster);
  }
  const cornice = shadowed(new THREE.Mesh(own(new RoundedBoxGeometry(FACADE_W + 0.5, 0.34, 1, 3, 0.12)), ochre));
  cornice.position.set(0, FACADE_H + 0.1, 0.1);
  root.add(cornice);

  // miniature brass & frosted-globe sconces flanking the doorway, echoing the salon's interior lighting
  const sconceGlobeMat = own(
    new THREE.MeshStandardMaterial({
      color: '#fff6e4',
      emissive: new THREE.Color('#ffda9e'),
      emissiveIntensity: 0.85,
      roughness: 0.32,
    })
  );
  const sconceBackGeo = own(new THREE.CylinderGeometry(0.09, 0.09, 0.04, 18));
  const sconceArmGeo = own(new THREE.CylinderGeometry(0.02, 0.02, 0.16, 10));
  const sconceGlobeGeo = own(new THREE.SphereGeometry(0.14, 18, 14));
  for (const sx of [-1.96, 1.96]) {
    const sconce = new THREE.Group();
    sconce.position.set(sx, 3.05, 0.02);
    const backplate = new THREE.Mesh(sconceBackGeo, brass);
    backplate.rotation.x = Math.PI / 2;
    const arm = new THREE.Mesh(sconceArmGeo, brass);
    arm.rotation.x = Math.PI / 2;
    arm.position.z = 0.09;
    const globe = new THREE.Mesh(sconceGlobeGeo, sconceGlobeMat);
    globe.position.set(0, 0.07, 0.18);
    sconce.add(backplate, arm, globe);
    root.add(sconce);
  }

  // the sign: the wordmark in cream, lit from within
  const signTex = own(createWordmarkTexture());
  const signMat = own(
    new THREE.MeshStandardMaterial({
      map: signTex,
      emissiveMap: signTex,
      emissive: new THREE.Color('#ffe9c4'),
      emissiveIntensity: 0.9,
      transparent: true,
      alphaTest: 0.35,
      roughness: 0.6,
    })
  );
  const sign = new THREE.Mesh(own(new THREE.PlaneGeometry(4.2, 4.2 * (41 / 200) * 1.25)), signMat);
  sign.position.set(0, 5.45, 0.012);
  root.add(sign);

  // ------------------------------------------------------------------ awnings
  const awningTex = own(createAwningTexture());
  const awningMat = own(
    new THREE.MeshStandardMaterial({
      map: awningTex,
      bumpMap: awningTex,
      bumpScale: 0.025,
      roughness: 0.88,
      side: THREE.DoubleSide,
      alphaTest: 0.5,
    })
  );
  const awnings: THREE.Group[] = [];
  for (const x of [-4.3, 4.3]) {
    const pivot = new THREE.Group();
    pivot.position.set(x, 4.78, 0.2);
    const geometry = own(new THREE.PlaneGeometry(3.1, 1.6, 24, 10));
    geometry.translate(0, -0.8, 0);
    // the canvas sags between its arms and ripples a little along the hem
    const pos = geometry.attributes.position!;
    for (let i = 0; i < pos.count; i += 1) {
      const x = pos.getX(i) / 1.55;
      const v = -pos.getY(i) / 1.6;
      const sag = 0.09 * Math.sin(Math.PI * v) * (1 - 0.6 * x * x) + 0.012 * Math.sin(x * 18) * v * v;
      pos.setZ(i, pos.getZ(i) + sag);
    }
    geometry.computeVertexNormals();
    const cloth = new THREE.Mesh(geometry, awningMat);
    cloth.castShadow = true;
    cloth.receiveShadow = true;
    pivot.add(cloth);
    pivot.rotation.x = -(Math.PI / 2 - 0.5);
    pivot.userData.rest = pivot.rotation.x;
    root.add(pivot);
    awnings.push(pivot);
  }

  // window boxes with pothos, trailing down the facade like in the Batel house
  const boxMat = own(stdMat(PALETTE.terracotta, 0.85));
  for (const side of [-1, 1]) {
    const sill = shadowed(new THREE.Mesh(own(new RoundedBoxGeometry(2.7, 0.14, 0.55, 2, 0.05)), ochre));
    sill.position.set(side * 4.3, 1.1, 0.28);
    root.add(sill);
    const box = shadowed(new THREE.Mesh(own(new RoundedBoxGeometry(2.3, 0.34, 0.32, 2, 0.06)), boxMat));
    box.position.set(side * 4.3, 1.34, 0.3);
    root.add(box);
    root.add(createPothos(side * 5.3, 1.17, 0.24, side));
  }

  // ------------------------------------------------------------------ the street: table, stools, cup, board
  const wood = own(
    new THREE.MeshStandardMaterial({
      map: walnutTex,
      bumpMap: walnutTex,
      bumpScale: 0.02,
      color: '#9b6b4c',
      roughness: 0.58,
      metalness: 0.04,
    })
  );
  const cream = own(
    new THREE.MeshStandardMaterial({
      map: travertineTex,
      bumpMap: travertineTex,
      bumpScale: 0.02,
      color: '#f5ece0',
      roughness: 0.62,
    })
  );
  const table = new THREE.Group();
  table.position.set(3.3, 0, 2.9);
  const top = shadowed(new THREE.Mesh(own(new THREE.CylinderGeometry(0.58, 0.58, 0.07, 36)), cream));
  top.position.y = 1.02;
  const pole = shadowed(new THREE.Mesh(own(new THREE.CylinderGeometry(0.045, 0.045, 1, 12)), wood));
  pole.position.y = 0.5;
  const foot = shadowed(new THREE.Mesh(own(new THREE.CylinderGeometry(0.34, 0.38, 0.05, 28)), wood));
  foot.position.y = 0.03;
  table.add(top, pole, foot);
  for (const [dx, dz] of [
    [-0.95, 0.15],
    [0.9, -0.2],
  ] as const) {
    const seat = shadowed(new THREE.Mesh(own(new THREE.CylinderGeometry(0.26, 0.24, 0.07, 28)), ochre));
    seat.position.set(dx, 0.66, dz);
    const stem = shadowed(new THREE.Mesh(own(new THREE.CylinderGeometry(0.035, 0.035, 0.64, 10)), wood));
    stem.position.set(dx, 0.32, dz);
    const stoolFoot = shadowed(new THREE.Mesh(own(new THREE.CylinderGeometry(0.22, 0.24, 0.04, 24)), wood));
    stoolFoot.position.set(dx, 0.02, dz);
    table.add(seat, stem, stoolFoot);
  }
  const saucer = shadowed(new THREE.Mesh(own(new THREE.CylinderGeometry(0.2, 0.17, 0.025, 28)), cream));
  saucer.position.set(0.1, 1.07, 0.05);
  const cup = shadowed(new THREE.Mesh(own(new THREE.CylinderGeometry(0.12, 0.09, 0.14, 24)), own(stdMat('#f9f1e3', 0.5))));
  cup.position.set(0.1, 1.16, 0.05);
  const coffee = new THREE.Mesh(own(new THREE.CircleGeometry(0.105, 24)), own(stdMat('#4a2a1a', 0.3)));
  coffee.rotation.x = -Math.PI / 2;
  coffee.position.set(0.1, 1.228, 0.05);
  table.add(saucer, cup, coffee);
  root.add(table);

  const steamTex = own(createSteamTexture());
  const steam: THREE.Sprite[] = [];
  for (let i = 0; i < 3; i += 1) {
    const sprite = new THREE.Sprite(
      own(new THREE.SpriteMaterial({ map: steamTex, transparent: true, depthWrite: false, opacity: 0 }))
    );
    sprite.position.set(3.4, 1.3, 2.95);
    sprite.userData.phase = i / 3;
    root.add(sprite);
    steam.push(sprite);
  }

  // the chalkboard
  const board = createBoard(own);
  board.group.position.set(-2.55, 0, 2.7);
  board.group.rotation.y = 0.18;
  root.add(board.group);

  // sculptural terracotta olive planter on the left pavement balancing the cafe table
  const planter = new THREE.Group();
  planter.position.set(-5.65, 0, 2.35);
  const potMat = own(
    new THREE.MeshStandardMaterial({
      map: plasterTex,
      bumpMap: plasterTex,
      bumpScale: 0.04,
      color: PALETTE.terracottaDark,
      roughness: 0.86,
    })
  );
  const pot = shadowed(new THREE.Mesh(own(new THREE.CylinderGeometry(0.42, 0.31, 0.72, 24)), potMat));
  pot.position.y = 0.36;
  const potRim = shadowed(new THREE.Mesh(own(new THREE.TorusGeometry(0.42, 0.045, 10, 28)), potMat));
  potRim.rotation.x = Math.PI / 2;
  potRim.position.y = 0.71;
  const soil = new THREE.Mesh(own(new THREE.CircleGeometry(0.38, 20)), own(stdMat('#4c3525', 0.96)));
  soil.rotation.x = -Math.PI / 2;
  soil.position.y = 0.69;
  const trunk = shadowed(new THREE.Mesh(own(new THREE.CylinderGeometry(0.04, 0.065, 1.35, 10)), wood));
  trunk.position.set(0, 1.28, 0);
  trunk.rotation.z = 0.06;
  planter.add(pot, potRim, soil, trunk);
  // a dark core gives the crown its volume; organic pointed olive leaves give a natural silhouette
  const core = own(stdMat('#3b4628', 0.94));
  const leafMat = own(new THREE.MeshStandardMaterial({ roughness: 0.68, metalness: 0.02, side: THREE.DoubleSide }));
  const leafShape = new THREE.Shape();
  leafShape.moveTo(0, -0.08);
  leafShape.quadraticCurveTo(0.036, -0.02, 0.026, 0.04);
  leafShape.quadraticCurveTo(0.01, 0.075, 0, 0.09);
  leafShape.quadraticCurveTo(-0.01, 0.075, -0.026, 0.04);
  leafShape.quadraticCurveTo(-0.036, -0.02, 0, -0.08);
  const leafGeo = own(new THREE.ShapeGeometry(leafShape, 3));
  const clusters: ReadonlyArray<readonly [number, number, number, number]> = [
    [0.02, 2.2, 0.04, 0.5],
    [-0.36, 1.98, 0.14, 0.36],
    [0.38, 2.04, -0.08, 0.38],
    [0.08, 2.56, -0.04, 0.34],
    [-0.18, 2.36, -0.24, 0.3],
  ];
  for (const [cx, cy, cz, r] of clusters) {
    const blob = new THREE.Mesh(own(new THREE.IcosahedronGeometry(r * 0.78, 2)), core);
    blob.position.set(cx, cy, cz);
    blob.castShadow = true;
    planter.add(blob);
  }
  const LEAVES = options.lowPower ? 420 : 900;
  const leaves = new THREE.InstancedMesh(leafGeo, leafMat, LEAVES);
  leaves.castShadow = true;
  leaves.receiveShadow = true;
  const rnd = mulberry32(77);
  const dummy = new THREE.Object3D();
  const tone = new THREE.Color();
  // olive leaves: dusty green on top, silver underneath
  const leafTones = ['#6f7d4c', '#7f8c5a', '#5f6c40', '#9aa27a', '#8a9568'] as const;
  for (let i = 0; i < LEAVES; i += 1) {
    const [cx, cy, cz, r] = clusters[Math.floor(rnd() * clusters.length)]!;
    // on the surface of the cluster, a little in or out
    const u = rnd() * 2 - 1;
    const t = rnd() * Math.PI * 2;
    const k = Math.sqrt(1 - u * u);
    const d = r * (0.82 + rnd() * 0.3);
    dummy.position.set(cx + k * Math.cos(t) * d, cy + u * d * 0.86, cz + k * Math.sin(t) * d);
    dummy.rotation.set(rnd() * Math.PI, rnd() * Math.PI, rnd() * Math.PI);
    dummy.scale.setScalar(0.75 + rnd() * 0.6);
    dummy.updateMatrix();
    leaves.setMatrixAt(i, dummy.matrix);
    leaves.setColorAt(i, tone.set(leafTones[Math.floor(rnd() * leafTones.length)]!));
  }
  planter.add(leaves);
  // two branches reaching into the crown
  for (const [rz, ry] of [
    [0.5, 0.3],
    [-0.45, -0.4],
  ] as const) {
    const branch = shadowed(new THREE.Mesh(own(new THREE.CylinderGeometry(0.018, 0.03, 0.6, 8)), wood));
    branch.position.set(Math.sin(rz) * -0.2, 1.95, 0);
    branch.rotation.set(0, ry, rz);
    planter.add(branch);
  }
  root.add(planter);

  // ------------------------------------------------------------------ the room, cut open from above
  const floor = new THREE.Mesh(
    own(new THREE.PlaneGeometry(FACADE_W, Math.abs(BACK_Z) + 0.3 - WALL_T)),
    createRoomFloorMaterial(disposables, options.onTexture)
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0.02, -WALL_T - (Math.abs(BACK_Z) + 0.3 - WALL_T) / 2);
  floor.receiveShadow = true;
  root.add(floor);

  const cream2 = createRoomPlaster(disposables, options.onTexture);
  const side = (x: number, outer: number) => {
    const mats = [0, 1, 2, 3, 4, 5].map((i) => (i === outer ? facadeMat : cream2));
    const m = shadowed(new THREE.Mesh(own(new THREE.BoxGeometry(0.3, FACADE_H, Math.abs(BACK_Z) + 0.3 - WALL_T)), mats));
    m.position.set(x, FACADE_H / 2, -WALL_T - (Math.abs(BACK_Z) + 0.3 - WALL_T) / 2);
    root.add(m);
  };
  side(-FACADE_W / 2 - 0.15 + 0.3, 1);
  side(FACADE_W / 2 + 0.15 - 0.3, 0);
  const back = shadowed(new THREE.Mesh(own(new THREE.BoxGeometry(FACADE_W, FACADE_H, 0.3)), cream2));
  back.position.set(0, FACADE_H / 2, BACK_Z - 0.15);
  root.add(back);

  // the photographed salon on the back wall: the same photo, handled the same way, as in the Lab
  const backdrop = createSalonBackdrop(FACADE_W - 0.56, FACADE_H - 0.14, disposables, options.onTexture);
  backdrop.mesh.position.set(0, FACADE_H / 2, BACK_Z + 0.03);
  root.add(backdrop.mesh);
  const labArch = backdrop.material;

  // real Batel salon wall mural on the left interior plaster wall (visible during the walkthrough)
  const muralTex = own(createSalonMuralTexture());
  const mural = new THREE.Mesh(
    own(new THREE.PlaneGeometry(5.6, 2.8)),
    own(new THREE.MeshStandardMaterial({ map: muralTex, roughness: 0.88 }))
  );
  mural.rotation.y = Math.PI / 2;
  mural.position.set(-FACADE_W / 2 + 0.32, 3.25, -4.3);
  mural.receiveShadow = true;
  root.add(mural);

  // matching Crema Lab CL medallion on the right interior wall for architectural balance
  const wallSeal = new THREE.Mesh(
    own(new THREE.CircleGeometry(0.68, 44)),
    own(
      new THREE.MeshStandardMaterial({
        map: own(createMonogramSealTexture()),
        transparent: true,
        roughness: 0.4,
        metalness: 0.18,
      })
    )
  );
  wallSeal.rotation.y = -Math.PI / 2;
  wallSeal.position.set(FACADE_W / 2 - 0.32, 3.45, -4.3);
  root.add(wallSeal);

  // a wooden beam across the room, where the lamps hang from
  const beam = shadowed(new THREE.Mesh(own(new RoundedBoxGeometry(FACADE_W - 0.3, 0.26, 0.4, 2, 0.06)), wood));
  beam.position.set(0, FACADE_H - 0.1, COUNTER_Z - 0.2);
  root.add(beam);
  const lamps = createLamps({ ...ROOM_LAMPS, xs: [...ROOM_LAMPS.xs], z: COUNTER_Z + ROOM_LAMPS.z });
  root.add(lamps);
  const bulbMaterials: THREE.MeshStandardMaterial[] = [];
  const lampLights: THREE.PointLight[] = [];
  lamps.traverse((o) => {
    if (o.userData.lampPart === 'bulb') bulbMaterials.push((o as THREE.Mesh).material as THREE.MeshStandardMaterial);
    if (o.userData.lampPart === 'light') lampLights.push(o as THREE.PointLight);
  });
  // one material is shared by the three bulbs: give each its own, so they can come on one by one
  const bulbs: THREE.MeshStandardMaterial[] = [];
  let lampIndex = 0;
  lamps.traverse((o) => {
    if (o.userData.lampPart === 'bulb') {
      const mesh = o as THREE.Mesh;
      const copy = (mesh.material as THREE.MeshStandardMaterial).clone();
      mesh.material = copy;
      own(copy);
      bulbs[lampIndex++] = copy;
    }
  });

  // ------------------------------------------------------------------ the counter and the tubs
  const inner = new THREE.Group();
  inner.position.z = COUNTER_Z;
  root.add(inner);
  // the camera walks up to the glass here: a softer reflection, so it never fogs the gelato
  const counter = createCounter(disposables, 0.3);
  inner.add(counter);
  const sweep = createGlassSweep(counter, own(createSweepTexture()));

  const surface = createGelatoSurface();
  own(surface.normal);
  own(surface.roughness);
  const crystal = own(createCrystalNormal());
  const mounds = new Map<string, THREE.Material>();
  const ids = options.lowPower ? options.flavorIds.slice(0, 7) : options.flavorIds;
  const row = createTubRow({
    flavorIds: ids,
    // the home's vitrine is all photographs: a flavor still without its photo waits under a closed
    // steel lid instead of standing out as the one modelled tub (the Lab still serves it)
    unavailableIds: ids.filter((id) => !hasTubPhoto(id)),
    disposables,
    onTexture: options.onTexture,
    moundMaterial: (id) => {
      let m = mounds.get(id);
      if (!m) {
        const look = getFlavorLook(id);
        const map = own(createMoundTexture(look, hashString(id), options.onTexture));
        const material = createGelatoMaterial(look, map, surface, crystal);
        material.vertexColors = true;
        own(material);
        m = material;
        mounds.set(id, m);
      }
      return m;
    },
  });
  // the strip lights inside the glass canopy, the same as in the Lab's vitrine
  inner.add(createVitrineLights());
  // the three ways to take it (cup, cone, pistachio cone) waiting on the left of the ledge, as in
  // the Lab, where the guest chooses one of them first
  const trio = createVesselTrio(disposables, options.onTexture);
  // smaller than the Lab's: here they are a promise beside the jars, not the subject of the frame
  const coneScale = SERVE_SCALE;
  trio.group.scale.setScalar(coneScale);
  trio.group.position.set(-2.55, coneOnLedgeY(coneScale), LEDGE_Z);
  inner.add(trio.group);
  inner.add(row.group);
  inner.updateMatrixWorld(true);
  // the tubs measured their own surface before the counter had moved: move them with it
  const tubs = row.tubs.map((t) => ({ ...t, top: t.top.clone().add(new THREE.Vector3(0, 0, COUNTER_Z)) }));

  // Soft studio tabletop contact halo under the plinth (avoids harsh rectangular shadow clipping on cream)
  const shade = new THREE.Mesh(
    own(new THREE.PlaneGeometry(SLAB.w + 8.5, SLAB.d + 7.5)),
    own(new THREE.MeshBasicMaterial({ map: own(createShadowTexture()), transparent: true, depthWrite: false, opacity: 0.42 }))
  );
  shade.rotation.x = -Math.PI / 2;
  shade.position.set(0, -0.62, SLAB.z);
  shade.renderOrder = -1;
  root.add(shade);

  const tableShadow = new THREE.Mesh(
    own(new THREE.PlaneGeometry(SLAB.w + 14, SLAB.d + 14)),
    own(new THREE.ShadowMaterial({ opacity: 0.045 }))
  );
  tableShadow.rotation.x = -Math.PI / 2;
  tableShadow.position.set(0, -0.605, SLAB.z);
  tableShadow.receiveShadow = true;
  root.add(tableShadow);

  // warm diagonal sunbeam slanting through the doorway arch onto the cacos floor
  const beamTex = own(createSunbeamTexture());
  const sunbeam = new THREE.Mesh(
    own(new THREE.PlaneGeometry(3.2, 5.8)),
    own(
      new THREE.MeshBasicMaterial({
        map: beamTex,
        color: '#ffe5b4',
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      })
    )
  );
  sunbeam.position.set(0.35, 2.0, -1.7);
  sunbeam.rotation.set(-0.62, 0.22, -0.18);
  root.add(sunbeam);

  // gentle golden dust motes floating inside the salon air
  const moteCount = options.lowPower ? 20 : 42;
  const motePositions = new Float32Array(moteCount * 3);
  const moteRand = mulberry32(91);
  for (let i = 0; i < moteCount; i += 1) {
    motePositions[i * 3] = (moteRand() - 0.5) * 7.6;
    motePositions[i * 3 + 1] = 0.9 + moteRand() * 3.7;
    motePositions[i * 3 + 2] = -5.0 + moteRand() * 4.8;
  }
  const moteGeo = own(new THREE.BufferGeometry());
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePositions, 3));
  const motes = new THREE.Points(
    moteGeo,
    own(
      new THREE.PointsMaterial({
        map: own(createMoteTexture()),
        color: '#ffdfaa',
        size: 0.11,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    )
  );
  root.add(motes);

  // bake what never moves: fewer draw calls (the awnings, lamps, glass, sunbeam and motes stay apart)
  const apart = [lamps, ...awnings, sunbeam, motes, tableShadow, ...(sweep ? [sweep] : [])];
  for (const geometry of mergeStatic(root, apart)) own(geometry);

  return {
    root,
    tubs,
    open: { bulbMaterials: bulbs, lamps: lampLights, sign: signMat, awnings },
    steam,
    sunbeam,
    motes,
    sweep,
    labArch: labArch!,
    setBoard: board.setText,
    disposables,
  };
}

function createSunbeamTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  const g = ctx.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0, 'rgba(255, 236, 198, 0.0)');
  g.addColorStop(0.22, 'rgba(255, 236, 198, 0.34)');
  g.addColorStop(0.68, 'rgba(255, 224, 174, 0.14)');
  g.addColorStop(1, 'rgba(255, 224, 174, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 512);
  // soften left/right edges so the beam never reads as a hard quad
  ctx.globalCompositeOperation = 'destination-in';
  const h = ctx.createLinearGradient(0, 0, 256, 0);
  h.addColorStop(0, 'rgba(0,0,0,0)');
  h.addColorStop(0.28, 'rgba(0,0,0,1)');
  h.addColorStop(0.72, 'rgba(0,0,0,1)');
  h.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = h;
  ctx.fillRect(0, 0, 256, 512);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createMoteTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255, 246, 224, 1)');
  g.addColorStop(0.45, 'rgba(255, 230, 185, 0.45)');
  g.addColorStop(1, 'rgba(255, 230, 185, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// ====================================================================== textures

/**
 * The mycelium panels of the Batel facade: matte terracotta with a fibrous grain, pressed in a
 * diamond relief like a cone. The colour carries only the grain and the shade in the grooves; the
 * relief itself is a height map, so the sun rakes it as it moves.
 */
function createMicelioTextures(repeatX: number, repeatY: number): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const size = 256;
  const color = document.createElement('canvas');
  const height = document.createElement('canvas');
  color.width = color.height = height.width = height.height = size;
  const cctx = color.getContext('2d')!;
  const hctx = height.getContext('2d')!;
  const cimg = cctx.createImageData(size, size);
  const himg = hctx.createImageData(size, size);
  const rand = mulberry32(5);
  // a coarse noise field, tiled, for the mottling of a grown material
  const G = 16;
  const grid = Array.from({ length: G * G }, () => rand());
  const mottle = (x: number, y: number) => {
    const gx = (x / size) * G;
    const gy = (y / size) * G;
    const x0 = Math.floor(gx) % G;
    const y0 = Math.floor(gy) % G;
    const x1 = (x0 + 1) % G;
    const y1 = (y0 + 1) % G;
    const fx = gx - Math.floor(gx);
    const fy = gy - Math.floor(gy);
    const a = grid[y0 * G + x0]! * (1 - fx) + grid[y0 * G + x1]! * fx;
    const b = grid[y1 * G + x0]! * (1 - fx) + grid[y1 * G + x1]! * fx;
    return a * (1 - fy) + b * fy;
  };
  const base = new THREE.Color('#bd5a3d');
  const groove = 7;
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const u = (x + y) % size;
      const v = (x - y + size) % size;
      const d = Math.min(Math.min(u, size - u), Math.min(v, size - v)) / Math.SQRT2;
      // the panel rises out of the groove and swells a little towards its middle
      const edge = Math.min(1, d / groove);
      const rise = edge * edge * (3 - 2 * edge);
      const swell = Math.min(1, d / (size / 2 / Math.SQRT2));
      const grain = rand();
      const m = mottle(x, y);
      const h = 0.55 * rise + 0.25 * swell + 0.12 * grain + 0.08 * m;
      const i = (y * size + x) * 4;
      himg.data[i] = himg.data[i + 1] = himg.data[i + 2] = Math.round(h * 255);
      himg.data[i + 3] = 255;
      // shade in the groove, a fibrous speckle, and a slow mottle
      const shade = (0.8 + 0.2 * rise) * (0.93 + 0.1 * m) * (0.95 + 0.08 * grain);
      cimg.data[i] = Math.min(255, base.r * 255 * shade * (1.02 + 0.04 * m));
      cimg.data[i + 1] = Math.min(255, base.g * 255 * shade);
      cimg.data[i + 2] = Math.min(255, base.b * 255 * shade * (0.98 - 0.04 * m));
      cimg.data[i + 3] = 255;
    }
  }
  cctx.putImageData(cimg, 0, 0);
  hctx.putImageData(himg, 0, 0);
  const wrap = (tex: THREE.CanvasTexture) => {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    tex.anisotropy = 8;
    return tex;
  };
  const map = wrap(new THREE.CanvasTexture(color));
  map.colorSpace = THREE.SRGBColorSpace;
  return { map, bump: wrap(new THREE.CanvasTexture(height)) };
}

/** Little cream-and-sand pavers, like the Batel sidewalk. */
function createPavingTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#b8a98f';
  ctx.fillRect(0, 0, size, size);
  const rand = mulberry32(31);
  const n = 8;
  const cell = size / n;
  const tones = ['#eadfc9', '#e4d6bd', '#efe5d2', '#dccfb4', '#e8dcc4'];
  for (let j = 0; j < n; j += 1) {
    for (let i = 0; i < n; i += 1) {
      const off = j % 2 === 0 ? 0 : cell / 2;
      ctx.fillStyle = tones[Math.floor(rand() * tones.length)]!;
      const x = i * cell + off;
      ctx.beginPath();
      ctx.roundRect(x + 3, j * cell + 3, cell - 6, cell - 6, 8);
      ctx.fill();
      if (x + cell > size) {
        ctx.beginPath();
        ctx.roundRect(x - size + 3, j * cell + 3, cell - 6, cell - 6, 8);
        ctx.fill();
      }
    }
  }
  // worn stone: a speckle of grit and a few darker, older pavers
  for (let k = 0; k < 2600; k += 1) {
    ctx.fillStyle = rand() < 0.5 ? 'rgba(90,70,50,0.12)' : 'rgba(255,250,240,0.14)';
    ctx.fillRect(rand() * size, rand() * size, 1 + rand() * 1.5, 1 + rand() * 1.5);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 2.5);
  tex.anisotropy = 8;
  return tex;
}

/** The wordmark of the house, cream on a clear background. */
function createWordmarkTexture(): THREE.CanvasTexture {
  const W = 1024;
  const H = Math.round(W * (41 / 200) * 1.25);
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  const scale = W / 200;
  ctx.translate(0, (H - 41 * scale) / 2);
  ctx.scale(scale, scale);
  ctx.fillStyle = '#f8ecd9';
  ctx.fill(new Path2D(WORDMARK_PATH), 'evenodd');
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/** Striped woven ochre-and-cream Batel awnings with stitched seams and subtle fabric folds. */
function createAwningTexture(): THREE.CanvasTexture {
  const W = 512;
  const H = 256;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  // Classic gelateria woven canvas stripes (warm ochre & sun-washed butter cream)
  const stripes = 11;
  const sw = W / stripes;
  for (let i = 0; i < stripes; i += 1) {
    ctx.fillStyle = i % 2 === 0 ? '#e3b242' : '#f4e3b8';
    ctx.fillRect(i * sw, 0, sw + 0.5, H);
    // delicate stitched seam line between stripes
    ctx.fillStyle = 'rgba(130, 82, 22, 0.14)';
    ctx.fillRect(i * sw, 0, 1.5, H);
  }

  // Fine woven canvas threads both ways
  const rand = mulberry32(12);
  for (let y = 0; y < H; y += 2) {
    ctx.fillStyle = `rgba(120,70,10,${0.025 + rand() * 0.045})`;
    ctx.fillRect(0, y, W, 1);
  }
  for (let x = 0; x < W; x += 2) {
    ctx.fillStyle = `rgba(255,245,220,${0.02 + rand() * 0.04})`;
    ctx.fillRect(x, 0, 1, H);
  }

  // Stitched valance hem band along the bottom edge
  ctx.fillStyle = 'rgba(138, 82, 18, 0.24)';
  ctx.fillRect(0, H - 46, W, 3);
  ctx.fillStyle = 'rgba(255, 248, 225, 0.35)';
  ctx.fillRect(0, H - 43, W, 1.5);

  // Soft architectural shade under the top mounting rail & gentle bottom drop
  const fold = ctx.createLinearGradient(0, 0, 0, H);
  fold.addColorStop(0, 'rgba(72,36,10,0.3)');
  fold.addColorStop(0.32, 'rgba(72,36,10,0)');
  fold.addColorStop(0.84, 'rgba(72,36,10,0.04)');
  fold.addColorStop(1, 'rgba(72,36,10,0.16)');
  ctx.globalCompositeOperation = 'source-atop';
  ctx.fillStyle = fold;
  ctx.fillRect(0, 0, W, H);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function createSteamTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  g.addColorStop(0, 'rgba(255,250,240,0.85)');
  g.addColorStop(1, 'rgba(255,250,240,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** The A-frame chalkboard on the sidewalk, chalked with what the house makes. */
function createBoard(own: <T extends { dispose(): void }>(item: T) => T): {
  group: THREE.Group;
  setText: (lines: ReadonlyArray<string>) => void;
} {
  const W = 256;
  const H = 360;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const tex = own(new THREE.CanvasTexture(canvas));
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  let current: ReadonlyArray<string> = ['gelato', 'feito na casa', 'café · lab'];

  const draw = () => {
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#2b211d';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = 'rgba(248,236,217,0.5)';
    ctx.lineWidth = 3;
    ctx.strokeRect(14, 14, W - 28, H - 28);
    ctx.fillStyle = '#f8ecd9';
    ctx.textAlign = 'center';
    const sizes = [40, 30, 22];
    current.slice(0, 3).forEach((line, i) => {
      ctx.font = `${i === 0 ? 600 : 500} ${sizes[i]}px "Caveat Variable", Caveat, cursive`;
      ctx.fillText(line, W / 2, 96 + i * 78, W - 50);
    });
    ctx.fillStyle = '#e0a93e';
    ctx.fillRect(W / 2 - 30, 80 + 2 * 78 + 22, 60, 3);
    tex.needsUpdate = true;
  };
  draw();
  void document.fonts?.load('40px "Caveat Variable"').then(draw).catch(() => undefined);

  const group = new THREE.Group();
  const frameMat = own(stdMat('#8d5a3a', 0.8));
  const faceMat = own(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9 }));
  const slab = new THREE.Mesh(own(new RoundedBoxGeometry(0.9, 1.25, 0.06, 2, 0.02)), [frameMat, frameMat, frameMat, frameMat, faceMat, frameMat]);
  slab.castShadow = true;
  slab.position.set(0, 0.64, 0.12);
  slab.rotation.x = -0.2;
  const leg = new THREE.Mesh(own(new RoundedBoxGeometry(0.86, 1.2, 0.05, 2, 0.02)), frameMat);
  leg.castShadow = true;
  leg.position.set(0, 0.62, -0.18);
  leg.rotation.x = 0.2;
  group.add(slab, leg);
  return {
    group,
    setText: (lines) => {
      current = lines;
      draw();
    },
  };
}
