import * as THREE from 'three';
import { springTo, type Spring } from '@/features/lab/scene/math';
import { FrameBudget } from '@/features/lab/scene/frameBudget';
import { createStudioEnvironment } from '@/features/lab/scene/studio';
import { loadSalonHDRI } from '@/features/lab/scene/pbrAssets';
import { buildHouse, type House } from './house';
import { Post } from './post';
import { actAt, cameraAt, lampGlowAt } from './journey';

/**
 * "A casa em miniatura": the Batel house as a model and a camera that walks through it as `p` goes
 * from 0 to 1. Pure function of the scroll progress (plus a slow clock for the little things that
 * breathe), so any moment can be rendered on demand.
 */

export interface BatelOptions {
  readonly flavorIds: ReadonlyArray<string>;
  readonly reducedMotion: boolean;
  readonly lowPower: boolean;
}

/**
 * The page's cream, but as it must be BEFORE the tone mapping of the composer, so that it comes
 * out as exactly --bg-cream, #f4ede4 (linear RGB; solved for NeutralToneMapping). The canvas then melts into
 * the page around it.
 */
const DAY_SKY = new THREE.Color().setRGB(1.1584, 1.0856, 0.996);
const NIGHT_SKY = new THREE.Color('#5d5566');
const STREET_KEY_COLOR = new THREE.Color(0xfff4ea);
const SALON_KEY_COLOR = new THREE.Color(0xffebd0);

const clamp = THREE.MathUtils.clamp;
const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

export class BatelScene {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(30, 1, 0.5, 120);
  private readonly disposables: Array<{ dispose(): void }> = [];
  private cancelHdri: (() => void) | null = null;
  private readonly house: House;
  private readonly key: THREE.DirectionalLight;
  private readonly fill: THREE.DirectionalLight;
  private readonly hemi: THREE.HemisphereLight;
  private readonly background = new THREE.Color();
  /** A low warm light that grazes the facade, so the pressed relief of the panels reads. */
  private readonly rake = new THREE.PointLight(0xffe6c4, 0, 9, 1.4);
  private readonly options: BatelOptions;
  private post: Post | null = null;
  private debugShot: { position: [number, number, number]; target: [number, number, number]; fov: number } | null = null;

  private width = 1;
  private height = 1;
  private target = 0;
  private shown = 0;
  private readonly walk: Spring = { x: 0, v: 0 };
  private open = true;
  private night = 0;
  private pointerTarget = new THREE.Vector2();
  private pointer = new THREE.Vector2();
  private awning = 1;
  private time = 0;
  private raf = 0;
  private running = false;
  private lastFrame = 0;
  private visible = true;

  constructor(canvas: HTMLCanvasElement, options: BatelOptions) {
    this.options = options;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, options.lowPower ? 1.25 : 1.75));
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    this.scene.environment = createStudioEnvironment(this.renderer);
    this.scene.environmentIntensity = 0.5;
    this.cancelHdri = loadSalonHDRI(this.renderer, (envMap) => {
      const prev = this.scene.environment;
      this.scene.environment = envMap;
      prev?.dispose();
      if (!this.running) this.render();
    });
    this.background.copy(DAY_SKY);
    this.scene.background = this.background;
    this.scene.fog = new THREE.Fog(DAY_SKY.clone(), 40, 95);

    // the Lab's lighting rule: a near-neutral key and a slightly cool fill, so the warmth comes from
    // the lamps and the materials, not from orange light over orange walls
    this.key = new THREE.DirectionalLight(0xfff4ea, 2.7);
    this.key.position.set(-9, 15, 13);
    this.key.target.position.set(0, 1.5, -3);
    this.key.castShadow = true;
    const shadowSize = options.lowPower ? 1024 : 2048;
    this.key.shadow.mapSize.set(shadowSize, shadowSize);
    const sc = this.key.shadow.camera;
    sc.left = -12;
    sc.right = 12;
    sc.top = 10;
    sc.bottom = -8;
    sc.near = 2;
    sc.far = 48;
    this.key.shadow.bias = -0.0005;
    this.key.shadow.normalBias = 0.04;
    this.fill = new THREE.DirectionalLight(0xe2e8ff, 0.65);
    this.fill.position.set(10, 6, 8);
    this.hemi = new THREE.HemisphereLight(0xf2f2ff, 0xb08a6c, 0.38);
    this.scene.add(this.key, this.key.target, this.fill, this.hemi);

    this.house = buildHouse({
      flavorIds: options.flavorIds,
      lowPower: options.lowPower,
      onTexture: () => {
        if (!this.running) this.render();
      },
    });
    this.scene.add(this.house.root);

    this.rake.position.set(-3, 3.4, 1.1);
    this.scene.add(this.rake);

    this.post = new Post(this.renderer, this.scene, this.camera, { lowPower: options.lowPower });
    this.apply();
  }

  // ================================================================ public API

  /** Lowers the resolution one notch when the machine cannot keep the frame rate (see FrameBudget). */
  private readonly budget = new FrameBudget(() => {
    const ratio = this.renderer.getPixelRatio();
    if (ratio <= 1) return false;
    this.renderer.setPixelRatio(Math.max(1, ratio - 0.25));
    this.resize(this.width, this.height);
    return true;
  });

  resize(width: number, height: number): void {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    this.renderer.setSize(this.width, this.height, false);
    this.post?.setSize(this.width, this.height, this.renderer.getPixelRatio());
    this.camera.aspect = this.width / this.height;
    this.render();
  }

  /** Where in the walk we are, 0…1. `immediate` skips the easing (screenshots, reduced motion). */
  setProgress(p: number, immediate = false): void {
    this.target = clamp(p, 0, 1);
    if (immediate || this.options.reducedMotion) {
      this.shown = this.target;
      this.walk.x = this.target;
      this.walk.v = 0;
    }
    if (!this.running) this.render();
  }

  /** Whether the house is open now: the lamps, the sign and the awnings follow it. */
  setOpen(open: boolean, boardLines?: ReadonlyArray<string>): void {
    this.open = open;
    if (boardLines) this.house.setBoard(boardLines);
  }

  /** Dev only: holds the camera on a fixed shot (close-ups of the set). */
  setDebugShot(shot: { position: [number, number, number]; target: [number, number, number]; fov: number } | null): void {
    this.debugShot = shot;
  }

  /** The pointer, -1…1 on each axis: the wide shots turn a little towards it. */
  setPointer(x: number, y: number): void {
    if (this.options.reducedMotion) return;
    this.pointerTarget.set(clamp(x, -1, 1), clamp(y, -1, 1));
  }

  /** Pauses the work while the canvas is off screen. */
  setVisible(visible: boolean): void {
    this.visible = visible;
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.lastFrame = performance.now();
    this.raf = requestAnimationFrame(this.tick);
  }

  stop(): void {
    this.running = false;
    cancelAnimationFrame(this.raf);
  }

  /** Steps the clock by `seconds` and renders (deterministic, for tests and screenshots). */
  advance(seconds: number): void {
    let left = seconds;
    while (left > 0) {
      const dt = Math.min(1 / 60, left);
      this.update(dt);
      left -= dt;
    }
    this.render();
  }

  render(): void {
    this.apply();
    this.draw();
  }

  /** Render cost, for the budget checks (dev bench). */
  stats(): { calls: number; triangles: number; geometries: number; textures: number } {
    const { render, memory } = this.renderer.info;
    return { calls: render.calls, triangles: render.triangles, geometries: memory.geometries, textures: memory.textures };
  }

  /** Debug: how many meshes of each material there are, biggest first. */
  census(): Array<{ material: string; meshes: number; instanced: number; tris: number }> {
    const by = new Map<string, { meshes: number; instanced: number; tris: number }>();
    this.scene.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      const mat = Array.isArray(mesh.material) ? mesh.material[0]! : mesh.material;
      const key = `${mat.type}:${(mat as THREE.MeshStandardMaterial).color?.getHexString() ?? ''}:${mat.name}`;
      const row = by.get(key) ?? { meshes: 0, instanced: 0, tris: 0 };
      row.meshes += 1;
      const g = mesh.geometry;
      row.tris += ((g.index ? g.index.count : g.attributes.position!.count) / 3) * ((mesh as THREE.InstancedMesh).count ?? 1);
      if ((mesh as THREE.InstancedMesh).isInstancedMesh) row.instanced += 1;
      by.set(key, row);
    });
    return [...by.entries()].map(([material, v]) => ({ material, ...v })).sort((a, b) => b.meshes - a.meshes);
  }

  dispose(): void {
    this.stop();
    this.cancelHdri?.();
    this.post?.dispose();
    this.scene.traverse((object) => {
      const mesh = object as THREE.Mesh;
      if (mesh.isMesh) {
        mesh.geometry?.dispose();
        const material = mesh.material as THREE.Material | THREE.Material[];
        for (const m of Array.isArray(material) ? material : [material]) m.dispose();
      }
    });
    for (const item of this.house.disposables) item.dispose();
    for (const item of this.disposables) item.dispose();
    this.scene.environment?.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }

  private draw(): void {
    if (this.post) this.post.render(this.time, this.options.reducedMotion);
    else this.renderer.render(this.scene, this.camera);
  }

  // ================================================================ loop

  private readonly tick = (now: number) => {
    if (!this.running) return;
    const raw = (now - this.lastFrame) / 1000;
    const dt = clamp(raw, 0, 0.05);
    this.lastFrame = now;
    if (this.visible) {
      this.budget.sample(raw);
      this.update(dt);
      this.draw();
    }
    this.raf = requestAnimationFrame(this.tick);
  };

  private update(dt: number): void {
    this.time += dt;
    // the camera follows the scroll on a critically damped spring: it eases into motion when you
    // start scrolling and eases out when you stop, never snapping and never overshooting
    if (this.options.reducedMotion) {
      this.walk.x = this.target;
      this.walk.v = 0;
    } else {
      // Adaptive spring: silky on slow scroll, responsive on fast jumps so the camera never trails the copy
      const gap = Math.abs(this.target - this.walk.x);
      const omega = gap > 0.12 ? 17 : gap > 0.04 ? 12.5 : 8.5;
      springTo(this.walk, this.target, omega, dt);
      if (Math.abs(this.target - this.walk.x) < 0.0002 && Math.abs(this.walk.v) < 0.0005) {
        this.walk.x = this.target;
        this.walk.v = 0;
      }
    }
    this.shown = this.walk.x;
    const settle = 1 - Math.exp(-dt * 2.2);
    this.night += ((this.open ? 0 : 1) - this.night) * settle;
    this.awning += ((this.open ? 1 : 0) - this.awning) * settle;
    this.pointer.lerp(this.pointerTarget, 1 - Math.exp(-dt * 3));
    this.apply();
  }

  // ================================================================ one moment

  private apply(): void {
    const p = this.shown;

    // camera
    const cam = this.debugShot ?? cameraAt(p);
    const aspect = this.camera.aspect;
    // the shot must keep the house whole: widen the lens on narrow screens, and when the house is
    // pushed aside to make room for the copy
    const side = aspect >= 1.2;
    // the copy keeps the left column from start to end, so the scene always leans right
    const shiftX = side ? 0.13 + 0.03 * smooth(0.25, 0.5, p) : 0;
    const shiftY = side ? 0 : 0.13 * (1 - 0.5 * smooth(0.86, 1, p));
    // the whole-house shot needs more room on a phone than the shots inside
    const widenMax = THREE.MathUtils.lerp(2.9, 2.1, smooth(0.15, 0.4, p));
    const widen = clamp(1.78 / aspect, 1, widenMax) * (1 + shiftX * 1.5 * (1 - smooth(0.15, 0.4, p)));
    const fov =
      2 * THREE.MathUtils.radToDeg(Math.atan(Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)) * widen));
    this.camera.fov = fov;
    // far from the house nothing is close, so a farther near plane gives the depth buffer its precision
    // back (the coplanar floors would flicker as the camera breathes); it opens up as the camera walks in
    this.camera.near = THREE.MathUtils.lerp(4, 0.5, smooth(0.2, 0.42, p));
    // the wide shots breathe and turn a little towards the pointer; the walk-in shots hold still
    const wide = 1 - smooth(0.2, 0.45, p);
    const breath = this.options.reducedMotion ? 0 : Math.sin(this.time * 0.35) * 0.22;
    this.camera.position.set(
      cam.position[0] + (this.pointer.x * 0.9 + breath) * wide,
      cam.position[1] - this.pointer.y * 0.4 * wide,
      cam.position[2]
    );
    this.camera.lookAt(...cam.target);
    // the copy sits beside the house on wide screens (the house moves right while the title is
    // up), and above it on phones (the house moves up)
    if (shiftX > 0 || shiftY > 0) {
      this.camera.setViewOffset(
        this.width,
        this.height,
        -this.width * shiftX,
        this.height * shiftY,
        this.width,
        this.height
      );
    } else {
      this.camera.clearViewOffset();
    }
    this.camera.updateProjectionMatrix();

    // lamps, sign and gentle breeze on the awnings
    const open = 1 - this.night;
    const inside = smooth(0.32, 0.68, p);
    this.house.open.lamps.forEach((light, i) => {
      light.intensity = 2.45 * lampGlowAt(p, i) * (0.25 + 0.75 * open);
    });
    this.house.open.bulbMaterials.forEach((m, i) => {
      m.emissiveIntensity = 0.15 + 2.35 * lampGlowAt(p, i) * (0.2 + 0.8 * open);
    });
    this.house.open.sign.emissiveIntensity = 0.12 + 0.9 * open;
    this.house.open.awnings.forEach((pivot, i) => {
      const rest = pivot.userData.rest as number;
      const breeze = this.options.reducedMotion
        ? 0
        : Math.sin(this.time * 0.95 + i * 1.4) * 0.022 + this.pointer.x * 0.03 * wide;
      pivot.rotation.x = rest * (0.12 + 0.88 * this.awning) + breeze;
    });

    // thermal & contrast shift as the camera enters from the Curitiba street into the warm salon:
    // quieter ambient fill + richer IBL studio softboxes make the vitrine gelato gleam like food photography
    this.key.color.copy(STREET_KEY_COLOR).lerp(SALON_KEY_COLOR, inside * 0.9);
    this.key.intensity = (2.7 - 0.55 * inside) * (1 - 0.55 * this.night);
    this.fill.intensity = (0.65 - 0.34 * inside) * (1 - 0.5 * this.night);
    this.hemi.intensity = (0.38 - 0.14 * inside) * (1 - 0.35 * this.night);
    this.scene.environmentIntensity = (0.5 + 0.28 * inside) * (1 - 0.4 * this.night);
    this.background.copy(DAY_SKY).lerp(NIGHT_SKY, this.night * 0.85);
    (this.scene.fog as THREE.Fog).color.copy(this.background);

    // sunlit threshold beam & drifting dust motes visible as you cross the arched doorway
    // kept delicate so it never washes out the vitrine colors or left-side typography
    const beamEnv = smooth(0.24, 0.46, p) * (1 - smooth(0.58, 0.78, p));
    (this.house.sunbeam.material as THREE.MeshBasicMaterial).opacity = 0.08 * beamEnv * open;
    const moteEnv = smooth(0.3, 0.55, p) * (0.35 + 0.65 * open);
    (this.house.motes.material as THREE.PointsMaterial).opacity = 0.52 * moteEnv;
    if (!this.options.reducedMotion) {
      this.house.motes.position.y = Math.sin(this.time * 0.4) * 0.12;
      this.house.motes.rotation.y = Math.sin(this.time * 0.15) * 0.06;
    }

    // steam over the little cup reacts softly to cursor movement
    this.house.steam.forEach((sprite) => {
      const t = (this.time * 0.22 + (sprite.userData.phase as number)) % 1;
      sprite.position.y = 1.3 + t * 0.8;
      sprite.position.x =
        3.4 + Math.sin(t * 5 + (sprite.userData.phase as number) * 6) * 0.06 + this.pointer.x * 0.08 * t * wide;
      const m = sprite.material as THREE.SpriteMaterial;
      m.opacity = 0.42 * Math.sin(Math.PI * t) * open;
      sprite.scale.setScalar(0.25 + t * 0.35);
    });

    // miniature tilt-shift & lens chroma fade as the camera enters; bloom & vignette warm up inside
    this.post?.setTilt(1 - smooth(0.2, 0.5, p));
    this.post?.setBloom(0.42 + 0.22 * inside + 0.32 * this.night);
    this.post?.setVignette(0.08 + 0.14 * inside);

    this.applyActs(p, open, wide);
  }

  /** The light of each act: on the facade, along the glass, and in the arch of the lab. */
  private applyActs(p: number, open: number, wide: number): void {
    // 01: the grazing light crosses the facade, following the pointer while the house is still far
    const street = (1 - smooth(0.24, 0.36, p)) * open;
    const along = smooth(0.04, 0.24, p);
    const drift = this.options.reducedMotion ? 0 : Math.sin(this.time * 0.45) * 1.2 * (1 - along);
    this.rake.position.x = THREE.MathUtils.lerp(-4.6 + this.pointer.x * 3 * wide + drift, 1.5, along);
    this.rake.intensity = (7 + 9 * smooth(0.08, 0.18, p)) * street;

    // 03: a sheen runs along the curved glass, a step ahead of the travelling
    const sweep = this.house.sweep;
    if (sweep) {
      const run = smooth(0.58, 0.84, p);
      const material = sweep.material as THREE.MeshBasicMaterial;
      material.opacity = actAt(p) === 2 && !this.options.reducedMotion ? 0.5 * Math.sin(Math.PI * run) : 0;
      if (material.map) material.map.offset.y = THREE.MathUtils.lerp(-0.7, 0.7, run);
    }

    // 04: the salon backdrop warms subtly, inviting you into the lab without ever blowing out highlights
    const invite = smooth(0.82, 0.97, p);
    const pulse = this.options.reducedMotion ? 0 : Math.sin(this.time * 1.1) * 0.03 * invite;
    this.house.labArch.emissiveIntensity = 0.36 + 0.16 * invite + pulse;
  }
}
