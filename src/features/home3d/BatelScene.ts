import * as THREE from 'three';
import { springTo, type Spring } from '@/features/lab/scene/math';
import { FrameBudget } from '@/features/lab/scene/frameBudget';
import { createStudioEnvironment } from '@/features/lab/scene/studio';
import { loadSalonHDRI } from '@/features/lab/scene/pbrAssets';
import { buildHouse, type House } from './house';
import { Post } from './post';
import { precompile } from './precompile';
import { ROOM_LAMPS, ROOM_LIGHT } from '@/features/lab/scene/set/room';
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
  private finale = 0;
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
  private shadowFrame = 0;
  private wasIdle = false;
  /** When the page last told the scene something (scroll, finale, pointer). */
  private lastInput = 0;
  private hdriSettled = false;
  private lastTextureAt = 0;
  /** From when the frame rate is judged: not while the scene is still loading and compiling. */
  private judgeFrom = Number.POSITIVE_INFINITY;

  constructor(canvas: HTMLCanvasElement, options: BatelOptions) {
    this.options = options;
    // no antialias here: the scene is drawn into the composer's multisampled target, and the canvas
    // itself only ever receives the last full-screen pass (an MSAA backbuffer would be paid for nothing)
    const lowPower = options.lowPower;
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      alpha: false,
      powerPreference: lowPower ? 'low-power' : 'default',
    });
    // the grain and the tilt-shift soften the picture anyway: past 1.25 the extra pixels (each one
    // multisampled, bloomed and graded) cost frames, not detail
    this.renderer.setPixelRatio(lowPower ? 1 : Math.min(window.devicePixelRatio || 1, 1.25));
    this.renderer.toneMapping = ROOM_LIGHT.toneMapping;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    // the sun never moves; only the awnings sway a hair, so the shadow map is redrawn every few
    // frames instead of every frame (see draw)
    this.renderer.shadowMap.autoUpdate = false;

    this.scene.environment = createStudioEnvironment(this.renderer);
    this.scene.environmentIntensity = 0.5;
    if (lowPower) {
      this.hdriSettled = true;
    } else {
      this.cancelHdri = loadSalonHDRI(
        this.renderer,
        (envMap) => {
          const prev = this.scene.environment;
          this.scene.environment = envMap;
          prev?.dispose();
          this.hdriSettled = true;
          if (!this.running) this.render();
        },
        undefined,
        () => {
          this.hdriSettled = true;
        }
      );
    }
    this.background.copy(DAY_SKY);
    this.scene.background = this.background;
    this.scene.fog = new THREE.Fog(DAY_SKY.clone(), 40, 95);

    // the Lab's lighting rule: a near-neutral key and a slightly cool fill, so the warmth comes from
    // the lamps and the materials, not from orange light over orange walls
    // a warmer late-afternoon sun, lower, so it rakes the mycelium relief and casts sculptural shadows
    this.key = new THREE.DirectionalLight(0xffebd6, 2.55);
    this.key.position.set(-13, 8.8, 11.5);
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
    // a soft penumbra: a real sun through a city's haze, not a spotlight on a toy
    this.key.shadow.radius = 4;
    this.key.shadow.normalBias = 0.04;
    this.fill = new THREE.DirectionalLight(0xdce6ff, 0.58);
    this.fill.position.set(10, 6, 8);
    this.hemi = new THREE.HemisphereLight(ROOM_LIGHT.hemiSky, ROOM_LIGHT.hemiGround, 0.36);
    this.scene.add(this.key, this.key.target, this.fill, this.hemi);

    this.house = buildHouse({
      flavorIds: options.flavorIds,
      lowPower: options.lowPower,
      onTexture: () => {
        this.lastTextureAt = performance.now();
        if (!this.running) this.render();
      },
    });
    this.scene.add(this.house.root);

    this.rake.position.set(-3, 3.4, 1.1);
    this.scene.add(this.rake);

    if (!lowPower) {
      this.post = new Post(this.renderer, this.scene, this.camera, { lowPower: false });
    }
    this.apply();
  }

  // ================================================================ public API

  /** Lowers the resolution one notch when the machine cannot keep the frame rate (see FrameBudget). */
  // the hero is all scroll: it steps down as soon as it cannot hold ~52 fps, not only when it crawls
  private readonly budget = new FrameBudget(() => {
    const ratio = this.renderer.getPixelRatio();
    if (ratio <= 1) return this.post?.reduce() ?? false;
    this.renderer.setPixelRatio(Math.max(1, ratio - 0.25));
    this.resize(this.width, this.height);
    return true;
  }, 52);

  resize(width: number, height: number): void {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    this.renderer.setSize(this.width, this.height, false);
    this.post?.setSize(this.width, this.height, this.renderer.getPixelRatio());
    this.camera.aspect = this.width / this.height;
    this.render();
  }

  /**
   * The finale, 0…1: past the end of the walk the vitrine fills the whole screen (the copy column
   * gives way), and the camera leans in a little towards the gelato.
   */
  setFinale(f: number): void {
    this.lastInput = performance.now();
    this.finale = clamp(f, 0, 1);
    if (!this.running) this.render();
  }

  /** Retained for API compatibility; the full-bleed stage stays calmly centered. */
  setCopySide(_side: number): void {
    // no-op
  }

  /** Where in the walk we are, 0…1. `immediate` skips the easing (screenshots, reduced motion). */
  setProgress(p: number, immediate = false): void {
    this.lastInput = performance.now();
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

  /** The pointer, -1…1 on each axis: the wide shots and the finale turn towards it. */
  setPointer(x: number, y: number): void {
    this.lastInput = performance.now();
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

  /**
   * Resolves once the house is fully prepared: the environment and the textures loaded, every
   * texture on the GPU and every material compiled (in parallel where the browser allows), so the
   * walk never stops to build something the first time it comes into view.
   */
  async whenReady(maxWaitMs = 6000): Promise<void> {
    const started = performance.now();
    await new Promise<void>((resolve) => {
      const check = () => {
        const now = performance.now();
        const quiet = now - Math.max(this.lastTextureAt, started) > 350;
        if ((this.hdriSettled && quiet) || now - started > maxWaitMs) resolve();
        else window.setTimeout(check, 100);
      };
      check();
    });
    const seen = new Set<THREE.Texture>();
    this.scene.traverse((object) => {
      const material = (object as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
      if (!material) return;
      for (const m of Array.isArray(material) ? material : [material]) {
        for (const value of Object.values(m)) {
          if (value instanceof THREE.Texture && !seen.has(value)) {
            seen.add(value);
            this.renderer.initTexture(value);
          }
        }
      }
    });
    try {
      await precompile(this.renderer, this.scene, this.camera, this.scene, this.post !== null);
    } catch {
      // compiled on first use instead
    }
    // one full frame through the post chain compiles its passes too
    this.render();
    this.judgeFrom = performance.now() + 1200;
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
    // on demand (not running): always fresh; in the loop: one frame in three is plenty for the sway
    if (!this.running || this.shadowFrame++ % 3 === 0) this.renderer.shadowMap.needsUpdate = true;
    if (this.post) this.post.render(this.time, this.options.reducedMotion);
    else this.renderer.render(this.scene, this.camera);
  }

  // ================================================================ loop

  private readonly tick = (now: number) => {
    if (!this.running) return;
    this.raf = requestAnimationFrame(this.tick);
    if (!this.visible) {
      this.lastFrame = now;
      return;
    }
    // at rest (no scroll, pointer still) only the awnings, the motes and the grain move, all
    // slowly: half the frame rate is enough and frees the GPU for the rest of the page
    const idle = this.isAtRest();
    if (idle && now - this.lastFrame < 31) return;
    const raw = (now - this.lastFrame) / 1000;
    this.lastFrame = now;
    // a resting frame is long on purpose: it says nothing about what the machine can do
    if (!idle && !this.wasIdle && now > this.judgeFrom) this.budget.sample(raw);
    this.wasIdle = idle;
    this.update(clamp(raw, 0, 0.05));
    this.draw();
  };

  private isAtRest(): boolean {
    if (this.options.reducedMotion) return true;
    const settled = (a: number, b: number) => Math.abs(a - b) < 0.002;
    return (
      performance.now() - this.lastInput > 250 &&
      this.walk.x === this.target &&
      this.walk.v === 0 &&
      this.debugShot === null &&
      this.pointer.distanceToSquared(this.pointerTarget) < 1e-5 &&
      settled(this.night, this.open ? 0 : 1) &&
      settled(this.awning, this.open ? 1 : 0)
    );
  }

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

    // camera: hydraulic cinema dolly (always level horizon, zero FPS bob/roll)
    const cam = this.debugShot ?? cameraAt(p);
    const aspect = this.camera.aspect;
    const side = aspect >= 1.2;
    // gentle rightward framing only on the opening title so the house breathes beside the headline
    const titleShift = 1 - smooth(0.06, 0.24, p);
    const shiftX = side ? 0.11 * titleShift : 0;
    const shiftY = side ? 0 : 0.12 * (1 - smooth(0.82, 1, p));
    const widenMax = THREE.MathUtils.lerp(2.7, 2.0, smooth(0.15, 0.4, p));
    const widen = clamp(1.78 / aspect, 1, widenMax) * (1 + Math.abs(shiftX) * 1.2 * titleShift);
    const lens = cam.fov;
    let fov = 2 * THREE.MathUtils.radToDeg(Math.atan(Math.tan(THREE.MathUtils.degToRad(lens / 2)) * widen));
    // a little wider for the last shot, so the whole vitrine fits on a wide screen
    const maxAcross = THREE.MathUtils.degToRad(THREE.MathUtils.lerp(70, 80, smooth(0.86, 1, p)));
    const capped = 2 * THREE.MathUtils.radToDeg(Math.atan(Math.tan(maxAcross / 2) / aspect));
    fov = THREE.MathUtils.lerp(fov, Math.min(fov, capped), smooth(0.38, 0.52, p));
    this.camera.fov = fov;
    this.camera.near = THREE.MathUtils.lerp(3.5, 0.5, smooth(0.18, 0.4, p));
    const wide = 1 - smooth(0.18, 0.42, p);
    const breath = this.options.reducedMotion ? 0 : Math.sin(this.time * 0.35) * 0.16;
    const look = this.finale;
    const stepX = (this.pointer.x * 0.65 + breath * 0.2) * look;
    const stepY = (0.06 - this.pointer.y * 0.12) * look;
    this.camera.position.set(
      cam.position[0] + (this.pointer.x * 0.7 + breath) * wide + stepX,
      cam.position[1] - this.pointer.y * 0.32 * wide + stepY,
      cam.position[2]
    );
    this.camera.lookAt(
      cam.target[0] + stepX + this.pointer.x * 0.1 * look,
      cam.target[1] + stepY - this.pointer.y * 0.18 * look,
      cam.target[2]
    );
    if (shiftX !== 0 || shiftY > 0) {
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
    // the room's own light is settled by the time the camera is through the door
    const inside = smooth(0.3, 0.5, p);
    this.house.open.lamps.forEach((light, i) => {
      light.intensity = ROOM_LAMPS.intensity * lampGlowAt(p, i) * (0.25 + 0.75 * open);
    });
    this.house.open.bulbMaterials.forEach((m, i) => {
      m.emissiveIntensity = 0.15 + 0.85 * lampGlowAt(p, i) * (0.2 + 0.8 * open);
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
    this.key.color.copy(STREET_KEY_COLOR).lerp(ROOM_LIGHT.keyColor, inside);
    // inside, the light settles near the Lab's own (a soft key, a faint fill): the same room has to
    // look the same whichever door you came through, not washed out by day light. No exposure change:
    // here the whole frame is tone mapped at the end, so it would dim the photos (salon, tubs) too
    // (the room's values are shared with the Lab: see set/room)
    const lerp = THREE.MathUtils.lerp;
    this.key.intensity = lerp(2.35, ROOM_LIGHT.keyIntensity, inside) * (1 - 0.55 * this.night);
    this.fill.intensity = lerp(0.65, ROOM_LIGHT.fillIntensity, inside) * (1 - 0.5 * this.night);
    this.hemi.intensity = lerp(0.38, ROOM_LIGHT.hemiIntensity, inside) * (1 - 0.35 * this.night);
    this.scene.environmentIntensity = lerp(0.5, ROOM_LIGHT.environmentIntensity, inside) * (1 - 0.4 * this.night);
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
    this.post?.setBloom(THREE.MathUtils.lerp(0.42, ROOM_LIGHT.bloom, inside) + 0.32 * this.night);
    this.post?.setVignette(THREE.MathUtils.lerp(0.08, ROOM_LIGHT.vignette, inside));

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
      // faint: stronger, it laid a milky band over the gelato
      material.opacity = actAt(p) === 2 && !this.options.reducedMotion ? 0.18 * Math.sin(Math.PI * run) : 0;
      if (material.map) material.map.offset.y = THREE.MathUtils.lerp(-0.7, 0.7, run);
    }

    // 04: the photographed salon (the Lab's own wall) comes up to full brightness as the walk ends
    // there, breathing a hair; it is never pushed past the photo, and the evening dims it
    const invite = smooth(0.82, 0.97, p);
    const pulse = this.options.reducedMotion ? 0 : Math.sin(this.time * 1.1) * 0.02 * invite;
    this.house.labArch.color.setScalar((0.9 + 0.08 * invite + pulse) * (0.55 + 0.45 * open));
  }
}

interface Gait {
  readonly bob: number;
  readonly sway: number;
  readonly roll: number;
  readonly glanceX: number;
  readonly glanceY: number;
}

const NO_GAIT: Gait = { bob: 0, sway: 0, roll: 0, glanceX: 0, glanceY: 0 };

/** Steps from the pavement to the counter (two head bobs per stride, one sway). */
const WALK_STEPS = 9;

/**
 * Someone walking in, not a dolly: from the pavement to the counter (p 0.22…0.53) the head dips a
 * little with every step and sways from foot to foot; crossing the threshold, the eyes go right,
 * to the coffee machine and the shelf, and come back to the vitrine as the walker stops. All of it
 * follows the scroll, not the clock: stop scrolling and the walker stops.
 */
export function walkInGait(p: number): Gait {
  const env = smooth(0.22, 0.27, p) * (1 - smooth(0.46, 0.53, p));
  if (env <= 0) return NO_GAIT;
  const t = (p - 0.22) / (0.53 - 0.22);
  const stride = Math.PI * WALK_STEPS * t;
  // a look to the side while passing through the door, back before the walk ends
  const look = Math.sin(Math.PI * clamp((p - 0.39) / 0.13, 0, 1)) ** 2;
  return {
    bob: -0.05 * env * Math.sin(stride) ** 2,
    sway: 0.035 * env * Math.sin(stride),
    roll: 0.006 * env * Math.sin(stride),
    glanceX: 1.5 * look,
    glanceY: 0.18 * look,
  };
}

