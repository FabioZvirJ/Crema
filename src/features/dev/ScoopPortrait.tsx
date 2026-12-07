import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { getFlavorLook } from '@/features/lab/scene/flavorLook';
import { createStudioEnvironment } from '@/features/lab/scene/studio';
import { createGelatoMaterial } from '@/features/lab/scene/gelatoMaterial';
import { BALL_CENTER, BALL_RADIUS, buildChunkGeometry, buildScoopGeometry } from '@/features/lab/scene/geometry';
import {
  createCrystalNormal,
  createGelatoSurface,
  createScoopTexture,
  createShadowTexture,
  hashString,
  mulberry32,
} from '@/features/lab/scene/textures';

/**
 * Dev-only photo studio (`/?bench=portrait`): renders one ball of each flavor with the same
 * camera, light and shadow, on a transparent background, so every flavor card on the site is
 * shot the same way. `window.__portrait.render(id)` draws one; screenshot tooling saves it.
 */

declare global {
  interface Window {
    __portrait?: { render: (flavorId: string) => void };
  }
}

const SIZE = 960;

export function ScoopPortrait() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    // the photos are cut out: nothing of the page may show behind the canvas
    document.documentElement.style.background = 'transparent';
    document.body.style.background = 'transparent';
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(1);
    renderer.setSize(SIZE, SIZE, false);
    renderer.setClearColor(0x000000, 0);
    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;

    const scene = new THREE.Scene();
    scene.environment = createStudioEnvironment(renderer);
    scene.environmentIntensity = 0.62;

    const camera = new THREE.PerspectiveCamera(22, 1, 0.5, 60);
    camera.position.set(0, 3.0, 7.7);
    camera.lookAt(0, 0.42, 0);

    const key = new THREE.DirectionalLight(0xfff0dc, 3.4);
    key.position.set(2.0, 9.5, 3.0);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    Object.assign(key.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3, near: 1, far: 30 });
    key.shadow.bias = -0.0004;
    key.shadow.normalBias = 0.02;
    const rim = new THREE.DirectionalLight(0xffe0cc, 2.0);
    rim.position.set(-6, 5, -5);
    const fill = new THREE.DirectionalLight(0xfff4e6, 0.5);
    fill.position.set(-3, 2, 6);
    scene.add(key, rim, fill);

    // a soft contact shadow, so every ball sits on the card instead of floating
    const shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(2.3, 2.3),
      new THREE.MeshBasicMaterial({ map: createShadowTexture(), transparent: true, depthWrite: false, opacity: 0.75 })
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = -0.33;
    scene.add(shadow);
    // the key light's shadow, caught on an invisible floor
    const floor = new THREE.Mesh(new THREE.CircleGeometry(1.25, 48), new THREE.ShadowMaterial({ opacity: 0.14 }));
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.325;
    floor.receiveShadow = true;
    scene.add(floor);

    const surface = createGelatoSurface();
    const crystal = createCrystalNormal();
    const chunkGeometry = buildChunkGeometry();
    const subject = new THREE.Group();
    scene.add(subject);

    const render = (flavorId: string) => {
      subject.clear();
      const look = getFlavorLook(flavorId);
      const seed = hashString(flavorId);
      const map = createScoopTexture(look, seed);
      const material = createGelatoMaterial(look, map, surface, crystal);
      const ball = new THREE.Mesh(buildScoopGeometry(seed % 97), material);
      ball.castShadow = true;
      ball.receiveShadow = true;
      // every ball turned so its curl faces the same way
      ball.rotation.y = -0.5;
      subject.add(ball);

      // a few pieces of the real ingredient resting on top
      const colors = (look.bits ?? []).filter((b) => b.shape === 'chunk').map((b) => b.color);
      if (colors.length > 0) {
        const rand = mulberry32(seed + 7);
        const count = 7;
        const pieces = new THREE.InstancedMesh(
          chunkGeometry,
          new THREE.MeshStandardMaterial({ roughness: 0.6, flatShading: true }),
          count
        );
        const dummy = new THREE.Object3D();
        const color = new THREE.Color();
        for (let i = 0; i < count; i += 1) {
          const phi = 0.1 + rand() * 0.75;
          const theta = rand() * Math.PI * 2;
          const r = BALL_RADIUS + 0.01;
          dummy.position.set(
            r * Math.sin(phi) * Math.cos(theta),
            BALL_CENTER + r * Math.cos(phi),
            r * Math.sin(phi) * Math.sin(theta)
          );
          dummy.rotation.set(rand() * 6, rand() * 6, rand() * 6);
          dummy.scale.setScalar(0.07 + rand() * 0.06);
          dummy.updateMatrix();
          pieces.setMatrixAt(i, dummy.matrix);
          pieces.setColorAt(i, color.set(colors[Math.floor(rand() * colors.length)]!));
        }
        pieces.castShadow = true;
        subject.add(pieces);
      }
      renderer.render(scene, camera);
    };

    window.__portrait = { render };
    return () => {
      delete window.__portrait;
      renderer.dispose();
    };
  }, []);

  return (
    <div style={{ position: 'fixed', inset: 0, display: 'grid', placeItems: 'start', background: 'transparent' }}>
      <canvas ref={canvasRef} width={SIZE} height={SIZE} style={{ width: SIZE, height: SIZE }} />
    </div>
  );
}
