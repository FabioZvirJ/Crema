import * as THREE from 'three';
import { getFlavorLook } from '../scene/flavorLook';
import { createStudioEnvironment } from '../scene/studio';
import { loadPbrTexture, loadSalonHDRI } from '../scene/pbrAssets';
import { createGelatoMaterial } from '../scene/gelatoMaterial';
import {
  BALL_CENTER,
  CONE_H,
  CONE_R,
  VESSEL_TOP,
  buildConeGeometry,
  buildCupGeometry,
  buildScoopGeometry,
  scoopRestY,
} from '../scene/geometry';
import {
  createCrystalNormal,
  createCupTexture,
  createGelatoSurface,
  createScoopTexture,
  createShadowTexture,
  createWaffleTextures,
  hashString,
} from '../scene/textures';
import {
  CHEF_STATION_X,
  COUNTER_W,
  GLASS_TOP,
  LEDGE_Z,
  PALETTE,
  SERVE_SCALE,
  STATION_X,
} from '../scene/set/palette';
import { damp } from '../scene/math';
import { FrameBudget } from '../scene/frameBudget';
import { createKitchen, createLamps, createPothos, createWallSconce } from '../scene/set/props';
import { createCounter, createGlassSweep } from '../scene/set/counter';
import { createSweepTexture } from '../scene/set/textures';
import { createNicheBackdropTexture } from '../scene/set/brandTextures';
import { createTubRow, type Tub } from '../scene/set/tubs';
import { createColdMist, createPuffTexture, type ColdMist } from '../scene/set/mist';
import { serveDuration, servePose } from './serveMotion';

/**
 * "Entrar no laboratório": the inside of the Batel house. A curved-glass vitrine with two rows of
 * heaped gelato tubs, a cacos floor, a vaulted niche on the back wall, and a small, round
 * gelatiere behind the counter who scoops every ball you choose and sets it on your cone.
 *
 * Everything is procedural (no model files). The performance itself lives in `serveMotion`.
 */

export type ServeVessel = 'cone' | 'cup';

export interface TubPoint {
  readonly id: string;
  /** CSS pixels, relative to the canvas. */
  readonly x: number;
  readonly y: number;
  readonly visible: boolean;
}

export interface VitrineSceneOptions {
  readonly flavorIds: ReadonlyArray<string>;
  /** Flavors out of the vitrine today: their tubs wait under a steel lid and cannot be picked. */
  readonly unavailableIds?: ReadonlyArray<string>;
  readonly reducedMotion: boolean;
  readonly onLayout?: (points: ReadonlyArray<TubPoint>) => void;
  readonly onHover?: (id: string | null) => void;
  readonly onPick?: (id: string) => void;
  readonly onServeStep?: (step: 'dip' | 'place', scoopIndex: number) => void;
  readonly onServeEnd?: () => void;
}

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

export class VitrineScene {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(30, 1, 0.5, 80);
  private readonly options: VitrineSceneOptions;
  private readonly disposables: Array<{ dispose(): void }> = [];
  private readonly raycaster = new THREE.Raycaster();
  private readonly pointer = new THREE.Vector2();

  private readonly tubs: Tub[] = [];
  private readonly served = new THREE.Group();
  private readonly cone: THREE.Group;
  private readonly cup: THREE.Group;
  private readonly carry: THREE.Mesh;
  private readonly stack: THREE.Mesh[] = [];

  private readonly scoopGeometry = buildScoopGeometry(47);
  private readonly surface = createGelatoSurface();
  private readonly crystal = createCrystalNormal();
  private readonly gelatoMaterials = new Map<string, THREE.MeshPhysicalMaterial>();
  private readonly moundMaterials = new Map<string, THREE.MeshPhysicalMaterial>();

  private vessel: ServeVessel = 'cone';
  private selection: string[] = [];
  private hovered: string | null = null;
  private serveT = -1;
  private serveIds: string[] = [];
  private serveEnded = false;
  private lastStepKey = '';

  private width = 1;
  private height = 1;
  private cameraX = 0;
  private serveFocusX = STATION_X;
  /** 0…1: smooth close-up dolly onto the served gelato when ready. */
  private dolly = 0;
  private dollyTarget = 0;
  /** 0…1: the camera leans in towards the tub under the pointer, so the gelato is seen up close. */
  private lean = 0;
  private leanX = 0;
  private parallaxTargetX = 0;
  private parallaxTargetY = 0;
  private parallaxX = 0;
  private parallaxY = 0;
  /** 0…1: the camera walks in from the door when the room first opens. */
  private intro = 0;
  private time = 0;
  /** The pendant lamps, swinging a hair on their long cords. */
  private readonly lamps = createLamps();
  /** A slow band of light that runs along the curved glass now and then. */
  private sweep: THREE.Mesh | null = null;
  /** The cold breathing off the chosen tubs. */
  private mist: ColdMist | null = null;
  private raf = 0;
  private running = false;
  private lastFrame = 0;
  private lastLayout = '';
  private cancelHdri: (() => void) | null = null;

  constructor(canvas: HTMLCanvasElement, options: VitrineSceneOptions) {
    this.options = options;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.04;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    this.scene.background = new THREE.Color(PALETTE.cream);
    this.scene.environment = createStudioEnvironment(this.renderer);
    this.scene.environmentIntensity = 0.58;
    this.cancelHdri = loadSalonHDRI(this.renderer, (envMap) => {
      const prev = this.scene.environment;
      this.scene.environment = envMap;
      prev?.dispose();
      if (!this.running) this.render();
    });
    this.scene.fog = new THREE.Fog(PALETTE.cream, 28, 52);

    this.buildLights();
    this.buildRoom();
    this.buildVitrine();

    // the gelato being served, on the ledge behind the glass
    this.served.position.set(STATION_X, GLASS_TOP + 0.05, LEDGE_Z);
    this.served.scale.setScalar(SERVE_SCALE);
    this.cone = this.buildCone();
    this.cup = this.buildCup();
    this.served.add(this.cone, this.cup);
    this.cup.visible = false;
    this.scene.add(this.served);
    this.buildServedShadow();

    this.carry = new THREE.Mesh(this.scoopGeometry, this.gelatoMaterial('pistacchio'));
    this.carry.visible = false;
    this.carry.castShadow = true;
    this.scene.add(this.carry);

    canvas.addEventListener('pointermove', this.handlePointerMove);
    canvas.addEventListener('pointerleave', this.handlePointerLeave);
    canvas.addEventListener('click', this.handleClick);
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
    this.camera.aspect = this.width / this.height;
    this.camera.updateProjectionMatrix();
    // a new layout starts framed, without a pan from the old one
    this.cameraX = this.camera.aspect < 1.2 ? THREE.MathUtils.clamp(this.serveFocusX, -3, 3) * 0.85 : 0;
    this.render();
  }

  /**
   * A portrait frame of the vitrine as it is now (the served gelato, once the camera has come in),
   * rendered at a fixed size for the share card, then the stage goes back to its own size.
   */
  snapshot(width = 900, height = 1080): HTMLCanvasElement | null {
    const out = document.createElement('canvas');
    out.width = width;
    out.height = height;
    const ctx = out.getContext('2d');
    if (!ctx) return null;
    const [w0, h0] = [this.width, this.height];
    const ratio = this.renderer.getPixelRatio();
    this.renderer.setPixelRatio(1);
    this.width = width;
    this.height = height;
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    // a little closer than the stage: the gelato and the gelatiere, not the front of the counter
    this.camera.zoom = 1.4;
    this.camera.updateProjectionMatrix();
    this.placeCamera();
    this.camera.lookAt(STATION_X - 0.35, GLASS_TOP + 0.75, LEDGE_Z);
    this.renderer.render(this.scene, this.camera);
    this.camera.zoom = 1;
    // copied in the same task as the render, so the drawing buffer is still there
    ctx.drawImage(this.renderer.domElement, 0, 0, width, height);
    this.renderer.setPixelRatio(ratio);
    this.resize(w0, h0);
    return out;
  }

  setVessel(vessel: ServeVessel): void {
    if (vessel === this.vessel) return;
    this.vessel = vessel;
    this.cone.visible = vessel === 'cone';
    this.cup.visible = vessel === 'cup';
    this.layoutStack();
    this.render();
  }

  /** The flavors chosen so far, in order. Changing them clears a gelato already served. */
  setSelection(ids: ReadonlyArray<string>): void {
    this.selection = [...ids];
    if (this.serveT >= 0) this.reset();
    this.updateTubHighlights();
    this.render();
  }

  setHover(id: string | null): void {
    if (this.hovered === id) return;
    this.hovered = id;
    this.updateTubHighlights();
    this.render();
  }

  /** Starts the performance with the current selection. Returns its length in seconds. */
  serve(): number {
    this.serveIds = [...this.selection];
    this.serveEnded = false;
    this.lastStepKey = '';
    this.dollyTarget = 0;
    this.clearStack();
    for (const id of this.serveIds) {
      const mesh = new THREE.Mesh(this.scoopGeometry, this.gelatoMaterial(id));
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.rotation.y = (hashString(id) % 628) / 100;
      mesh.visible = false;
      this.served.add(mesh);
      this.stack.push(mesh);
    }
    this.layoutStack();
    this.serveT = 0;
    const duration = serveDuration(this.serveIds.length);
    if (this.options.reducedMotion) {
      this.serveT = duration + 0.01;
      this.dolly = 1;
      this.dollyTarget = 1;
    }
    this.applyServe();
    this.render();
    return duration;
  }

  /** Jumps to the end of the performance. */
  skip(): void {
    if (this.serveT < 0) return;
    this.serveT = serveDuration(this.serveIds.length) + 0.01;
    this.dollyTarget = 1;
    this.applyServe();
    this.render();
  }

  reset(): void {
    this.serveT = -1;
    this.serveIds = [];
    this.serveEnded = false;
    this.lastStepKey = '';
    this.dollyTarget = 0;
    this.serveFocusX = STATION_X;
    if (this.options.reducedMotion) this.dolly = 0;
    this.clearStack();
    this.carry.visible = false;
    this.render();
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

  /** Steps the simulation by `seconds` and renders (deterministic, for tests and screenshots). */
  advance(seconds: number): void {
    let left = seconds;
    while (left > 0) {
      const dt = Math.min(1 / 60, left);
      this.update(dt);
      left -= dt;
    }
    this.render();
  }

  dispose(): void {
    this.stop();
    this.cancelHdri?.();
    const canvas = this.renderer.domElement;
    canvas.removeEventListener('pointermove', this.handlePointerMove);
    canvas.removeEventListener('pointerleave', this.handlePointerLeave);
    canvas.removeEventListener('click', this.handleClick);
    this.scene.traverse((object) => {
      const mesh = object as THREE.Mesh;
      if (mesh.isMesh) {
        mesh.geometry?.dispose();
        const material = mesh.material as THREE.Material | THREE.Material[];
        for (const m of Array.isArray(material) ? material : [material]) m.dispose();
      }
    });
    for (const item of this.disposables) item.dispose();
    this.scene.environment?.dispose();
    this.renderer.dispose();
  }

  // ================================================================ loop

  private readonly tick = (now: number) => {
    if (!this.running) return;
    // rAF timestamps can be older than the performance.now() taken in start(): never step back
    const raw = (now - this.lastFrame) / 1000;
    const dt = THREE.MathUtils.clamp(raw, 0, 0.05);
    this.lastFrame = now;
    this.budget.sample(raw);
    this.update(dt);
    this.render();
    this.raf = requestAnimationFrame(this.tick);
  };

  private update(dt: number): void {
    this.time += dt;
    this.intro = Math.min(1, this.intro + dt / 2.4);
    if (this.serveT >= 0) {
      this.serveT += dt;
      this.applyServe();
    } else {
      this.serveFocusX = STATION_X;
    }

    // camera: on narrow screens it tracks the active tub / station along the counter
    const aspect = this.width / this.height;
    const narrow = aspect < 1.2;
    const followX = narrow ? THREE.MathUtils.clamp(this.serveFocusX, -3, 3) * 0.85 : 0;
    this.cameraX = damp(this.cameraX, followX, 2.4, dt);

    // Viscous presentation dolly + gentle pointer parallax
    // frame-rate independent smoothing (the same glide at 60 or 144 Hz), eased again in placeCamera
    this.dolly = damp(this.dolly, this.dollyTarget, 2.2, dt);
    const hoverTub = this.hovered ? this.tubById(this.hovered) : undefined;
    const canLean = !narrow && this.serveT < 0 && !this.options.reducedMotion;
    if (hoverTub) this.leanX = damp(this.leanX, hoverTub.top.x, 4, dt);
    const leanTarget = canLean && hoverTub ? 1 : 0;
    this.lean = damp(this.lean, leanTarget, 2.6, dt);
    this.parallaxX = damp(this.parallaxX, this.parallaxTargetX, 3, dt);
    this.parallaxY = damp(this.parallaxY, this.parallaxTargetY, 3, dt);

    this.ambient(dt);
    this.placeCamera();
  }

  /**
   * The room breathing on its own, so it never looks like a still: the lamps swing a hair on their
   * cords (and their light with them), a slow sheen crosses the glass every few seconds and the
   * chosen tubs give off a faint cold mist.
   * Reduced motion keeps everything at rest.
   */
  private ambient(dt: number): void {
    const still = this.options.reducedMotion;
    this.mist?.update(dt, this.time, still ? [] : this.selection);
    this.lamps.children.forEach((lamp, i) => {
      const baseX = (lamp.userData.baseX as number | undefined) ?? lamp.position.x;
      lamp.userData.baseX = baseX;
      const angle = still ? 0 : 0.012 * Math.sin(this.time * 0.55 + i * 1.9) + 0.005 * Math.sin(this.time * 1.3 + i);
      lamp.rotation.z = angle;
      lamp.position.x = baseX + LAMP_CORD * Math.sin(angle);
    });
    if (this.sweep) {
      const material = this.sweep.material as THREE.MeshBasicMaterial;
      const map = material.map!;
      const cycle = (this.time % SWEEP_EVERY) / SWEEP_RUN;
      if (still || cycle > 1) {
        material.opacity = 0;
      } else {
        map.offset.y = THREE.MathUtils.lerp(-0.7, 0.7, ease(cycle));
        material.opacity = 0.55 * Math.sin(Math.PI * cycle);
      }
    }
  }

  private render(): void {
    this.placeCamera();
    this.renderer.render(this.scene, this.camera);
    this.emitLayout();
  }

  private placeCamera(): void {
    const aspect = this.width / this.height;
    // fit the whole counter on wide screens; on phones show about half of it
    const halfWidth = aspect < 1.2 ? 2.85 : COUNTER_W / 2 + 0.3;
    const tanHalf = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    const fit = halfWidth / (tanHalf * Math.max(0.4, aspect));
    const walkIn = this.options.reducedMotion ? 0 : 1 - ease(this.intro);
    const d = ease(THREE.MathUtils.clamp(this.dolly, 0, 1));
    const baseDistance = THREE.MathUtils.clamp(fit, 9.5, 20) * (1 + 0.45 * walkIn);
    const leaning = ease(THREE.MathUtils.clamp(this.lean, 0, 1)) * (1 - d);
    const distance = baseDistance * (1 - 0.34 * d) * (1 - 0.2 * leaning);

    const px = aspect >= 1.2 ? this.parallaxX * (1 - 0.6 * d) : 0;
    const py = aspect >= 1.2 ? this.parallaxY * (1 - 0.6 * d) : 0;
    const focusX = THREE.MathUtils.lerp(this.cameraX + this.leanX * 0.6 * leaning, STATION_X, d);
    // eye level a little above the glass: the vitrine and the gelatiere fill the frame, the floor
    // is a strip at the bottom instead of half the picture
    // on a phone the vitrine sits lower and bigger, the tubs are what the thumb taps
    const focusY = THREE.MathUtils.lerp(2.25 + (aspect < 1.2 ? 0.45 : 0) - 0.22 * leaning, GLASS_TOP + 0.5, d);
    const focusZ = THREE.MathUtils.lerp(-0.5, LEDGE_Z, d);

    this.camera.position.set(
      focusX + px,
      THREE.MathUtils.lerp(2.3 + baseDistance * 0.14 - 0.9 * walkIn, GLASS_TOP + 1.35, d) + py,
      distance,
    );
    this.camera.lookAt(focusX, focusY, focusZ);
  }

  // ================================================================ the performance

  private applyServe(): void {
    const tubXs = this.serveIds.map((id) => this.tubById(id)?.top.x ?? STATION_X);
    const duration = serveDuration(this.serveIds.length);
    const pose = servePose(Math.min(this.serveT, duration + 1), tubXs, CHEF_STATION_X);
    this.serveFocusX = pose.x;

    // balls already on the cone
    this.stack.forEach((mesh, i) => {
      mesh.visible = i < pose.placed;
    });

    // each scoop rises cleanly out of its tub and settles onto the vessel
    const id = this.serveIds[pose.scoop];
    if (id && (pose.ball > 0 || (pose.placing > 0 && pose.placing < 1))) {
      this.carry.visible = true;
      this.carry.material = this.gelatoMaterial(id);
      const tub = this.tubById(id);
      const from = tub
        ? tub.top.clone().add(new THREE.Vector3(0, 0.34, 0))
        : new THREE.Vector3(STATION_X, GLASS_TOP + 0.3, LEDGE_Z);
      const to = this.stackWorldPosition(pose.scoop);
      const k = ease(pose.placing);
      this.carry.position.lerpVectors(from, to, k);
      this.carry.position.y += Math.sin(Math.PI * k) * 0.45;
      const size = pose.placing > 0 ? 1 : pose.ball;
      this.carry.scale.setScalar(SERVE_SCALE * Math.max(0.001, size));
      // a just-scooped ball is a curl, it rounds out as it rolls up
      this.carry.scale.y *= 0.75 + 0.25 * size;
    } else {
      this.carry.visible = false;
    }

    if (pose.phase === 'dip' || pose.phase === 'place') {
      const stepKey = `${pose.phase}:${pose.scoop}`;
      if (stepKey !== this.lastStepKey) {
        this.lastStepKey = stepKey;
        this.options.onServeStep?.(pose.phase, pose.scoop);
      }
    }

    if (pose.phase === 'present' || pose.phase === 'done') {
      this.dollyTarget = 1;
    }

    if (pose.phase === 'done' && !this.serveEnded) {
      this.serveEnded = true;
      this.options.onServeEnd?.();
    }
  }

  private stackWorldPosition(index: number): THREE.Vector3 {
    const top = this.vessel === 'cone' ? VESSEL_TOP['casquinha-artesanal'] : VESSEL_TOP['copinho-lab'];
    this.served.updateMatrixWorld(true);
    return this.served.localToWorld(new THREE.Vector3(0, scoopRestY(top, index) + BALL_CENTER, 0));
  }

  private layoutStack(): void {
    const top = this.vessel === 'cone' ? VESSEL_TOP['casquinha-artesanal'] : VESSEL_TOP['copinho-lab'];
    this.stack.forEach((mesh, i) => {
      mesh.position.set(0, scoopRestY(top, i), 0);
      // pressed onto the ball below: the collar hugs it
      if (mesh.morphTargetInfluences) mesh.morphTargetInfluences[0] = i > 0 ? 0.85 : 0;
    });
  }

  private clearStack(): void {
    for (const mesh of this.stack) this.served.remove(mesh);
    this.stack.length = 0;
  }

  // ================================================================ picking

  private readonly handlePointerMove = (event: PointerEvent) => {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0 && !this.options.reducedMotion) {
      const nx = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      const ny = ((event.clientY - rect.top) / rect.height) * 2 - 1;
      this.parallaxTargetX = nx * 0.26;
      this.parallaxTargetY = -ny * 0.1;
    }
    const id = this.pick(event);
    if (id !== this.hovered) {
      this.options.onHover?.(id);
      this.setHover(id);
    }
    this.renderer.domElement.style.cursor = id ? 'pointer' : '';
  };

  private readonly handlePointerLeave = () => {
    this.parallaxTargetX = 0;
    this.parallaxTargetY = 0;
    this.options.onHover?.(null);
    this.setHover(null);
  };

  private readonly handleClick = (event: MouseEvent) => {
    const id = this.pick(event);
    if (id) this.options.onPick?.(id);
  };

  private pick(event: MouseEvent): string | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.set(
      ((event.clientX - rect.left) / rect.width) * 2 - 1,
      -((event.clientY - rect.top) / rect.height) * 2 + 1
    );
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObjects(
      this.tubs.flatMap((t) => [t.mound, t.pan]),
      false
    );
    const hit = hits[0]?.object;
    return hit ? (this.tubs.find((t) => t.mound === hit || t.pan === hit)?.id ?? null) : null;
  }

  private tubById(id: string): Tub | undefined {
    return this.tubs.find((t) => t.id === id);
  }

  private updateTubHighlights(): void {
    for (const tub of this.tubs) {
      const selected = this.selection.includes(tub.id);
      const hovered = this.hovered === tub.id;
      tub.panMaterial.emissive.set(selected ? PALETTE.ochre : hovered ? PALETTE.ochreLight : '#000000');
      tub.panMaterial.emissiveIntensity = selected ? 0.55 : hovered ? 0.35 : 0;
      tub.group.position.y = (tub.group.userData.baseY as number) + (hovered ? 0.03 : 0);
    }
  }

  private emitLayout(): void {
    if (!this.options.onLayout) return;
    const v = new THREE.Vector3();
    const points = this.tubs.map((tub) => {
      v.copy(tub.top).project(this.camera);
      return {
        id: tub.id,
        x: ((v.x + 1) / 2) * this.width,
        y: ((1 - v.y) / 2) * this.height,
        visible: v.z < 1 && v.x > -1.05 && v.x < 1.05,
      };
    });
    const key = points.map((p) => `${p.x.toFixed(0)},${p.y.toFixed(0)},${p.visible ? 1 : 0}`).join('|');
    if (key === this.lastLayout) return;
    this.lastLayout = key;
    this.options.onLayout(points);
  }

  // ================================================================ building the set

  /** Registers a texture for disposal and hands it back. */
  private own<T extends { dispose(): void }>(item: T): T {
    this.disposables.push(item);
    return item;
  }

  private buildLights(): void {
    // Food-photography lighting: angled warm key + crisp back-rim to sculpt every gelato fold
    const key = new THREE.DirectionalLight(0xfff1de, 2.85);
    key.position.set(-6.5, 8.2, 5.2);
    key.target.position.set(0, 1.5, -0.4);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    const cam = key.shadow.camera;
    cam.left = -7;
    cam.right = 7;
    cam.top = 6;
    cam.bottom = -3;
    cam.near = 1;
    cam.far = 30;
    key.shadow.bias = -0.0004;
    key.shadow.normalBias = 0.03;
    const fill = new THREE.DirectionalLight(0xe4eafc, 0.42);
    fill.position.set(6.5, 4.2, 4.5);
    const rim = new THREE.DirectionalLight(0xffe8c8, 2.05);
    rim.position.set(2.5, 5.8, -5.8);
    // Warm raking showcase strip inside the curved glass: catches silky highlights on gelato crests
    const vitrineLeft = new THREE.PointLight(0xfff5e6, 4.2, 5.2, 1.35);
    vitrineLeft.position.set(-2.5, GLASS_TOP - 0.12, -0.08);
    const vitrineCenter = new THREE.PointLight(0xfff5e6, 4.4, 5.2, 1.35);
    vitrineCenter.position.set(0, GLASS_TOP - 0.12, -0.08);
    const vitrineRight = new THREE.PointLight(0xfff5e6, 4.2, 5.2, 1.35);
    vitrineRight.position.set(2.5, GLASS_TOP - 0.12, -0.08);
    this.scene.add(
      key,
      key.target,
      fill,
      rim,
      vitrineLeft,
      vitrineCenter,
      vitrineRight,
      new THREE.HemisphereLight(0xf2f2ff, 0xb08a6c, 0.25),
    );
    // a warm pool from the middle lamp onto the gelatiere and the ledge: the stage of the room,
    // with the edges falling off around it instead of the same light everywhere
    const pool = new THREE.SpotLight(0xffd6a6, 22, 11, 0.62, 0.85, 1.6);
    pool.position.set(0, 5.2, 0.4);
    pool.target.position.set(0, GLASS_TOP, -0.9);
    this.scene.add(pool, pool.target);
  }

  private buildRoom(): void {
    // piso de cacos
    // the cacos, quieter than on the page: drawn through a canvas filter (less saturated, lighter)
    const floorCanvas = document.createElement('canvas');
    floorCanvas.width = 512;
    floorCanvas.height = 512;
    const floorTex = new THREE.CanvasTexture(floorCanvas);
    const image = new Image();
    image.onload = () => {
      const ctx = floorCanvas.getContext('2d');
      if (!ctx) return;
      ctx.filter = 'saturate(80%) brightness(1.02) contrast(0.78)';
      ctx.drawImage(image, 0, 0, 512, 512);
      floorTex.needsUpdate = true;
      this.render();
    };
    image.src = '/assets/patterns/cacos.svg';
    floorTex.colorSpace = THREE.SRGBColorSpace;
    floorTex.wrapS = THREE.RepeatWrapping;
    floorTex.wrapT = THREE.RepeatWrapping;
    floorTex.repeat.set(11, 6);
    floorTex.anisotropy = 8;
    this.disposables.push(floorTex);
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(40, 22),
      new THREE.MeshStandardMaterial({ map: floorTex, color: '#d3bfa5', roughness: 0.38 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.z = 4;
    floor.receiveShadow = true;
    // the lamps' light spilling on the floor in front of the counter; the floor darkens past it
    const spill = new THREE.Mesh(
      new THREE.PlaneGeometry(22, 8),
      new THREE.MeshBasicMaterial({
        map: this.own(createSpillTexture()),
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        opacity: 0.55,
      })
    );
    spill.rotation.x = -Math.PI / 2;
    spill.position.set(0, 0.004, 2.2);
    this.scene.add(floor, spill);

    // back wall, cream, with a terracotta wainscot and a vaulted niche behind the gelatiere
    const wallZ = -3.2;
    const wall = new THREE.Mesh(
      new THREE.PlaneGeometry(40, 14),
      new THREE.MeshStandardMaterial({ map: this.own(createWallTexture()), roughness: 0.95 })
    );
    wall.position.set(0, 7, wallZ);
    wall.receiveShadow = true;
    this.scene.add(wall);

    const wainscot = new THREE.Mesh(
      new THREE.PlaneGeometry(40, 1.3),
      // burgundy, not terracotta: the counter in front stands out from the wall behind it
      new THREE.MeshStandardMaterial({ color: WAINSCOT, roughness: 0.7 })
    );
    wainscot.position.set(0, 0.65, wallZ + 0.01);
    const rail = new THREE.Mesh(
      new THREE.BoxGeometry(40, 0.07, 0.06),
      new THREE.MeshStandardMaterial({ color: PALETTE.ochre, roughness: 0.4, metalness: 0.2 })
    );
    rail.position.set(0, 1.3, wallZ + 0.03);
    this.scene.add(wainscot, rail);

    const arch = (width: number, height: number) => {
      const shape = new THREE.Shape();
      const r = width / 2;
      shape.moveTo(-r, 0);
      shape.lineTo(-r, height - r);
      shape.absarc(0, height - r, r, Math.PI, 0, true);
      shape.lineTo(r, 0);
      shape.lineTo(-r, 0);
      return shape;
    };
    const centerNicheTex = this.own(loadPbrTexture('zellige_cream.jpg', 1.6, 2.2, () => {
      if (!this.running) this.render();
    }));
    const sideNicheTex = this.own(createNicheBackdropTexture(false));
    for (const [x, w, h] of [
      [0, 3.4, 4.9],
      [-6.2, 2.4, 3.9],
      [6.2, 2.4, 3.9],
    ] as const) {
      const outlineShape = arch(w + 0.26, h + 0.13);
      const hole = arch(w, h);
      outlineShape.holes.push(hole);
      const outline = new THREE.Mesh(
        this.own(
          new THREE.ExtrudeGeometry(outlineShape, {
            depth: 0.18,
            bevelEnabled: true,
            bevelThickness: 0.02,
            bevelSize: 0.018,
            bevelSegments: 2,
            curveSegments: 28,
          })
        ),
        this.own(new THREE.MeshStandardMaterial({ color: PALETTE.ochre, roughness: 0.62 }))
      );
      outline.position.set(x, 1.3, wallZ + 0.01);
      outline.castShadow = true;
      outline.receiveShadow = true;

      const doorway = x === 0;
      const nicheGeo = this.own(new THREE.ShapeGeometry(arch(w, h), 32));
      const uv = nicheGeo.getAttribute('uv') as THREE.BufferAttribute;
      for (let i = 0; i < uv.count; i += 1) {
        uv.setXY(i, (uv.getX(i) + w / 2) / w, uv.getY(i) / h);
      }
      uv.needsUpdate = true;
      const niche = new THREE.Mesh(
        nicheGeo,
        this.own(
          new THREE.MeshStandardMaterial({
            map: doorway ? centerNicheTex : sideNicheTex,
            bumpMap: doorway ? centerNicheTex : undefined,
            bumpScale: doorway ? 0.018 : 0,
            color: '#ffffff',
            emissive: doorway ? '#ffd69a' : '#f2d9b2',
            emissiveIntensity: doorway ? 0.14 : 0.06,
            roughness: doorway ? 0.24 : 0.86,
            metalness: doorway ? 0.08 : 0,
          })
        )
      );
      niche.position.set(x, 1.3, wallZ + 0.025);
      this.scene.add(outline, niche);
    }

    // warm walnut shelves, zellige alcove & travertine tasting ledge (no floating lab emblem)
    this.scene.add(createKitchen(wallZ, [3.5, 4.3]), this.lamps);
    this.scene.add(createWallSconce(-2.35, 4.15, wallZ + 0.08), createWallSconce(2.35, 4.15, wallZ + 0.08));

    // two little posters on the wall either side of the arch: the only cool colours in the room
    for (const poster of POSTERS) {
      const frame = new THREE.Mesh(
        new THREE.BoxGeometry(1.24, 1.54, 0.05),
        new THREE.MeshStandardMaterial({ color: PALETTE.ochre, roughness: 0.4, metalness: 0.25 })
      );
      frame.position.set(poster.x, 3.05, wallZ + 0.04);
      frame.castShadow = true;
      const art = new THREE.Mesh(
        new THREE.PlaneGeometry(1.08, 1.38),
        new THREE.MeshStandardMaterial({ map: this.own(createPosterTexture(poster)), roughness: 0.85 })
      );
      art.position.set(poster.x, 3.05, wallZ + 0.07);
      this.scene.add(frame, art);
    }

    // a shelf of cones in the side niches, for life
    const waffle = createWaffleTextures();
    this.disposables.push(waffle.map, waffle.bump);
    const coneMat = new THREE.MeshStandardMaterial({ map: waffle.map, bumpMap: waffle.bump, roughness: 0.8 });
    const coneGeo = buildConeGeometry();
    for (const side of [-1, 1]) {
      const shelf = new THREE.Mesh(
        new THREE.BoxGeometry(2.1, 0.08, 0.5),
        new THREE.MeshStandardMaterial({ color: PALETTE.terracotta, roughness: 0.7 })
      );
      shelf.position.set(side * 6.2, 2.9, wallZ + 0.3);
      shelf.castShadow = true;
      this.scene.add(shelf);
      for (let k = 0; k < 4; k += 1) {
        const c = new THREE.Mesh(coneGeo, coneMat);
        c.scale.setScalar(0.17);
        c.position.set(side * 6.2 - 0.75 + k * 0.5, 2.94, wallZ + 0.3);
        c.castShadow = true;
        this.scene.add(c);
      }
      this.scene.add(createPothos(side * 6.2 - side * 0.82, 2.94, wallZ + 0.3, -side));
    }
  }

  private buildVitrine(): void {
    const counter = createCounter(this.disposables);
    this.scene.add(counter);
    this.sweep = createGlassSweep(counter, this.own(createSweepTexture()));

    // the tubs: two rows, tilted towards the guest, heaped like in an Italian vitrine
    const row = createTubRow({
      flavorIds: this.options.flavorIds,
      unavailableIds: this.options.unavailableIds,
      moundMaterial: (id) => this.moundMaterial(id),
      disposables: this.disposables,
    });
    this.scene.add(row.group);
    this.tubs.push(...row.tubs);
    this.mist = createColdMist(row.tubs, this.own(createPuffTexture()), this.disposables);
    this.scene.add(this.mist.group);
  }

  /** The tub's gelato: the same material as the balls, plus the occlusion baked in the heap. */
  private moundMaterial(id: string): THREE.MeshPhysicalMaterial {
    let material = this.moundMaterials.get(id);
    if (!material) {
      const look = getFlavorLook(id);
      material = createGelatoMaterial(look, this.gelatoMaterial(id).map!, this.surface, this.crystal);
      material.vertexColors = true;
      this.moundMaterials.set(id, material);
    }
    return material;
  }

  private gelatoMaterial(id: string): THREE.MeshPhysicalMaterial {
    let material = this.gelatoMaterials.get(id);
    if (!material) {
      const look = getFlavorLook(id);
      const map = createScoopTexture(look, hashString(id));
      this.disposables.push(map);
      material = createGelatoMaterial(look, map, this.surface, this.crystal);
      this.gelatoMaterials.set(id, material);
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
    // a little stand so the cone can wait upright on the ledge
    const stand = new THREE.Mesh(
      new THREE.CylinderGeometry(0.75, 0.95, 1.2, 32),
      new THREE.MeshStandardMaterial({ color: PALETTE.ochre, roughness: 0.4, metalness: 0.15 })
    );
    stand.position.y = 0.6;
    stand.castShadow = true;
    group.add(cone, lip, stand);
    return group;
  }

  private buildCup(): THREE.Group {
    const group = new THREE.Group();
    const map = createCupTexture();
    this.disposables.push(map);
    const cup = new THREE.Mesh(buildCupGeometry(), new THREE.MeshStandardMaterial({ map, roughness: 0.6 }));
    cup.castShadow = true;
    group.add(cup);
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
    shadow.position.set(STATION_X, GLASS_TOP + 0.04, LEDGE_Z);
    this.scene.add(shadow);
  }
}

/** Deep burgundy of the brand, a step lighter so it still reads in the room light. */
const WAINSCOT = '#6a2a2e';
/** Cord above a Lab lamp (see createLamps): the pivot of its swing. */
const LAMP_CORD = 6.4;
/** A sheen crosses the glass for SWEEP_RUN seconds, once every SWEEP_EVERY. */
const SWEEP_RUN = 2.6;
const SWEEP_EVERY = 9;

/**
 * The back wall: warm cream, a shade deeper towards the ceiling, with the glow of the lamps washed
 * over it behind the gelatiere. The plane is 40 x 14 world units, floor to ceiling.
 */
function createWallTexture(): THREE.CanvasTexture {
  // 512 x 256 over 40 x 14 units: 12.8 px a unit across, 18.3 px a unit up; y = 0 is the ceiling.
  // The camera sees the wall from the floor to about 6 units up, x within about +-9.
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const vertical = ctx.createLinearGradient(0, 0, 0, 256);
  vertical.addColorStop(0, '#c99a66');
  vertical.addColorStop(0.5, '#d9b384');
  vertical.addColorStop(0.75, '#e6c79c');
  vertical.addColorStop(1, '#e9cda6');
  ctx.fillStyle = vertical;
  ctx.fillRect(0, 0, 512, 256);
  // the lamps' wash behind the gelatiere, about 4 units up, fading out before the side niches
  ctx.save();
  ctx.translate(256, 256 - 4 * 18.3);
  ctx.scale(1, 0.85);
  const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, 100);
  glow.addColorStop(0, 'rgba(255, 240, 212, 0.95)');
  glow.addColorStop(0.55, 'rgba(255, 236, 204, 0.45)');
  glow.addColorStop(1, 'rgba(255, 236, 204, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(-256, -300, 512, 600);
  ctx.restore();
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** A warm oval of light, bright in the middle, for the floor in front of the counter. */
function createSpillTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.translate(128, 40);
  ctx.scale(1, 0.55);
  const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, 128);
  glow.addColorStop(0, 'rgba(255, 214, 160, 0.6)');
  glow.addColorStop(0.5, 'rgba(255, 214, 160, 0.22)');
  glow.addColorStop(1, 'rgba(255, 214, 160, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(-128, -128, 256, 400);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

interface Poster {
  readonly x: number;
  readonly ground: string;
  readonly scoop: string;
  readonly ink: string;
  readonly word: string;
}

const POSTERS: ReadonlyArray<Poster> = [
  { x: -3.45, ground: '#9fae7c', scoop: '#f4ead8', ink: '#2f3a22', word: 'pausa' },
  { x: 3.45, ground: '#6a2a2e', scoop: '#e98a8f', ink: '#f6e7d2', word: 'vida' },
];

/** A flat little poster: a scoop on a cone, one word underneath. */
function createPosterTexture(poster: Poster): THREE.CanvasTexture {
  const w = 216;
  const h = 276;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = poster.ground;
  ctx.fillRect(0, 0, w, h);
  // cone
  ctx.fillStyle = '#d9a35c';
  ctx.beginPath();
  ctx.moveTo(w / 2 - 34, 128);
  ctx.lineTo(w / 2 + 34, 128);
  ctx.lineTo(w / 2, 206);
  ctx.closePath();
  ctx.fill();
  // scoop, a little drip on its collar
  ctx.fillStyle = poster.scoop;
  ctx.beginPath();
  ctx.arc(w / 2, 104, 44, Math.PI * 0.92, Math.PI * 2.08);
  ctx.quadraticCurveTo(w / 2 + 30, 140, w / 2 + 14, 132);
  ctx.quadraticCurveTo(w / 2 + 4, 150, w / 2 - 8, 132);
  ctx.quadraticCurveTo(w / 2 - 30, 142, w / 2 - 44, 116);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = poster.ink;
  ctx.textAlign = 'center';
  ctx.font = 'italic 500 36px "Cormorant Garamond Variable", "Cormorant Garamond", Georgia, serif';
  ctx.fillText(poster.word, w / 2, 248);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}
