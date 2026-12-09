import * as THREE from 'three';
import type { FlavorLook } from './flavorLook';
import { addSubsurface } from './studio';
import { loadPbrTexture } from './pbrAssets';
import type { GelatoSurface } from './textures';

let sharedMacroTex: THREE.Texture | null = null;
function getMacroGelatoTexture(): THREE.Texture {
  if (!sharedMacroTex) {
    sharedMacroTex = loadPbrTexture('gelato_macro.jpg', 2.2, 2.2);
  }
  return sharedMacroTex;
}

/**
 * The one gelato material, shared by every 3D scene of the site (hero, montagem, Lab vitrine
 * and the studio portraits), so a flavor looks the same wherever it appears.
 *
 * What makes it read as fresh gelato rather than clay: a creamy body with real photographic macro
 * gelato micro-relief, a broad wet highlight (clear coat), light passing through thin edges
 * (subsurface stand-in) and deep warm crevices.
 */
export function createGelatoMaterial(
  look: FlavorLook,
  map: THREE.Texture,
  surface: GelatoSurface,
  crystal: THREE.Texture
): THREE.MeshPhysicalMaterial {
  const macro = getMacroGelatoTexture();
  const material = new THREE.MeshPhysicalMaterial({
    map,
    normalMap: surface.normal,
    normalScale: new THREE.Vector2(1.38, 1.38),
    bumpMap: macro,
    bumpScale: 0.016,
    roughnessMap: surface.roughness,
    // Creamy freshly-spatulated −12 °C gelato: luscious wet highlight on spatula crests, deep velvety valleys
    roughness: 0.66,
    sheen: 0.68,
    sheenRoughness: 0.42,
    sheenColor: new THREE.Color(look.light),
    clearcoat: 0.54,
    clearcoatRoughness: 0.22,
    clearcoatNormalMap: crystal,
    clearcoatNormalScale: new THREE.Vector2(0.3, 0.3),
    specularIntensity: 0.95,
    emissive: new THREE.Color('#ffffff'),
    emissiveMap: map,
    emissiveIntensity: 0.025,
  });
  addSubsurface(material, new THREE.Color(look.light), 0.52);
  return material;
}
