import * as THREE from 'three';
import type { FlavorLook } from './flavorLook';
import { addSubsurface } from './studio';
import type { GelatoSurface } from './textures';

/**
 * The one gelato material, shared by every 3D scene of the site (hero, montagem, Lab vitrine
 * and the studio portraits), so a flavor looks the same wherever it appears.
 *
 * What makes it read as fresh gelato rather than clay: a creamy body with a soft relief, a broad
 * wet highlight (clear coat with almost no facets), light passing through the thin edges
 * (subsurface stand-in) and a little self-light in the flavor's own colour, so it never goes grey
 * in the shade.
 */
export function createGelatoMaterial(
  look: FlavorLook,
  map: THREE.Texture,
  surface: GelatoSurface,
  crystal: THREE.Texture
): THREE.MeshPhysicalMaterial {
  const material = new THREE.MeshPhysicalMaterial({
    map,
    normalMap: surface.normal,
    normalScale: new THREE.Vector2(1.0, 1.0),
    roughnessMap: surface.roughness,
    // velvety cold artisan gelato: matte-creamy body with micro-texture, never glossy plastic
    roughness: 0.94,
    sheen: 0.55,
    sheenRoughness: 0.68,
    sheenColor: new THREE.Color(look.light),
    clearcoat: 0.14,
    clearcoatRoughness: 0.56,
    clearcoatNormalMap: crystal,
    clearcoatNormalScale: new THREE.Vector2(0.32, 0.32),
    specularIntensity: 0.52,
    emissive: new THREE.Color('#ffffff'),
    emissiveMap: map,
    emissiveIntensity: 0.04,
  });
  addSubsurface(material, new THREE.Color(look.light), 0.42);
  return material;
}
