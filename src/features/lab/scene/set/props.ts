import * as THREE from 'three';
import { mulberry32 } from '../textures';
import { loadOptionalGlb, loadPbrTexture } from '../pbrAssets';
import { PALETTE } from './palette';

/**
 * Through the centre arch: rich walnut shelving with embedded warm LED lighting, brass brackets,
 * varied apothecary glass ingredient jars (pistachio, cacao nibs, hazelnuts, amarena, coffee beans),
 * ceramic vessels, and a travertine marble tasting ledge with artisanal syrup decanters.
 */
export function createKitchen(wallZ: number, shelves: ReadonlyArray<number> = [3.75, 4.55]): THREE.Group {
  const out = new THREE.Group();
  const walnutTex = loadPbrTexture('walnut_wood.jpg', 2.2, 1);
  const walnutMat = new THREE.MeshStandardMaterial({
    map: walnutTex,
    bumpMap: walnutTex,
    bumpScale: 0.012,
    color: '#9e785e',
    roughness: 0.42,
    metalness: 0.06,
  });
  const brassMat = new THREE.MeshStandardMaterial({ color: '#d4a24c', roughness: 0.22, metalness: 0.88 });
  const corkMat = new THREE.MeshStandardMaterial({ color: '#b58453', roughness: 0.85 });
  const ceramicOlive = new THREE.MeshStandardMaterial({ color: '#8f9963', roughness: 0.34 });
  const ceramicCream = new THREE.MeshStandardMaterial({ color: '#f3e9d8', roughness: 0.32 });
  const jarMat = new THREE.MeshPhysicalMaterial({
    color: '#fff8ec',
    roughness: 0.06,
    transmission: 0.72,
    thickness: 0.18,
    transparent: true,
    opacity: 0.78,
    clearcoat: 1,
  });

  // Rich natural ingredient colors: roasted pistachio, dark cacao, toasted hazelnut, amarena ruby, vanilla bean, coffee roast
  const fills = ['#778f3c', '#3d1e10', '#9c622d', '#7a162f', '#e9d9b4', '#4a2b18'];
  const heights = [0.36, 0.28, 0.34, 0.3, 0.38, 0.29];
  const radii = [0.125, 0.115, 0.13, 0.11, 0.125, 0.12];

  let k = 0;
  for (let sIdx = 0; sIdx < shelves.length; sIdx += 1) {
    const y = shelves[sIdx]!;
    // Thick walnut floating shelf + embedded warm LED strip underneath + two brass brackets
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(2.68, 0.08, 0.38), walnutMat);
    shelf.position.set(0, y, wallZ + 0.22);
    shelf.castShadow = true;
    shelf.receiveShadow = true;
    out.add(shelf);

    const ledStrip = new THREE.Mesh(
      new THREE.BoxGeometry(2.44, 0.014, 0.025),
      new THREE.MeshStandardMaterial({
        color: '#fff4da',
        emissive: '#ffd28e',
        emissiveIntensity: 2.1,
        roughness: 0.2,
      })
    );
    ledStrip.position.set(0, y - 0.044, wallZ + 0.14);
    out.add(ledStrip);

    for (const bx of [-0.95, 0.95]) {
      const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.14, 0.26), brassMat);
      bracket.position.set(bx, y - 0.1, wallZ + 0.16);
      out.add(bracket);
    }

    for (let i = 0; i < 6; i += 1) {
      const x = -1.04 + i * 0.415;
      // Place stacked artisan olive/cream espresso cups on one slot of the lower shelf
      if (sIdx === 0 && i === 5) {
        for (let c = 0; c < 2; c += 1) {
          const cup = new THREE.Mesh(
            new THREE.CylinderGeometry(0.085, 0.072, 0.11, 18),
            c === 0 ? ceramicOlive : ceramicCream
          );
          cup.position.set(x, y + 0.095 + c * 0.105, wallZ + 0.23);
          cup.castShadow = true;
          out.add(cup);
        }
        continue;
      }

      const h = heights[(k + sIdx) % heights.length]!;
      const r = radii[(k + sIdx) % radii.length]!;
      const jar = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 0.96, h, 20), jarMat);
      jar.position.set(x, y + 0.04 + h / 2, wallZ + 0.22);

      const fillH = h * (0.56 + ((k * 17) % 25) / 100);
      const fill = new THREE.Mesh(
        new THREE.CylinderGeometry(r * 0.86, r * 0.84, fillH, 18),
        new THREE.MeshStandardMaterial({ color: fills[k % fills.length], roughness: 0.72 })
      );
      fill.position.set(x, y + 0.045 + fillH / 2, wallZ + 0.22);

      const lid = new THREE.Mesh(
        new THREE.CylinderGeometry(r * 0.92, r * 0.86, 0.055, 18),
        k % 2 === 0 ? corkMat : brassMat
      );
      lid.position.set(x, y + 0.04 + h + 0.025, wallZ + 0.22);
      lid.castShadow = true;

      // Tiny cream kraft label band on the front of each jar
      const label = new THREE.Mesh(
        new THREE.CylinderGeometry(r + 0.003, r + 0.003, h * 0.28, 18, 1, true, -0.7, 1.4),
        ceramicCream
      );
      label.position.set(x, y + 0.04 + h * 0.52, wallZ + 0.22);

      out.add(fill, jar, lid, label);
      k += 1;
    }
  }

  // Lower travertine marble tasting ledge below the shelves with artisanal syrup decanters
  const lowY = (shelves[0] ?? 3.75) - 0.92;
  const travTex = loadPbrTexture('travertine_marble.jpg', 2.4, 0.8);
  const travertine = new THREE.MeshStandardMaterial({
    map: travTex,
    bumpMap: travTex,
    bumpScale: 0.01,
    color: '#f5ece0',
    roughness: 0.28,
    metalness: 0.04,
  });
  const ledge = new THREE.Mesh(new THREE.BoxGeometry(2.86, 0.09, 0.48), travertine);
  ledge.position.set(0, lowY, wallZ + 0.26);
  ledge.castShadow = true;
  ledge.receiveShadow = true;
  const ledgeTrim = new THREE.Mesh(new THREE.BoxGeometry(2.86, 0.02, 0.022), brassMat);
  ledgeTrim.position.set(0, lowY, wallZ + 0.5);
  out.add(ledge, ledgeTrim);

  // Three artisanal glass syrup decanters (pistachio crema, dark gianduia, ruby amarena) with brass spouts
  const syrups: ReadonlyArray<readonly [number, string, number]> = [
    [-0.78, '#738d36', 0.36],
    [-0.36, '#36190d', 0.42],
    [0.06, '#7b152c', 0.38],
  ];
  for (const [sx, color, bh] of syrups) {
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(0.085, 0.105, bh, 20),
      new THREE.MeshPhysicalMaterial({
        color,
        roughness: 0.12,
        clearcoat: 1,
        clearcoatRoughness: 0.08,
      })
    );
    body.position.set(sx, lowY + 0.045 + bh / 2, wallZ + 0.28);
    body.castShadow = true;
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.052, 0.11, 16), jarMat);
    neck.position.set(sx, lowY + 0.045 + bh + 0.05, wallZ + 0.28);
    const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.022, 0.075, 12), brassMat);
    spout.position.set(sx, lowY + 0.045 + bh + 0.13, wallZ + 0.28);
    out.add(body, neck, spout);
  }

  // Stainless milk pitcher + small olive ceramic herb pot on the right side of the travertine ledge
  const pitcher = new THREE.Mesh(
    new THREE.CylinderGeometry(0.09, 0.115, 0.26, 20),
    new THREE.MeshStandardMaterial({ color: '#ece9e4', roughness: 0.22, metalness: 0.85 })
  );
  pitcher.position.set(0.56, lowY + 0.175, wallZ + 0.28);
  pitcher.castShadow = true;
  const herbPot = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.085, 0.18, 18), ceramicOlive);
  herbPot.position.set(0.98, lowY + 0.135, wallZ + 0.28);
  herbPot.castShadow = true;
  const foliageMat = new THREE.MeshStandardMaterial({ color: '#5b7a36', roughness: 0.65 });
  for (const [fx, fy, fz, fr] of [
    [0.98, lowY + 0.27, wallZ + 0.28, 0.1],
    [0.92, lowY + 0.24, wallZ + 0.32, 0.075],
    [1.04, lowY + 0.25, wallZ + 0.24, 0.08],
  ] as const) {
    const puff = new THREE.Mesh(new THREE.IcosahedronGeometry(fr, 1), foliageMat);
    puff.position.set(fx, fy, fz);
    out.add(puff);
  }
  out.add(pitcher, herbPot);

  return out;
}

/** Warm Italian brass & frosted-glass globe wall sconce for the pilasters between arches. */
export function createWallSconce(x: number, y: number, z: number): THREE.Group {
  const out = new THREE.Group();
  out.position.set(x, y, z);
  const brass = new THREE.MeshStandardMaterial({ color: '#d4a24c', roughness: 0.25, metalness: 0.86 });
  const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.11, 0.035, 20), brass);
  plate.rotation.x = Math.PI / 2;
  const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.18, 10), brass);
  arm.rotation.x = Math.PI / 2;
  arm.position.set(0, 0, 0.09);
  const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.03, 0.05, 16), brass);
  cup.position.set(0, 0.04, 0.17);
  const globe = new THREE.Mesh(
    new THREE.SphereGeometry(0.145, 22, 16),
    new THREE.MeshStandardMaterial({
      color: '#fff6e4',
      emissive: '#ffd592',
      emissiveIntensity: 1.9,
      roughness: 0.28,
    })
  );
  globe.position.set(0, 0.17, 0.17);
  const light = new THREE.PointLight(0xffd699, 1.35, 5.2, 1.8);
  light.position.set(0, 0.17, 0.32);
  out.add(plate, arm, cup, globe, light);
  return out;
}

/**
 * Artisan Italian espresso station (La Marzocco-inspired polished stainless & walnut machine
 * with dual brass groupheads, pressure gauges, curved steam wands, drip tray grate, porcelain cups
 * & saucers). Automatically upgrades to `public/models/espresso-machine.glb` if present.
 */
export function createEspressoBar(x: number, y: number, z: number): THREE.Group {
  const out = new THREE.Group();
  out.position.set(x, y, z);

  const procedural = new THREE.Group();
  out.add(procedural);

  const walnutTex = loadPbrTexture('walnut_wood.jpg', 1, 1);
  const steel = new THREE.MeshStandardMaterial({ color: '#f0eee9', roughness: 0.14, metalness: 0.92 });
  const chrome = new THREE.MeshStandardMaterial({ color: '#f8f7f5', roughness: 0.08, metalness: 0.96 });
  const darkSteel = new THREE.MeshStandardMaterial({ color: '#2b221e', roughness: 0.38, metalness: 0.6 });
  const brass = new THREE.MeshStandardMaterial({ color: '#d8a64e', roughness: 0.2, metalness: 0.9 });
  const walnut = new THREE.MeshStandardMaterial({ map: walnutTex, color: '#8f674b', roughness: 0.44 });
  const oliveCup = new THREE.MeshStandardMaterial({ color: '#8f9963', roughness: 0.24 });
  const creamCup = new THREE.MeshStandardMaterial({ color: '#f6efe4', roughness: 0.22 });
  const dialFace = new THREE.MeshStandardMaterial({ color: '#faf3e6', roughness: 0.35 });

  // Drip tray base + brushed chrome drip grate slats
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.13, 0.56), darkSteel);
  base.position.set(0, 0.065, 0.02);
  base.castShadow = true;
  const dripGrate = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.016, 0.22), chrome);
  dripGrate.position.set(0, 0.138, 0.17);
  procedural.add(base, dripGrate);

  // Main stainless chassis + walnut wood side panels
  const backBody = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.56, 0.3), steel);
  backBody.position.set(0, 0.41, -0.1);
  backBody.castShadow = true;
  for (const sx of [-0.47, 0.47]) {
    const sidePanel = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.54, 0.46), walnut);
    sidePanel.position.set(sx, 0.41, -0.02);
    sidePanel.castShadow = true;
    procedural.add(sidePanel);
  }
  const hood = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.16, 0.48), steel);
  hood.position.set(0, 0.64, -0.01);
  hood.castShadow = true;

  // Brass cup-warmer guard rails on top
  const brassRailFront = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.88, 10), brass);
  brassRailFront.rotation.z = Math.PI / 2;
  brassRailFront.position.set(0, 0.76, 0.19);
  for (const px of [-0.42, 0, 0.42]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.06, 10), brass);
    post.position.set(px, 0.73, 0.19);
    procedural.add(post);
  }
  procedural.add(backBody, hood, brassRailFront);

  // Dual brass pressure gauges on the front fascia
  for (const dx of [-0.33, 0.33]) {
    const bezel = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.02, 20), brass);
    bezel.rotation.x = Math.PI / 2;
    bezel.position.set(dx, 0.635, 0.235);
    const face = new THREE.Mesh(new THREE.CircleGeometry(0.034, 18), dialFace);
    face.position.set(dx, 0.635, 0.246);
    procedural.add(bezel, face);
  }

  // Two brass groupheads + walnut-handled portafilters + curved chrome steam wands
  for (const gx of [-0.19, 0.19]) {
    const head = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.064, 0.11, 20), brass);
    head.position.set(gx, 0.51, 0.12);
    const basket = new THREE.Mesh(new THREE.CylinderGeometry(0.066, 0.056, 0.065, 20), chrome);
    basket.position.set(gx, 0.44, 0.12);
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.016, 0.24, 12), walnut);
    handle.rotation.x = Math.PI / 2 + 0.16;
    handle.position.set(gx, 0.42, 0.27);
    procedural.add(head, basket, handle);
  }
  for (const wx of [-0.36, 0.36]) {
    const wand = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.009, 0.28, 10), chrome);
    wand.position.set(wx, 0.4, 0.14);
    wand.rotation.set(0.24, 0, wx < 0 ? 0.16 : -0.16);
    const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.011, 0.025, 10), brass);
    tip.position.set(wx + (wx < 0 ? -0.022 : 0.022), 0.27, 0.175);
    procedural.add(wand, tip);
  }

  // Porcelain espresso cups with saucers warming on top
  for (let i = 0; i < 4; i += 1) {
    const cx = -0.27 + i * 0.18;
    const mat = i % 2 === 0 ? oliveCup : creamCup;
    const saucer = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.055, 0.016, 18), mat);
    saucer.position.set(cx, 0.728, -0.02);
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.064, 0.05, 0.095, 18), mat);
    cup.position.set(cx, 0.782, -0.02);
    cup.castShadow = true;
    procedural.add(saucer, cup);
  }

  // Optional custom Blender GLB drop-in support (`public/models/espresso-machine.glb`)
  loadOptionalGlb('espresso-machine.glb', out, procedural, { scale: 1 });
  return out;
}

/** Pendant lamps over the counter: warm globes under ochre shades. */
export interface LampOptions {
  readonly xs?: ReadonlyArray<number>;
  readonly y?: number;
  readonly z?: number;
  /** Length of the cord above the shade (a lamp in a room with a low ceiling hangs on a short one). */
  readonly cordLength?: number;
}

export function createLamps(options: LampOptions = {}): THREE.Group {
  const out = new THREE.Group();
  const shadeMat = new THREE.MeshStandardMaterial({
    color: PALETTE.ochre,
    roughness: 0.45,
    metalness: 0.2,
    side: THREE.DoubleSide,
  });
  const bulbMat = new THREE.MeshStandardMaterial({ color: '#fff3d6', emissive: '#ffd99a', emissiveIntensity: 2.2 });
  const cordMat = new THREE.MeshStandardMaterial({ color: '#3a2a22', roughness: 0.6 });
  const cordLength = options.cordLength ?? 6;
  for (const x of options.xs ?? [-3.6, 0, 3.6]) {
    const group = new THREE.Group();
    group.position.set(x, options.y ?? 5.05, options.z ?? -0.2);
    const shade = new THREE.Mesh(new THREE.SphereGeometry(0.36, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), shadeMat);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.16, 20, 14), bulbMat);
    bulb.position.y = 0.02;
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, cordLength, 6), cordMat);
    cord.position.y = 0.4 + cordLength / 2;
    const light = new THREE.PointLight(0xffd7a0, 2.2, 7, 1.6);
    light.position.y = -0.2;
    bulb.userData.lampPart = 'bulb';
    light.userData.lampPart = 'light';
    group.add(shade, bulb, cord, light);
    out.add(group);
  }
  return out;
}

/** A pot of pothos at the end of a shelf, trailing down the wall, like in the Batel house. */
export function createPothos(x: number, y: number, z: number, side: number): THREE.Group {
  const out = new THREE.Group();
  const pot = new THREE.Mesh(
    new THREE.CylinderGeometry(0.2, 0.15, 0.3, 20),
    new THREE.MeshStandardMaterial({ color: PALETTE.terracotta, roughness: 0.8 })
  );
  pot.position.set(x, y + 0.15, z);
  pot.castShadow = true;
  out.add(pot);
  const leafGeo = new THREE.SphereGeometry(1, 10, 8);
  const greens = ['#4f6b2f', '#6a8a3c', '#7ea04a', '#5c7a34'];
  const rand = mulberry32(side > 0 ? 11 : 23);
  const count = 34;
  const leaves = new THREE.InstancedMesh(leafGeo, new THREE.MeshStandardMaterial({ roughness: 0.55 }), count);
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  for (let i = 0; i < count; i += 1) {
    const vine = i % 3;
    const t = Math.floor(i / 3) / (count / 3);
    // two vines fall down the wall, one spills along the shelf
    const px = vine === 2 ? x - side * t * 1.2 : x + (vine === 0 ? 0.12 : -0.1) + Math.sin(t * 7 + vine) * 0.08;
    const py = vine === 2 ? y + 0.32 + Math.sin(t * 9) * 0.04 : y + 0.3 - t * (vine === 0 ? 2.4 : 1.7);
    dummy.position.set(px, py, z + 0.12 + rand() * 0.1);
    dummy.rotation.set(rand() * 1.2, rand() * 6, rand() * 6);
    const size = 0.075 + rand() * 0.05;
    dummy.scale.set(size, size * 0.3, size * 0.8);
    dummy.updateMatrix();
    leaves.setMatrixAt(i, dummy.matrix);
    leaves.setColorAt(i, color.set(greens[Math.floor(rand() * greens.length)]!));
  }
  leaves.castShadow = true;
  out.add(leaves);
  return out;
}
