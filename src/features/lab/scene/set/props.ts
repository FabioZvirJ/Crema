import * as THREE from 'three';
import { mulberry32 } from '../textures';
import { PALETTE } from './palette';

/** Through the centre arch: the lab itself, warm light and shelves of jars. */
export function createKitchen(wallZ: number, shelves: ReadonlyArray<number> = [3.75, 4.55]): THREE.Group {
  const out = new THREE.Group();
  const shelfMat = new THREE.MeshStandardMaterial({ color: '#c98c4f', roughness: 0.6 });
  const jarMat = new THREE.MeshPhysicalMaterial({
    color: '#fff4e2',
    roughness: 0.08,
    transmission: 0.6,
    thickness: 0.2,
    transparent: true,
    opacity: 0.85,
  });
  const fills = ['#7f9c3f', '#6b3d26', '#d9a441', '#c74b5a', '#efe3c9', '#a8763f'];
  const jarGeo = new THREE.CylinderGeometry(0.13, 0.13, 0.32, 20);
  const fillGeo = new THREE.CylinderGeometry(0.115, 0.115, 0.2, 20);
  const lidGeo = new THREE.CylinderGeometry(0.135, 0.135, 0.05, 20);
  const lidMat = new THREE.MeshStandardMaterial({ color: PALETTE.ochre, roughness: 0.4, metalness: 0.3 });
  let k = 0;
  for (const y of shelves) {
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.06, 0.32), shelfMat);
    shelf.position.set(0, y, wallZ + 0.2);
    shelf.castShadow = true;
    out.add(shelf);
    for (let i = 0; i < 6; i += 1) {
      const x = -1.05 + i * 0.42;
      const jar = new THREE.Mesh(jarGeo, jarMat);
      jar.position.set(x, y + 0.19, wallZ + 0.2);
      const fill = new THREE.Mesh(
        fillGeo,
        new THREE.MeshStandardMaterial({ color: fills[k++ % fills.length], roughness: 0.8 })
      );
      fill.position.set(x, y + 0.13, wallZ + 0.2);
      const lid = new THREE.Mesh(lidGeo, lidMat);
      lid.position.set(x, y + 0.37, wallZ + 0.2);
      out.add(fill, jar, lid);
    }
  }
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
