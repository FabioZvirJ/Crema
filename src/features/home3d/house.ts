import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { WORDMARK_PATH } from '@/components/visuals/BrandLogo';
import { getFlavorLook } from '@/features/lab/scene/flavorLook';
import { createGelatoMaterial } from '@/features/lab/scene/gelatoMaterial';
import { buildConeGeometry } from '@/features/lab/scene/geometry';
import { createCounter, createGlassSweep } from '@/features/lab/scene/set/counter';
import { PALETTE } from '@/features/lab/scene/set/palette';
import { createEspressoBar, createKitchen, createLamps, createPothos, createWallSconce } from '@/features/lab/scene/set/props';
import { createFacadeTexture, createSweepTexture } from '@/features/lab/scene/set/textures';
import {
  createMonogramSealTexture,
  createNicheBackdropTexture,
  createSalonMuralTexture,
} from '@/features/lab/scene/set/brandTextures';
import { loadPbrTexture } from '@/features/lab/scene/pbrAssets';
import { createTubRow, type Tub } from '@/features/lab/scene/set/tubs';
import {
  createCrystalNormal,
  createGelatoSurface,
  createScoopTexture,
  createShadowTexture,
  createWaffleTextures,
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

export const FACADE_W = 13;
export const FACADE_H = 6.6;
export const WALL_T = 0.5;
export const BACK_Z = COUNTER_Z - 3.2;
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
  /** The lit arch of the lab on the back wall, which brightens at the end of the walk. */
  readonly labArch: THREE.MeshStandardMaterial;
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

/** Maps a ShapeGeometry's world-space UVs into [0, 1] across the arch bounds. */
function normalizeShapeUVs(geo: THREE.ShapeGeometry, minX: number, minY: number, w: number, h: number): void {
  const uv = geo.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i += 1) {
    uv.setXY(i, (uv.getX(i) - minX) / w, (uv.getY(i) - minY) / h);
  }
  uv.needsUpdate = true;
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
  const plinth = shadowed(
    new THREE.Mesh(
      own(new RoundedBoxGeometry(SLAB.w, 0.6, SLAB.d, 4, 0.14)),
      own(stdMat('#e8dcc5', 0.9))
    )
  );
  plinth.position.set(0, -0.3, SLAB.z);
  root.add(plinth);

  const paving = own(createPavingTexture());
  const sidewalk = new THREE.Mesh(
    own(new THREE.PlaneGeometry(SLAB.w - 0.2, 5.1)),
    own(new THREE.MeshStandardMaterial({ map: paving, roughness: 0.95 }))
  );
  sidewalk.rotation.x = -Math.PI / 2;
  sidewalk.position.set(0, 0.012, 2.6);
  sidewalk.receiveShadow = true;
  root.add(sidewalk);

  // ------------------------------------------------------------------ the facade
  const facadeTex = own(createFacadeTexture(1.12, 1.12));
  const facadeMat = own(
    new THREE.MeshStandardMaterial({ map: facadeTex, bumpMap: facadeTex, bumpScale: 1.6, roughness: 0.85 })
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

  // ochre frames round every opening, and subtle architectural glass + brass mullions in side windows
  const ochre = own(stdMat(PALETTE.ochre, 0.55, { metalness: 0.05 }));
  const windowGlass = own(
    new THREE.MeshPhysicalMaterial({
      color: '#fff8ec',
      roughness: 0.08,
      metalness: 0.02,
      transparent: true,
      opacity: 0.16,
      clearcoat: 1,
      clearcoatRoughness: 0.12,
      depthWrite: false,
    })
  );
  const brass = own(stdMat('#c89c4d', 0.35, { metalness: 0.55 }));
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
  const pilasterMat = own(stdMat(PALETTE.terracottaDark, 0.85));
  for (const x of [-6.2, 6.2]) {
    const pilaster = shadowed(new THREE.Mesh(own(new RoundedBoxGeometry(0.5, FACADE_H, 0.42, 3, 0.08)), pilasterMat));
    pilaster.position.set(x, FACADE_H / 2, 0.1);
    root.add(pilaster);
  }
  const cornice = shadowed(new THREE.Mesh(own(new RoundedBoxGeometry(FACADE_W + 0.5, 0.34, 1, 3, 0.12)), ochre));
  cornice.position.set(0, FACADE_H + 0.1, 0.1);
  root.add(cornice);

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
    new THREE.MeshStandardMaterial({ map: awningTex, roughness: 0.8, side: THREE.DoubleSide, alphaTest: 0.5 })
  );
  const awnings: THREE.Group[] = [];
  for (const x of [-4.3, 4.3]) {
    const pivot = new THREE.Group();
    pivot.position.set(x, 4.78, 0.2);
    const geometry = own(new THREE.PlaneGeometry(3.1, 1.6));
    geometry.translate(0, -0.8, 0);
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
  const wood = own(stdMat('#8d5a3a', 0.8));
  const cream = own(stdMat('#f4ead8', 0.7));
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
  const potMat = own(stdMat(PALETTE.terracottaDark, 0.86));
  const pot = shadowed(new THREE.Mesh(own(new THREE.CylinderGeometry(0.42, 0.31, 0.72, 24)), potMat));
  pot.position.y = 0.36;
  const potRim = shadowed(new THREE.Mesh(own(new THREE.TorusGeometry(0.42, 0.045, 10, 28)), potMat));
  potRim.rotation.x = Math.PI / 2;
  potRim.position.y = 0.71;
  const soil = new THREE.Mesh(own(new THREE.CircleGeometry(0.38, 20)), own(stdMat('#553b29', 0.96)));
  soil.rotation.x = -Math.PI / 2;
  soil.position.y = 0.69;
  const trunk = shadowed(new THREE.Mesh(own(new THREE.CylinderGeometry(0.04, 0.065, 1.35, 10)), wood));
  trunk.position.set(0, 1.28, 0);
  trunk.rotation.z = 0.06;
  planter.add(pot, potRim, soil, trunk);
  const oliveTones = ['#788856', '#8d9b6b', '#627347'] as const;
  const oliveMats = oliveTones.map((c) => own(stdMat(c, 0.88)));
  const canopySpecs: ReadonlyArray<readonly [number, number, number, number, number]> = [
    [0.02, 2.18, 0.04, 0.52, 0],
    [-0.32, 1.98, 0.16, 0.38, 1],
    [0.34, 2.02, -0.1, 0.4, 2],
    [0.08, 2.52, -0.05, 0.34, 1],
    [-0.16, 2.32, -0.22, 0.32, 2],
  ];
  for (const [cx, cy, cz, r, matIdx] of canopySpecs) {
    const puff = shadowed(new THREE.Mesh(own(new THREE.IcosahedronGeometry(r, 2)), oliveMats[matIdx]!));
    puff.position.set(cx, cy, cz);
    puff.scale.set(1.06, 0.86, 1.02);
    planter.add(puff);
  }
  root.add(planter);

  // ------------------------------------------------------------------ the room, cut open from above
  const floorTex = own(createCacosFloor(options.onTexture));
  const floor = new THREE.Mesh(
    own(new THREE.PlaneGeometry(FACADE_W, Math.abs(BACK_Z) + 0.3 - WALL_T)),
    own(new THREE.MeshStandardMaterial({ map: floorTex, color: '#e8ddcc', roughness: 0.5 }))
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0.02, -WALL_T - (Math.abs(BACK_Z) + 0.3 - WALL_T) / 2);
  floor.receiveShadow = true;
  root.add(floor);

  const plasterTex = own(loadPbrTexture('plaster_venetian.jpg', 2.2, 1.4, options.onTexture));
  const cream2 = own(
    new THREE.MeshStandardMaterial({
      map: plasterTex,
      bumpMap: plasterTex,
      bumpScale: 0.015,
      color: '#fbf4ea',
      roughness: 0.9,
    })
  );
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

  const wainscot = new THREE.Mesh(own(new THREE.PlaneGeometry(FACADE_W - 0.6, 1.3)), own(stdMat('#ffffff', 0.8, { map: own(createFacadeTexture(8, 1)) })));
  wainscot.position.set(0, 0.65, BACK_Z + 0.01);
  root.add(wainscot);

  // dark walnut chair rail crowning the terracotta wainscot (photographic walnut PBR map)
  const walnutTex = own(loadPbrTexture('walnut_wood.jpg', 3.5, 1, options.onTexture));
  const walnutMat = own(
    new THREE.MeshStandardMaterial({
      map: walnutTex,
      bumpMap: walnutTex,
      bumpScale: 0.012,
      color: '#9e785e',
      roughness: 0.42,
      metalness: 0.06,
    })
  );
  const brassMat = own(stdMat('#d4a24c', 0.22, { metalness: 0.88 }));
  const chairRail = shadowed(new THREE.Mesh(own(new THREE.BoxGeometry(FACADE_W - 0.6, 0.09, 0.1)), walnutMat));
  chairRail.position.set(0, 1.32, BACK_Z + 0.05);
  root.add(chairRail);

  let labArch: THREE.MeshStandardMaterial | null = null;
  const centerNicheTex = own(loadPbrTexture('zellige_cream.jpg', 1.6, 2.2, options.onTexture));
  const sideNicheTex = own(createNicheBackdropTexture(false));

  // dark walnut crown molding across the top of the back wall
  const crownMolding = shadowed(new THREE.Mesh(own(new THREE.BoxGeometry(FACADE_W - 0.5, 0.16, 0.22)), walnutMat));
  crownMolding.position.set(0, FACADE_H - 0.12, BACK_Z + 0.08);
  root.add(crownMolding);

  // vaulted 3D niches on the back wall: extruded ochre moldings + glazed photographic zellige center & travertine side niches
  for (const [x, w, h] of [
    [0, 3.4, 4.9],
    [-4.4, 2.4, 3.9],
    [4.4, 2.4, 3.9],
  ] as const) {
    const doorway = x === 0;
    const outlineShape = new THREE.Shape();
    archPath(outlineShape, x, 1.3, w + 0.28, h + 0.14);
    const hole = new THREE.Path();
    archPath(hole, x, 1.3, w, h);
    outlineShape.holes.push(hole);
    const frameGeo = own(
      new THREE.ExtrudeGeometry(outlineShape, {
        depth: 0.22,
        bevelEnabled: true,
        bevelThickness: 0.024,
        bevelSize: 0.022,
        bevelSegments: 2,
        curveSegments: 28,
      })
    );
    const outline = shadowed(new THREE.Mesh(frameGeo, ochre));
    outline.position.z = BACK_Z + 0.01;

    const nicheShape = new THREE.Shape();
    archPath(nicheShape, x, 1.3, w, h);
    const nicheGeo = own(new THREE.ShapeGeometry(nicheShape, 32));
    normalizeShapeUVs(nicheGeo, x - w / 2, 1.3, w, h);
    const niche = new THREE.Mesh(
      nicheGeo,
      own(
        new THREE.MeshStandardMaterial({
          map: doorway ? centerNicheTex : sideNicheTex,
          bumpMap: doorway ? centerNicheTex : undefined,
          bumpScale: doorway ? 0.018 : 0,
          color: '#ffffff',
          emissive: doorway ? '#ffd69a' : '#f2d9b2',
          emissiveIntensity: doorway ? 0.14 : 0.06,
          roughness: doorway ? 0.24 : 0.86,
          metalness: doorway ? 0.08 : 0,
        })
      )
    );
    niche.position.z = BACK_Z + 0.025;
    niche.receiveShadow = true;
    if (doorway) labArch = niche.material as THREE.MeshStandardMaterial;
    root.add(outline, niche);
  }
  root.add(createKitchen(BACK_Z));

  // sculpted 3D fluted travertine pilasters + warm brass globe wall sconces flanking the central arch
  const travertineTex = own(loadPbrTexture('travertine_marble.jpg', 0.6, 3.2, options.onTexture));
  const interiorPilasterMat = own(
    new THREE.MeshStandardMaterial({
      map: travertineTex,
      bumpMap: travertineTex,
      bumpScale: 0.014,
      color: '#f5ebdc',
      roughness: 0.42,
      metalness: 0.04,
    })
  );
  const fluteMat = own(stdMat('#d8c8b2', 0.62));
  const fluteGeo = own(new THREE.CylinderGeometry(0.022, 0.022, 4.5, 10));
  for (const px of [-2.45, 2.45]) {
    const shaft = shadowed(new THREE.Mesh(own(new THREE.BoxGeometry(0.46, 4.95, 0.18)), interiorPilasterMat));
    shaft.position.set(px, 3.82, BACK_Z + 0.09);
    // 4 sculpted architectural flutes carved down the front face of each travertine pilaster
    for (const fx of [-0.14, -0.048, 0.048, 0.14]) {
      const flute = new THREE.Mesh(fluteGeo, fluteMat);
      flute.position.set(px + fx, 3.82, BACK_Z + 0.185);
      root.add(flute);
    }
    const cap = shadowed(new THREE.Mesh(own(new THREE.BoxGeometry(0.56, 0.13, 0.24)), brassMat));
    cap.position.set(px, 6.32, BACK_Z + 0.11);
    const base = shadowed(new THREE.Mesh(own(new THREE.BoxGeometry(0.54, 0.15, 0.22)), walnutMat));
    base.position.set(px, 1.38, BACK_Z + 0.11);
    root.add(shaft, cap, base);
    root.add(createWallSconce(px, 3.95, BACK_Z + 0.2));
  }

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

  // side niches: dark walnut credenza shelves with artisan cones, stacked kraft cups, espresso bar & greenery
  const waffle = createWaffleTextures();
  own(waffle.map);
  own(waffle.bump);
  const coneMat = own(new THREE.MeshStandardMaterial({ map: waffle.map, bumpMap: waffle.bump, roughness: 0.78 }));
  const coneGeo = own(buildConeGeometry());
  const kraftCupMat = own(stdMat('#d8b58a', 0.88));
  const cupRimMat = own(stdMat('#f7efe4', 0.62));
  const clocheGlassMat = own(
    new THREE.MeshPhysicalMaterial({
      color: '#ffffff',
      roughness: 0.08,
      transmission: 0.72,
      transparent: true,
      opacity: 0.34,
      ior: 1.48,
    })
  );

  for (const s of [-1, 1]) {
    const shelf = shadowed(new THREE.Mesh(own(new RoundedBoxGeometry(2.18, 0.1, 0.58, 2, 0.02)), walnutMat));
    shelf.position.set(s * 4.4, 2.86, BACK_Z + 0.32);
    const lip = new THREE.Mesh(own(new THREE.BoxGeometry(2.14, 0.018, 0.02)), brassMat);
    lip.position.set(s * 4.4, 2.86, BACK_Z + 0.61);
    root.add(shelf, lip);
  }

  // Left niche (-4.4): stacked kraft Crema Lab gelato cups + brass waffle cone stand + glass pastry cloche
  const cupBodyGeo = own(new THREE.CylinderGeometry(0.145, 0.11, 0.16, 20));
  const cupRimGeo = own(new THREE.TorusGeometry(0.145, 0.012, 8, 20));
  const stackPositions: ReadonlyArray<readonly [number, number, number]> = [
    [-5.02, 4, BACK_Z + 0.34],
    [-4.68, 3, BACK_Z + 0.42],
  ];
  for (const [sx, count, sz] of stackPositions) {
    for (let k = 0; k < count; k += 1) {
      const y = 2.99 + k * 0.095;
      const cup = shadowed(new THREE.Mesh(cupBodyGeo, kraftCupMat));
      cup.position.set(sx, y, sz);
      const rim = new THREE.Mesh(cupRimGeo, cupRimMat);
      rim.rotation.x = Math.PI / 2;
      rim.position.set(sx, y + 0.08, sz);
      root.add(cup, rim);
    }
  }

  // Brass cone stand holding 3 crisp artisan waffle cones at natural angles
  const standBase = shadowed(new THREE.Mesh(own(new THREE.CylinderGeometry(0.18, 0.21, 0.03, 20)), brassMat));
  standBase.position.set(-4.18, 2.925, BACK_Z + 0.34);
  const standPost = shadowed(new THREE.Mesh(own(new THREE.CylinderGeometry(0.016, 0.02, 0.34, 10)), brassMat));
  standPost.position.set(-4.18, 3.09, BACK_Z + 0.34);
  const standRing = new THREE.Mesh(own(new THREE.TorusGeometry(0.15, 0.012, 8, 24)), brassMat);
  standRing.rotation.x = Math.PI / 2;
  standRing.position.set(-4.18, 3.22, BACK_Z + 0.34);
  root.add(standBase, standPost, standRing);
  const coneOffsets: ReadonlyArray<readonly [number, number, number, number]> = [
    [-0.07, 0.03, 0.09, 0.05],
    [0.07, 0.02, -0.08, 0.04],
    [0.0, -0.06, 0.02, -0.09],
  ];
  for (const [dx, dz, rz, rx] of coneOffsets) {
    const c = new THREE.Mesh(coneGeo, coneMat);
    c.scale.setScalar(0.165);
    c.position.set(-4.18 + dx, 2.96, BACK_Z + 0.34 + dz);
    c.rotation.set(rx, 0, rz);
    c.castShadow = true;
    root.add(c);
  }

  // Glass pastry cloche over a walnut pedestal on the right of the left niche
  const pedestal = shadowed(new THREE.Mesh(own(new THREE.CylinderGeometry(0.24, 0.22, 0.04, 24)), walnutMat));
  pedestal.position.set(-3.66, 2.93, BACK_Z + 0.36);
  const dome = new THREE.Mesh(
    own(new THREE.SphereGeometry(0.21, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.56)),
    clocheGlassMat
  );
  dome.position.set(-3.66, 2.95, BACK_Z + 0.36);
  const domeKnob = new THREE.Mesh(own(new THREE.SphereGeometry(0.028, 12, 10)), brassMat);
  domeKnob.position.set(-3.66, 3.17, BACK_Z + 0.36);
  root.add(pedestal, dome, domeKnob);

  // Right niche (+4.4): authentic Italian stainless & brass espresso bar with stacked ceramic cups
  root.add(createEspressoBar(4.4, 2.91, BACK_Z + 0.34));

  // Trailing pothos greenery softly framing both outer niche ledges
  root.add(createPothos(-5.32, 3.06, BACK_Z + 0.42, 401));
  root.add(createPothos(5.32, 3.06, BACK_Z + 0.42, 409));

  // a wooden beam across the room, where the lamps hang from
  const beam = shadowed(new THREE.Mesh(own(new RoundedBoxGeometry(FACADE_W - 0.3, 0.26, 0.4, 2, 0.06)), wood));
  beam.position.set(0, FACADE_H - 0.1, COUNTER_Z - 0.2);
  root.add(beam);
  const lamps = createLamps({ xs: [-3.6, 0, 3.6], y: 4.75, z: COUNTER_Z - 0.2, cordLength: 1.3 });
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
    unavailableIds: [],
    disposables,
    moundMaterial: (id) => {
      let m = mounds.get(id);
      if (!m) {
        const look = getFlavorLook(id);
        const map = own(createScoopTexture(look, hashString(id)));
        const material = createGelatoMaterial(look, map, surface, crystal);
        material.vertexColors = true;
        own(material);
        m = material;
        mounds.set(id, m);
      }
      return m;
    },
  });
  // dedicated warm raking showcase lights tucked inside the vitrine glass canopy so every gelato fold gleams
  for (const vx of [-2.55, 0, 2.55]) {
    const vitrineLight = new THREE.PointLight(0xfff2dc, 2.6, 5.6, 1.7);
    vitrineLight.position.set(vx, 2.26, 0.42);
    inner.add(vitrineLight);
  }
  inner.add(row.group);
  inner.updateMatrixWorld(true);
  // the tubs measured their own surface before the counter had moved: move them with it
  const tubs = row.tubs.map((t) => ({ ...t, top: t.top.clone().add(new THREE.Vector3(0, 0, COUNTER_Z)) }));

  // the shadow of the whole house on the studio table: radial AO + real directional ShadowMaterial
  const shade = new THREE.Mesh(
    own(new THREE.PlaneGeometry(SLAB.w + 7, SLAB.d + 6)),
    own(new THREE.MeshBasicMaterial({ map: own(createShadowTexture()), transparent: true, depthWrite: false, opacity: 0.36 }))
  );
  shade.rotation.x = -Math.PI / 2;
  shade.position.set(0, -0.62, SLAB.z);
  shade.renderOrder = -1;
  root.add(shade);

  const tableShadow = new THREE.Mesh(
    own(new THREE.PlaneGeometry(SLAB.w + 14, SLAB.d + 14)),
    own(new THREE.ShadowMaterial({ opacity: 0.16 }))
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

/** Little cream-and-sand pavers, like the Batel sidewalk. */
function createPavingTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#cdbfa6';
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
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 2.5);
  tex.anisotropy = 8;
  return tex;
}

/** The cacos floor, quieter than on the page (same treatment as the Lab). */
function createCacosFloor(onLoad: () => void): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const tex = new THREE.CanvasTexture(canvas);
  const image = new Image();
  image.onload = () => {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.filter = 'saturate(85%) brightness(1.04) contrast(0.92)';
    ctx.drawImage(image, 0, 0, 512, 512);
    tex.needsUpdate = true;
    onLoad();
  };
  image.src = '/assets/patterns/cacos.svg';
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(5.2, 3.4);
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

/** Ochre and cream stripes with a scalloped hem (the hem is the alpha). */
function createAwningTexture(): THREE.CanvasTexture {
  const W = 512;
  const H = 256;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  const stripes = 10;
  const sw = W / stripes;
  for (let i = 0; i < stripes; i += 1) {
    ctx.fillStyle = i % 2 === 0 ? '#e0a93e' : '#f6ead0';
    const x = i * sw;
    ctx.fillRect(x, 0, sw + 0.5, H - sw / 2);
    ctx.beginPath();
    ctx.arc(x + sw / 2, H - sw / 2, sw / 2, 0, Math.PI);
    ctx.fill();
  }
  // a soft fold in the cloth
  const fold = ctx.createLinearGradient(0, 0, 0, H);
  fold.addColorStop(0, 'rgba(80,40,10,0.28)');
  fold.addColorStop(0.35, 'rgba(80,40,10,0)');
  fold.addColorStop(1, 'rgba(80,40,10,0.1)');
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
