import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Draw calls are what a phone feels first. The house is a model that never moves (except the
 * gelatiere, the awnings and the lamps), so every static mesh that shares a material with others
 * is baked into one mesh per material. Meshes under `keep` stay as they are.
 *
 * Returns the merged geometries (the caller owns them).
 */
/** Two materials that look and light the same count as one (several builders make their own). */
function fingerprint(m: THREE.Material): string {
  const x = m as THREE.MeshStandardMaterial & THREE.MeshPhysicalMaterial;
  return [
    m.type,
    x.color?.getHexString(),
    x.roughness,
    x.metalness,
    x.map?.uuid,
    x.bumpMap?.uuid,
    x.bumpScale,
    x.normalMap?.uuid,
    x.emissive?.getHexString(),
    x.emissiveIntensity,
    x.emissiveMap?.uuid,
    x.vertexColors,
    m.side,
    m.transparent,
    m.opacity,
    m.alphaTest,
    m.depthWrite,
    x.sheen,
    x.clearcoat,
    x.transmission,
  ].join('~');
}

export function mergeStatic(root: THREE.Object3D, keep: ReadonlyArray<THREE.Object3D>): THREE.BufferGeometry[] {
  root.updateMatrixWorld(true);
  const groups = new Map<string, THREE.Mesh[]>();

  const isKept = (o: THREE.Object3D): boolean => {
    for (let p: THREE.Object3D | null = o; p; p = p.parent) if (keep.includes(p)) return true;
    return false;
  };

  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || (mesh as THREE.InstancedMesh).isInstancedMesh || isKept(mesh)) return;
    // boxes and extrusions carry draw groups even with a single material: those are fine
    if (Array.isArray(mesh.material) || !mesh.visible) return;
    const g = mesh.geometry;
    if (Object.keys(g.morphAttributes).length > 0) return;
    const signature = Object.keys(g.attributes).sort().join(',') + (g.index ? '|i' : '|n');
    const key = [
      fingerprint(mesh.material),
      signature,
      mesh.castShadow ? 1 : 0,
      mesh.receiveShadow ? 1 : 0,
      mesh.renderOrder,
    ].join('/');
    const list = groups.get(key) ?? [];
    list.push(mesh);
    groups.set(key, list);
  });

  const made: THREE.BufferGeometry[] = [];
  for (const meshes of groups.values()) {
    if (meshes.length < 2) continue;
    const parts = meshes.map((m) => {
      const clone = m.geometry.clone();
      clone.clearGroups();
      clone.applyMatrix4(m.matrixWorld);
      return clone;
    });
    const merged = mergeGeometries(parts, false);
    for (const part of parts) part.dispose();
    if (!merged) continue;
    const first = meshes[0]!;
    const out = new THREE.Mesh(merged, first.material);
    out.castShadow = first.castShadow;
    out.receiveShadow = first.receiveShadow;
    out.renderOrder = first.renderOrder;
    root.add(out);
    for (const m of meshes) m.removeFromParent();
    made.push(merged);
  }
  return made;
}
