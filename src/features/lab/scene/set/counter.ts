import * as THREE from 'three';
import { createShadowTexture } from '../textures';
import { BASE_H, COUNTER_W, GLASS_TOP, PALETTE } from './palette';
import { createFacadeTexture, createGlassGlintTexture } from './textures';
import { createCounterWordmarkPlaqueTexture } from './brandTextures';
import { loadPbrTexture } from '../pbrAssets';

/**
 * The counter of the vitrine without its tubs: terracotta cabinet with the diamond relief, ochre
 * band, steel inside, honed ledge and the curved glass with its long reflections. Origin on the
 * floor, centred on the counter, front towards +z.
 */
/** A second skin over the curved glass, for the band of light that runs along it. Starts invisible. */
export function createGlassSweep(counter: THREE.Group, map: THREE.Texture): THREE.Mesh | null {
  const glass = counter.userData.glass as THREE.Mesh | undefined;
  if (!glass) return null;
  const sweep = new THREE.Mesh(
    glass.geometry,
    new THREE.MeshBasicMaterial({ map, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0 })
  );
  sweep.rotation.copy(glass.rotation);
  sweep.position.copy(glass.position);
  sweep.scale.copy(glass.scale).multiplyScalar(1.004);
  sweep.renderOrder = 4;
  counter.add(sweep);
  return sweep;
}

/**
 * `glare` scales the reflections on the curved glass: 1 in the Lab, where the camera stands back,
 * lower when the camera comes close enough for the reflection to read as fog over the gelato.
 */
export function createCounter(disposables: Array<{ dispose(): void }>, glare = 1): THREE.Group {
  const out = new THREE.Group();
  const own = <T extends { dispose(): void }>(item: T): T => {
    disposables.push(item);
    return item;
  };
  const half = COUNTER_W / 2;

  // cabinet: terracotta with the diamond relief of the facade, on a dark kick plate
  const facade = own(createFacadeTexture(7, 1));
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(COUNTER_W, BASE_H - 0.12, 1.9),
    new THREE.MeshStandardMaterial({ map: facade, roughness: 0.75 })
  );
  body.position.set(0, 0.12 + (BASE_H - 0.12) / 2, 0);
  body.castShadow = true;
  body.receiveShadow = true;
  const kick = new THREE.Mesh(
    new THREE.BoxGeometry(COUNTER_W - 0.1, 0.12, 1.8),
    new THREE.MeshStandardMaterial({ color: PALETTE.terracottaDark, roughness: 0.8 })
  );
  kick.position.set(0, 0.06, -0.02);
  // ochre band on top of the cabinet, like the awnings outside
  const band = new THREE.Mesh(
    new THREE.BoxGeometry(COUNTER_W + 0.06, 0.09, 1.96),
    new THREE.MeshStandardMaterial({ color: PALETTE.ochre, roughness: 0.45, metalness: 0.1 })
  );
  band.position.set(0, BASE_H, 0);
  band.castShadow = true;
  out.add(body, kick, band);

  // Sleek horizontal burgundy & brass `crema lab` nameplate centered on the upper cabinet face
  const plaqueTex = own(createCounterWordmarkPlaqueTexture());
  const plaque = new THREE.Mesh(
    own(new THREE.BoxGeometry(1.48, 0.36, 0.03)),
    own(new THREE.MeshStandardMaterial({ map: plaqueTex, roughness: 0.32, metalness: 0.25 }))
  );
  plaque.position.set(0, 0.72, 0.96);
  out.add(plaque);

  // inner floor and back panel (hides the gelatiere's legs)
  const steel = new THREE.MeshStandardMaterial({ color: PALETTE.steel, roughness: 0.3, metalness: 0.85 });
  const inner = new THREE.Mesh(new THREE.BoxGeometry(COUNTER_W - 0.2, 0.04, 1.7), steel);
  inner.position.set(0, BASE_H + 0.06, 0);
  const back = new THREE.Mesh(
    new THREE.BoxGeometry(COUNTER_W, GLASS_TOP - BASE_H, 0.06),
    // a matte warm grey, darker than the gelato: brighter or metallic, the strip lights made it a peach band
    new THREE.MeshStandardMaterial({ color: '#8c847a', roughness: 0.85, metalness: 0 })
  );
  back.position.set(0, (BASE_H + GLASS_TOP) / 2, -0.95);
  back.receiveShadow = true;
  // the ledge on top, where the gelato is served: honed photographic travertine with brushed brass lip & chrome glass hinges
  const travertineTex = own(loadPbrTexture('travertine_marble.jpg', 3.4, 0.6));
  const ledge = new THREE.Mesh(
    new THREE.BoxGeometry(COUNTER_W, 0.07, 0.75),
    new THREE.MeshStandardMaterial({
      map: travertineTex,
      bumpMap: travertineTex,
      bumpScale: 0.01,
      color: '#f8f0e4',
      roughness: 0.24,
      metalness: 0.04,
    })
  );
  ledge.position.set(0, GLASS_TOP, -0.6);
  ledge.castShadow = true;
  ledge.receiveShadow = true;
  const brassTrim = new THREE.Mesh(
    new THREE.BoxGeometry(COUNTER_W + 0.02, 0.022, 0.03),
    new THREE.MeshStandardMaterial({ color: '#d4a24c', roughness: 0.22, metalness: 0.88 })
  );
  brassTrim.position.set(0, GLASS_TOP + 0.026, -0.225);
  const chromeMat = own(new THREE.MeshStandardMaterial({ color: '#f6f5f2', roughness: 0.1, metalness: 0.96 }));
  for (const hx of [-half + 0.35, -1.8, 1.8, half - 0.35]) {
    const hinge = new THREE.Mesh(own(new THREE.CylinderGeometry(0.022, 0.022, 0.09, 14)), chromeMat);
    hinge.rotation.z = Math.PI / 2;
    hinge.position.set(hx, GLASS_TOP - 0.02, -0.22);
    out.add(hinge);
  }
  // Warm interior showcase LED strip tucked under the canopy front lip
  const vitrineLed = new THREE.Mesh(
    new THREE.BoxGeometry(COUNTER_W - 0.36, 0.018, 0.024),
    new THREE.MeshStandardMaterial({
      color: '#fff7e8',
      emissive: '#ffe3b3',
      emissiveIntensity: 2.2,
      roughness: 0.2,
    })
  );
  vitrineLed.position.set(0, GLASS_TOP - 0.042, -0.24);
  out.add(brassTrim, vitrineLed);

  // grounded contact shadow under the terracotta cabinet
  const counterShadowTex = createShadowTexture();
  disposables.push(counterShadowTex);
  const counterShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(COUNTER_W + 1.4, 3.2),
    new THREE.MeshBasicMaterial({
      map: counterShadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.42,
    })
  );
  counterShadow.rotation.x = -Math.PI / 2;
  counterShadow.position.set(0, 0.008, 0.05);
  out.add(counterShadow);
  // end panes: glass, as in a real vitrine. Solid terracotta, their inner faces showed as slanted
  // red wedges at the edges of the frame, the only lines in the case that were not square to it
  const paneMat = own(
    new THREE.MeshPhysicalMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.1,
      roughness: 0.05,
      depthWrite: false,
    })
  );
  const paneGeo = own(new THREE.BoxGeometry(0.02, GLASS_TOP - BASE_H, 1.9));
  for (const side of [-1, 1]) {
    const cap = new THREE.Mesh(paneGeo, paneMat);
    cap.position.set(side * (half - 0.04), (BASE_H + GLASS_TOP) / 2, 0);
    cap.renderOrder = 2;
    out.add(cap);
  }
  out.add(inner, back, ledge);

  // curved front glass: a quarter of a cylinder lying along the counter
  const glass = new THREE.Mesh(
    new THREE.CylinderGeometry(1.25, 1.25, COUNTER_W - 0.16, 48, 1, true, 0, Math.PI / 2),
    new THREE.MeshPhysicalMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.17 * (0.4 + 0.6 * glare),
      roughness: 0.04,
      clearcoat: 1,
      clearcoatRoughness: 0.03,
      envMapIntensity: 1.6,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  glass.rotation.z = Math.PI / 2;
  glass.rotation.x = Math.PI;
  glass.position.set(0, BASE_H + 0.02, -0.4);
  glass.scale.set(1, 1, 0.75);
  glass.renderOrder = 2;
  out.add(glass);
  // the Lab sweeps a slow light along this glass (see VitrineScene)
  out.userData.glass = glass;
  const glint = new THREE.Mesh(
    glass.geometry,
    new THREE.MeshBasicMaterial({
      map: own(createGlassGlintTexture()),
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      opacity: 0.8 * glare,
      side: THREE.FrontSide,
    })
  );
  glint.rotation.copy(glass.rotation);
  glint.position.copy(glass.position);
  glint.scale.copy(glass.scale).multiplyScalar(1.002);
  glint.renderOrder = 3;
  out.add(glint);
  // a bright edge where the glass meets the cabinet
  const rail = new THREE.Mesh(
    new THREE.CylinderGeometry(0.025, 0.025, COUNTER_W - 0.1, 12),
    new THREE.MeshStandardMaterial({ color: '#f3eee6', roughness: 0.15, metalness: 0.9 })
  );
  rail.rotation.z = Math.PI / 2;
  rail.position.set(0, BASE_H + 0.06, 0.93);
  out.add(rail);
  return out;
}
