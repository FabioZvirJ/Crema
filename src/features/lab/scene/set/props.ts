import * as THREE from 'three';
import { mulberry32 } from '../textures';
import { PALETTE } from './palette';

/**
 * Through the centre arch: rich walnut shelving with brass brackets, varied apothecary glass
 * ingredient jars (pistachio, cacao nibs, hazelnuts, amarena, coffee beans) and ceramic vessels.
 */
export function createKitchen(wallZ: number, shelves: ReadonlyArray<number> = [3.75, 4.55]): THREE.Group {
  const out = new THREE.Group();
  const walnutMat = new THREE.MeshStandardMaterial({ color: '#6b3f24', roughness: 0.55, metalness: 0.05 });
  const brassMat = new THREE.MeshStandardMaterial({ color: '#d4a24c', roughness: 0.28, metalness: 0.78 });
  const corkMat = new THREE.MeshStandardMaterial({ color: '#b58453', roughness: 0.85 });
  const ceramicOlive = new THREE.MeshStandardMaterial({ color: '#8f9963', roughness: 0.35 });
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
    // Thick walnut floating shelf + two subtle brass brackets underneath
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(2.68, 0.08, 0.38), walnutMat);
    shelf.position.set(0, y, wallZ + 0.22);
    shelf.castShadow = true;
    shelf.receiveShadow = true;
    out.add(shelf);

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
  return out;
}

/**
 * Artisan Italian espresso station (stainless & brass espresso machine + stacked ceramic cups)
 * for the right side niche of the Batel house.
 */
export function createEspressoBar(x: number, y: number, z: number): THREE.Group {
  const out = new THREE.Group();
  out.position.set(x, y, z);

  const steel = new THREE.MeshStandardMaterial({ color: '#e6e4e0', roughness: 0.24, metalness: 0.82 });
  const darkSteel = new THREE.MeshStandardMaterial({ color: '#332722', roughness: 0.42, metalness: 0.55 });
  const brass = new THREE.MeshStandardMaterial({ color: '#d4a24c', roughness: 0.25, metalness: 0.85 });
  const walnut = new THREE.MeshStandardMaterial({ color: '#6b3f24', roughness: 0.52 });
  const oliveCup = new THREE.MeshStandardMaterial({ color: '#8f9963', roughness: 0.34 });
  const creamCup = new THREE.MeshStandardMaterial({ color: '#f3e9d8', roughness: 0.32 });

  // Espresso machine main body & side panels
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.14, 0.54), darkSteel);
  base.position.set(0, 0.07, 0);
  base.castShadow = true;
  const backBody = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.56, 0.28), steel);
  backBody.position.set(0, 0.42, -0.11);
  backBody.castShadow = true;
  const hood = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.15, 0.48), steel);
  hood.position.set(0, 0.64, -0.02);
  hood.castShadow = true;
  const brassRail = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.03, 0.03), brass);
  brassRail.position.set(0, 0.74, 0.19);

  // Two brass groupheads + walnut portafilter handles
  for (const gx of [-0.22, 0.22]) {
    const head = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.065, 0.1, 16), brass);
    head.position.set(gx, 0.52, 0.12);
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.018, 0.24, 10), walnut);
    handle.rotation.x = Math.PI / 2 + 0.18;
    handle.position.set(gx, 0.44, 0.26);
    out.add(head, handle);
  }

  // Stacked olive & cream ceramic espresso cups warming on top
  for (let i = 0; i < 4; i += 1) {
    const cup = new THREE.Mesh(
      new THREE.CylinderGeometry(0.068, 0.056, 0.095, 16),
      i % 2 === 0 ? oliveCup : creamCup
    );
    cup.position.set(-0.27 + i * 0.18, 0.765, -0.02);
    cup.castShadow = true;
    out.add(cup);
  }

  out.add(base, backBody, hood, brassRail);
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
