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
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughnessMap: surface.roughness,
    // the map spans 0.27–0.58: scaled, the crests go glossy and the hollows stay velvety
    roughness: 0.88,
    sheen: 0.35,
    sheenRoughness: 0.45,
    sheenColor: new THREE.Color(look.light),
    // a moist film over the cream: one broad, soft highlight, with only a hint of crystals
    clearcoat: 0.38,
    clearcoatRoughness: 0.3,
    clearcoatNormalMap: crystal,
    clearcoatNormalScale: new THREE.Vector2(0.35, 0.35),
    specularIntensity: 1,
    emissive: new THREE.Color('#ffffff'),
    emissiveMap: map,
    emissiveIntensity: 0.07,
  });
  addSubsurface(material, new THREE.Color(look.light), 0.55);
  return material;
}
