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
    normalScale: new THREE.Vector2(1.22, 1.22),
    roughnessMap: surface.roughness,
    // Sweet spot of freshly-spatulated −12 °C gelato: silky creamy crests, velvety hollows, zero plastic glare
    roughness: 0.82,
    sheen: 0.65,
    sheenRoughness: 0.48,
    sheenColor: new THREE.Color(look.light),
    clearcoat: 0.34,
    clearcoatRoughness: 0.32,
    clearcoatNormalMap: crystal,
    clearcoatNormalScale: new THREE.Vector2(0.38, 0.38),
    specularIntensity: 0.82,
    emissive: new THREE.Color('#ffffff'),
    emissiveMap: map,
    emissiveIntensity: 0.08,
  });
  addSubsurface(material, new THREE.Color(look.light), 0.62);
  return material;
}
