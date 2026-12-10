import * as THREE from 'three';
import { loadPbrTexture } from '../pbrAssets';
import { GLASS_TOP } from './palette';

/**
 * The salon behind the vitrine, built once for both rooms that show it: the Lab and the end of
 * the home's walk. Same photo, same handling, same lights on the gelato, so the two read as the
 * same place.
 */

/** `public/textures/salon_backdrop.jpg`: the back wall (arches, shelves, espresso bar), 1344 × 756. */
const PHOTO_ASPECT = 1344 / 756;

export interface SalonBackdrop {
  readonly mesh: THREE.Mesh;
  /** Its colour scales the photo: white shows it as photographed, darker dims it (the evening). */
  readonly material: THREE.MeshBasicMaterial;
}

/**
 * The photographed back wall on a plane of `width` × `height` world units, its bottom edge at the
 * plane's bottom. Shown as it was photographed, without the scene's light on it (lit, it washed out
 * and lost its contrast), and cropped to the plane instead of stretched.
 */
export function createSalonBackdrop(
  width: number,
  height: number,
  disposables: Array<{ dispose(): void }>,
  onLoad?: () => void
): SalonBackdrop {
  const map = loadPbrTexture('salon_backdrop.jpg', 1, 1, onLoad);
  map.wrapS = THREE.ClampToEdgeWrapping;
  map.wrapT = THREE.ClampToEdgeWrapping;
  const aspect = width / height;
  if (aspect > PHOTO_ASPECT) {
    // wider than the photo: all of its width, the top trimmed (the wainscot stays on the floor)
    map.repeat.set(1, PHOTO_ASPECT / aspect);
  } else {
    // narrower: trim both sides evenly
    map.repeat.set(aspect / PHOTO_ASPECT, 1);
    map.offset.set((1 - aspect / PHOTO_ASPECT) / 2, 0);
  }
  const material = new THREE.MeshBasicMaterial({ map, toneMapped: false, fog: false });
  const geometry = new THREE.PlaneGeometry(width, height);
  disposables.push(map, material, geometry);
  return { mesh: new THREE.Mesh(geometry, material), material };
}

/**
 * The warm strip lights inside the vitrine's glass canopy, in the counter's own frame: they rake
 * across the heaped tubs so the folds show. Soft enough that the gelato keeps its colour.
 */
export function createVitrineLights(): THREE.Group {
  const group = new THREE.Group();
  for (const [x, intensity] of [
    [-2.5, 1.75],
    [0, 1.85],
    [2.5, 1.75],
  ] as const) {
    const light = new THREE.PointLight(0xfff0d9, intensity, 5.2, 1.45);
    // under the glass, forward of the chrome hinges (right under them they flared like bulbs)
    light.position.set(x, GLASS_TOP - 0.12, 0.2);
    group.add(light);
  }
  return group;
}
