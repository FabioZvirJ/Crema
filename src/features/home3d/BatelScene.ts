import * as THREE from 'three';
import { getFlavorLook } from '@/features/lab/scene/flavorLook';
import { createGelatoMaterial } from '@/features/lab/scene/gelatoMaterial';
import {
  BALL_CENTER,
  CONE_H,
  CONE_R,
  VESSEL_TOP,
  buildConeGeometry,
  buildScoopGeometry,
  scoopRestY,
} from '@/features/lab/scene/geometry';
import { springTo, type Spring } from '@/features/lab/scene/math';
import { FrameBudget } from '@/features/lab/scene/frameBudget';
import { CHEF_STATION_X, PALETTE, SERVE_SCALE } from '@/features/lab/scene/set/palette';
import { createStudioEnvironment } from '@/features/lab/scene/studio';
import {
  createCrystalNormal,
  createGelatoSurface,
  createScoopTexture,
  createShadowTexture,
  createWaffleTextures,
  hashString,
} from '@/features/lab/scene/textures';
import { PRESENT_DURATION, SCOOP_DURATION, servePose } from '@/features/lab/experience/serveMotion';
import { buildHouse, type House } from './house';
import { Post } from './post';
import { cameraAt, lampGlowAt } from './journey';

/**
 * "A casa em miniatura": the Batel house as a model, a camera that walks through it as `p` goes
 * from 0 to 1, and the gelatiere serving a cone at the end. Pure function of the scroll progress
 * (plus a slow clock for the little things that breathe), so any moment can be rendered on demand.
 */

export interface BatelOptions {
  readonly flavorIds: ReadonlyArray<string>;
  /** The flavors of the cone that is served, in order. */
  readonly serveIds: ReadonlyArray<string>;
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

const SERVE_AT = { x: 0, y: 2.05, z: -6.22 } as const;
const clamp = THREE.MathUtils.clamp;
/** The performance runs a little slower than in the Lab: here it is watched, not waited for. */
/** The serve follows the scroll, but never faster than this (seconds of choreography per second). */
const SERVE_PACE_MAX = 1.6;
/** Scrolling back up puts things away quicker. */
const SERVE_REWIND_MAX = 4;
const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

export class BatelScene {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(30, 1, 0.5, 120);
  private readonly disposables: Array<{ dispose(): void }> = [];
  private readonly house: House;
  private readonly key: THREE.DirectionalLight;
  private readonly fill: THREE.DirectionalLight;
  private readonly hemi: THREE.HemisphereLight;
  private readonly background = new THREE.Color();
  private readonly served = new THREE.Group();
  private readonly carry: THREE.Mesh;
  private readonly stack: THREE.Mesh[] = [];
  private readonly scoopGeometry = buildScoopGeometry(47);
  private readonly serveIds: ReadonlyArray<string>;
  private readonly materials = new Map<string, THREE.MeshPhysicalMaterial>();
  private readonly surface = createGelatoSurface();
  private readonly crystal = createCrystalNormal();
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
  /** Seconds into the serving performance: it plays in real time once the camera is at the counter. */
  private serveClock = 0;
  private serveTarget = 0;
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

    // the gelato being served, on the ledge behind the glass
    this.served.position.set(SERVE_AT.x, SERVE_AT.y, SERVE_AT.z);
    this.served.scale.setScalar(SERVE_SCALE);
    this.served.add(this.buildCone());
    this.scene.add(this.served);
    this.buildServedShadow();

    const wanted = options.serveIds.filter((id) => options.flavorIds.includes(id));
    this.serveIds = wanted.length > 0 ? wanted : options.flavorIds.slice(0, 2);
    for (const id of this.serveIds) {
      const mesh = new THREE.Mesh(this.scoopGeometry, this.gelatoMaterial(id));
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.rotation.y = (hashString(id) % 628) / 100;
      mesh.visible = false;
      this.served.add(mesh);
      this.stack.push(mesh);
    }
    this.stack.forEach((mesh, i) => {
      mesh.position.set(0, scoopRestY(VESSEL_TOP['casquinha-artesanal'], i), 0);
      if (mesh.morphTargetInfluences) mesh.morphTargetInfluences[0] = i > 0 ? 0.85 : 0;
    });
    this.carry = new THREE.Mesh(this.scoopGeometry, this.gelatoMaterial(this.serveIds[0] ?? 'pistacchio'));
    this.carry.castShadow = true;
    this.carry.visible = false;
    this.scene.add(this.carry);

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

  /** How far the gelatiere is in serving the cone, 0…1 (the second part of the pinned hero). */
  setServe(q: number, immediate = false): void {
    this.serveTarget = clamp(q, 0, 1);
    if (immediate || this.options.reducedMotion) this.serveClock = this.serveTarget * this.serveTotal();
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
    this.scoopGeometry.dispose();
    this.surface.normal.dispose();
    this.surface.roughness.dispose();
    this.crystal.dispose();
    for (const m of this.materials.values()) m.dispose();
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
      springTo(this.walk, this.target, 7.5, dt);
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
    // the gelatiere serves as you scroll, easing towards where the scroll is, never faster than a calm
    // pace (a quick flick plays out over a few seconds instead of jumping)
    const goal = this.serveTarget * this.serveTotal();
    if (this.options.reducedMotion) {
      this.serveClock = goal;
    } else {
      const gap = goal - this.serveClock;
      const cap = (gap > 0 ? SERVE_PACE_MAX : SERVE_REWIND_MAX) * dt;
      const step = gap * (1 - Math.exp(-dt * 2.5));
      this.serveClock += Math.abs(gap) < 0.002 ? gap : clamp(step, -cap, cap);
    }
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
    const shiftY = side ? 0 : 0.13 * (1 - smooth(0.78, 1, p));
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
      // while she serves, the camera leans in a little towards the cone
      cam.position[2] - 0.35 * smooth(0, 1, this.serveClock / this.serveTotal())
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

    // thermal shift as the camera enters from the Curitiba street into the warm salon
    this.key.color.copy(STREET_KEY_COLOR).lerp(SALON_KEY_COLOR, inside * 0.85);
    this.key.intensity = (2.7 - 0.35 * inside) * (1 - 0.55 * this.night);
    this.fill.intensity = (0.65 - 0.12 * inside) * (1 - 0.5 * this.night);
    this.hemi.intensity = 0.38 * (1 - 0.35 * this.night);
    this.scene.environmentIntensity = (0.5 + 0.08 * inside) * (1 - 0.4 * this.night);
    this.background.copy(DAY_SKY).lerp(NIGHT_SKY, this.night * 0.85);
    (this.scene.fog as THREE.Fog).color.copy(this.background);

    // sunlit threshold beam & drifting dust motes visible as you cross the arched doorway
    const beamEnv = smooth(0.24, 0.46, p) * (1 - smooth(0.62, 0.86, p));
    (this.house.sunbeam.material as THREE.MeshBasicMaterial).opacity = 0.24 * beamEnv * open;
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

    this.applyServe();
  }

  private applyServe(): void {
    const tubXs = this.serveIds.map((id) => this.house.tubs.find((t) => t.id === id)?.top.x ?? 0);
    const pose = servePose(this.serveClock, tubXs, CHEF_STATION_X);

    this.stack.forEach((mesh, i) => {
      mesh.visible = i < pose.placed;
    });
    const id = this.serveIds[pose.scoop];
    if (id && (pose.ball > 0 || (pose.placing > 0 && pose.placing < 1))) {
      this.carry.visible = true;
      this.carry.material = this.gelatoMaterial(id);
      const tub = this.house.tubs.find((t) => t.id === id);
      const from = tub
        ? tub.top.clone().add(new THREE.Vector3(0, 0.32, 0))
        : new THREE.Vector3(0, SERVE_AT.y + 0.3, SERVE_AT.z);
      this.served.updateMatrixWorld(true);
      const rest = scoopRestY(VESSEL_TOP['casquinha-artesanal'], pose.scoop) + BALL_CENTER;
      const to = this.served.localToWorld(new THREE.Vector3(0, rest, 0));
      const e = pose.placing < 0.5 ? 4 * pose.placing ** 3 : 1 - (-2 * pose.placing + 2) ** 3 / 2;
      this.carry.position.lerpVectors(from, to, e);
      this.carry.position.y += Math.sin(Math.PI * e) * 0.45;
      const size = pose.placing > 0 ? 1 : pose.ball;
      this.carry.scale.setScalar(SERVE_SCALE * Math.max(0.001, size));
      this.carry.scale.y *= 0.75 + 0.25 * size;
    } else {
      this.carry.visible = false;
    }
  }

  private serveTotal(): number {
    return this.serveIds.length * SCOOP_DURATION + PRESENT_DURATION + 0.01;
  }

  // ================================================================ pieces

  private gelatoMaterial(id: string): THREE.MeshPhysicalMaterial {
    let material = this.materials.get(id);
    if (!material) {
      const look = getFlavorLook(id);
      const map = createScoopTexture(look, hashString(id));
      this.disposables.push(map);
      material = createGelatoMaterial(look, map, this.surface, this.crystal);
      this.materials.set(id, material);
    }
    return material;
  }

  private buildCone(): THREE.Group {
    const group = new THREE.Group();
    const waffle = createWaffleTextures();
    this.disposables.push(waffle.map, waffle.bump);
    const cone = new THREE.Mesh(
      buildConeGeometry(),
      new THREE.MeshStandardMaterial({ map: waffle.map, bumpMap: waffle.bump, bumpScale: 3, roughness: 0.82 })
    );
    cone.castShadow = true;
    const lip = new THREE.Mesh(
      new THREE.TorusGeometry(CONE_R + 0.005, 0.07, 12, 60),
      new THREE.MeshStandardMaterial({ color: '#e0b073', roughness: 0.75 })
    );
    lip.rotation.x = Math.PI / 2;
    lip.position.y = CONE_H;
    const stand = new THREE.Mesh(
      new THREE.CylinderGeometry(0.75, 0.95, 1.2, 32),
      new THREE.MeshStandardMaterial({ color: PALETTE.ochre, roughness: 0.4, metalness: 0.15 })
    );
    stand.position.y = 0.6;
    stand.castShadow = true;
    group.add(cone, lip, stand);
    return group;
  }

  private buildServedShadow(): void {
    const tex = createShadowTexture();
    this.disposables.push(tex);
    const shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(0.9, 0.9),
      new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0.5 })
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.set(SERVE_AT.x, SERVE_AT.y - 0.01, SERVE_AT.z);
    this.scene.add(shadow);
  }
}
