import * as THREE from 'three';
import type { FlavorLook } from './flavorLook';
import { addSubsurface } from './studio';
import { createPhotoRelief, type PhotoLayout } from './gelatoPhoto';
import type { GelatoSurface } from './textures';

/**
 * The one gelato material, shared by every 3D scene of the site (home, Lab vitrine and the studio
 * portraits), so a flavor looks the same wherever it appears.
 *
 * It has to sit next to a photographed room, so it copies what a camera sees on real gelato: the
 * light and shade of a real tub are in the colour map, the same folds are in the relief, and the
 * surface is satin, not lacquered. A strong clear coat, a tight highlight and a bright rim are what
 * made it read as plastic.
 */
export function createGelatoMaterial(
  look: FlavorLook,
  map: THREE.Texture,
  surface: GelatoSurface,
  crystal: THREE.Texture
): THREE.MeshPhysicalMaterial {
  // the relief of the gelato photo, exactly where its shading was painted into the colour map
  const relief = createPhotoRelief(map.userData.photoLayout as PhotoLayout | undefined);
  const material = new THREE.MeshPhysicalMaterial({
    map,
    normalMap: surface.normal,
    normalScale: new THREE.Vector2(0.55, 0.55),
    bumpMap: relief,
    bumpScale: 1.6,
    roughnessMap: surface.roughness,
    roughness: 1,
    // a moist, satin sheen on the crests, no varnish
    sheen: 0.32,
    sheenRoughness: 0.62,
    sheenColor: new THREE.Color(look.light),
    clearcoat: 0.1,
    clearcoatRoughness: 0.42,
    clearcoatNormalMap: crystal,
    clearcoatNormalScale: new THREE.Vector2(0.3, 0.3),
    specularIntensity: 0.55,
    emissive: new THREE.Color('#ffffff'),
    emissiveMap: map,
    emissiveIntensity: 0.02,
  });
  addSubsurface(material, new THREE.Color(look.light), 0.26);
  material.addEventListener('dispose', () => relief.dispose());
  return material;
}
