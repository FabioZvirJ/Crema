import * as THREE from 'three';

/**
 * Compiles `object`'s shaders ahead of time, the way the frames will need them.
 *
 * three.js builds a different program for the screen (tone mapped, sRGB) than for a render target
 * (linear, no tone mapping). A scene drawn through post-processing is always drawn into a target,
 * so compiling it for the screen prepares programs that are never used, and the real ones still
 * compile on the first frame that shows the object. With `throughPost`, a target is bound while
 * the programs are created.
 */
export function precompile(
  renderer: THREE.WebGLRenderer,
  object: THREE.Object3D,
  camera: THREE.Camera,
  scene: THREE.Scene,
  throughPost: boolean,
): Promise<unknown> {
  if (!throughPost) return renderer.compileAsync(object, camera, scene).then(() => settle(renderer));
  const target = new THREE.WebGLRenderTarget(1, 1);
  const previous = renderer.getRenderTarget();
  let job: Promise<unknown>;
  renderer.setRenderTarget(target);
  try {
    // the programs are created synchronously here; only their completion is waited for
    job = renderer.compileAsync(object, camera, scene);
  } finally {
    renderer.setRenderTarget(previous);
  }
  return job.finally(() => target.dispose()).then(() => settle(renderer));
}

/**
 * Where the browser cannot compile in parallel, the driver defers the work to the first time a
 * program is used, so the first frame showing an object still stalls on it. Using every program
 * once here (three's first-use check reads its status and logs) makes that wait happen now, in
 * an idle moment, instead of in the middle of a performance.
 */
function settle(renderer: THREE.WebGLRenderer): void {
  for (const program of renderer.info.programs ?? []) program.getUniforms();
}
