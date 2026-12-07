import * as THREE from 'three';

/**
 * The lighting rig of the gelato, in the Crema palette.
 *
 * Instead of a generic room, the reflections come from a small food-photography set: a big warm
 * softbox on the upper left, a hard strip of light behind the gelato for a bright rim, a cream
 * fill from the right, a terracotta card on the floor that bounces warmth under the ball, and a
 * dark, warm room around all of it so highlights have something to stand out against.
 */

interface Panel {
  readonly color: string;
  readonly intensity: number;
  readonly size: readonly [number, number];
  readonly position: readonly [number, number, number];
}

const PANELS: ReadonlyArray<Panel> = [
  // key softbox, upper left, a little in front
  { color: '#fff1dc', intensity: 9, size: [9, 9], position: [-9, 9, 8] },
  // rim strip, behind and to the right, hard and bright
  { color: '#ffe4c8', intensity: 16, size: [2.2, 12], position: [8, 5, -9] },
  // cream fill from the right
  { color: '#f4e6d0', intensity: 2.4, size: [8, 8], position: [11, 3, 4] },
  // overhead, soft
  { color: '#fff7ea', intensity: 3.2, size: [10, 10], position: [0, 13, 0] },
  // terracotta bounce card on the floor
  { color: '#c26a4d', intensity: 1.6, size: [14, 8], position: [0, -6, 6] },
];

export function createStudioEnvironment(renderer: THREE.WebGLRenderer): THREE.Texture {
  const set = new THREE.Scene();

  const room = new THREE.Mesh(
    new THREE.SphereGeometry(30, 24, 16),
    new THREE.MeshBasicMaterial({
      color: new THREE.Color('#2b211c').multiplyScalar(0.7),
      side: THREE.BackSide,
      toneMapped: false,
    })
  );
  set.add(room);

  const disposables: Array<{ dispose(): void }> = [room.geometry, room.material as THREE.Material];
  for (const panel of PANELS) {
    const geometry = new THREE.PlaneGeometry(panel.size[0], panel.size[1]);
    const material = new THREE.MeshBasicMaterial({
      color: new THREE.Color(panel.color).multiplyScalar(panel.intensity),
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(...panel.position);
    mesh.lookAt(0, 3, 0);
    set.add(mesh);
    disposables.push(geometry, material);
  }

  const pmrem = new THREE.PMREMGenerator(renderer);
  const texture = pmrem.fromScene(set, 0.03).texture;
  pmrem.dispose();
  for (const d of disposables) d.dispose();
  return texture;
}

/**
 * Cheap stand-in for light scattering through real gelato: the silhouette edge glows with the
 * flavour's own light tone, the way a thin rim of ice cream lets light through. View-dependent,
 * so it follows the turntable and the camera for free.
 */
export function addSubsurface(
  material: THREE.MeshPhysicalMaterial,
  color: THREE.Color,
  strength = 0.5
): void {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uSssColor = { value: color };
    shader.uniforms.uSssStrength = { value: strength };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying float vScoopY;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvScoopY = transformed.y;');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nuniform vec3 uSssColor;\nuniform float uSssStrength;\nvarying float vScoopY;'
      )
      // Contact shadow: the underside of the ball, pressed onto the cone or the ball below,
      // gets little light. Without it every ball looks pasted on, not resting.
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        float scoopOcclusion = mix(0.6, 1.0, smoothstep(-0.46, 0.12, vScoopY));
        diffuseColor.rgb *= scoopOcclusion;`
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        float sssFres = pow(1.0 - saturate(dot(normalize(normal), normalize(vViewPosition))), 2.2);
        totalEmissiveRadiance *= scoopOcclusion;
        totalEmissiveRadiance += uSssColor * sssFres * uSssStrength * scoopOcclusion;`
      );
  };
  material.customProgramCacheKey = () => 'crema-gelato-sss-ao';
}
