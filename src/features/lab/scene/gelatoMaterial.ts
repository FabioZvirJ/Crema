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
    normalScale: new THREE.Vector2(0.76, 0.76),
    roughnessMap: surface.roughness,
    // the map spans 0.27–0.58: scaled, the crests go glossy and the hollows stay velvety
    roughness: 0.78,
    sheen: 0.48,
    sheenRoughness: 0.38,
    sheenColor: new THREE.Color(look.light),
    // a moist, freshly-scooped film at −12 °C: rich creamy gloss on peaks with soft micro-crystals
    clearcoat: 0.62,
    clearcoatRoughness: 0.16,
    clearcoatNormalMap: crystal,
    clearcoatNormalScale: new THREE.Vector2(0.42, 0.42),
    specularIntensity: 1,
    emissive: new THREE.Color('#ffffff'),
    emissiveMap: map,
    emissiveIntensity: 0.1,
  });
  addSubsurface(material, new THREE.Color(look.light), 0.68);
  return material;
}
