import * as THREE from 'three';
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

const BASE = import.meta.env.BASE_URL ?? '/';

function assetUrl(relativePath: string): string {
  const clean = relativePath.replace(/^\/+/, '');
  return `${BASE.endsWith('/') ? BASE : `${BASE}/`}${clean}`;
}

/**
 * Loads a real CC0 equirectangular HDRI (`/env/salon.hdr`) through PMREMGenerator so every
 * metallic, glass, ceramic, and wet gelato clearcoat surface reflects authentic warm cafe light.
 * Falls back silently to the procedural studio environment if unavailable (e.g., offline/jsdom).
 */
export function loadSalonHDRI(
  renderer: THREE.WebGLRenderer,
  onReady: (envMap: THREE.Texture) => void,
  path = 'env/salon.hdr',
  onFail?: () => void
): () => void {
  let cancelled = false;
  const loader = new HDRLoader();
  loader.load(
    assetUrl(path),
    (hdrTexture) => {
      if (cancelled) {
        hdrTexture.dispose();
        return;
      }
      const pmrem = new THREE.PMREMGenerator(renderer);
      pmrem.compileEquirectangularShader();
      const envMap = pmrem.fromEquirectangular(hdrTexture).texture;
      hdrTexture.dispose();
      pmrem.dispose();
      onReady(envMap);
    },
    undefined,
    () => {
      // Silent fallback: procedural studio environment remains active.
      if (!cancelled) onFail?.();
    }
  );
  return () => {
    cancelled = true;
  };
}

/**
 * Loads a photographic PBR texture from `public/textures/` with RepeatWrapping & anisotropy.
 */
export function loadPbrTexture(
  filename: string,
  repeatX = 1,
  repeatY = 1,
  onLoad?: () => void
): THREE.Texture {
  const loader = new THREE.TextureLoader();
  const tex = loader.load(
    // served as WebP, built from the JPEG source by the Vite plugin (see vite.config.ts)
    assetUrl(`textures/${filename.replace(/\.jpe?g$/i, '.webp')}`),
    () => {
      onLoad?.();
    },
    undefined,
    () => undefined
  );
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 8;
  return tex;
}

export interface OptionalGlbOptions {
  readonly scale?: number;
  readonly position?: readonly [number, number, number];
  readonly rotationY?: number;
  readonly onLoaded?: (scene: THREE.Group) => void;
}

/**
 * Optional GLTF/GLB asset pipeline: if a custom sculpted Blender `.glb` file is placed inside
 * `public/models/<filename>`, it is loaded with shadows & PBR environment reflections enabled
 * and mounted automatically in place of the high-poly procedural fallback.
 */
export function loadOptionalGlb(
  filename: string,
  targetGroup: THREE.Group,
  fallbackGroup: THREE.Object3D,
  options: OptionalGlbOptions = {}
): () => void {
  let cancelled = false;
  const loader = new GLTFLoader();
  loader.load(
    assetUrl(`models/${filename}`),
    (gltf) => {
      if (cancelled) return;
      const model = gltf.scene;
      model.traverse((child) => {
        const mesh = child as THREE.Mesh;
        if (!mesh.isMesh) return;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
      });
      if (options.scale !== undefined) model.scale.setScalar(options.scale);
      if (options.position) model.position.set(...options.position);
      if (options.rotationY !== undefined) model.rotation.y = options.rotationY;
      fallbackGroup.visible = false;
      targetGroup.add(model);
      options.onLoaded?.(model);
    },
    undefined,
    () => {
      // No custom .glb placed in public/models/: keep the high-detail procedural model visible.
    }
  );
  return () => {
    cancelled = true;
  };
}
