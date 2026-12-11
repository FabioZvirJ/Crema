import * as THREE from 'three';
import { getFlavorLook } from '../scene/flavorLook';
import { createStudioEnvironment } from '../scene/studio';
import { loadPbrTexture, loadSalonHDRI } from '../scene/pbrAssets';
import { createGelatoMaterial } from '../scene/gelatoMaterial';
import { applyTubPhotoToScoop } from '../scene/gelatoPhoto';
import {
  BALL_CENTER,
  VESSEL_TOP,
  buildScoopGeometry,
  scoopRestY,
} from '../scene/geometry';
import {
  createCrystalNormal,
  createGelatoSurface,
  createMoundTexture,
  createScoopTexture,
  createShadowTexture,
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
import { damp, springTo } from '../scene/math';
import { FrameBudget } from '../scene/frameBudget';
import { ROOM_LAMPS, ROOM_LIGHT, createRoom } from '../scene/set/room';
import { Post } from '@/features/home3d/post';
import { precompile } from '@/features/home3d/precompile';
import { createCounter, createGlassSweep } from '../scene/set/counter';
import { createSweepTexture } from '../scene/set/textures';
import { CONE_ON_LEDGE_Y, CUP_MOUTH_Y, HOLDER_FOOT, createHeldCone, createHeldCup, createVesselTrio, type VesselId } from '../scene/set/cone';
import { createVitrineLights } from '../scene/set/salon';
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

export type ServeVessel = VesselId;

/**
 * The steps of the visit, as a gelatiere would take them: which vessel, which flavors, the
 * scooping, the finished gelato. Each has its own camera.
 */
export type LabStep = 'vessel' | 'flavors' | 'serving' | 'done';

/** Where the trio of vessels waits on the ledge: the left end, clear of the serving station. */
const TRIO_X = -2.25;
/** In the Lab the three stand further apart than at home: each one carries its balloon. */
const LAB_TRIO_SPACING = 5;
/** Seconds for the chosen vessel to travel from the trio to the station. */
const GLIDE_SECONDS = 0.95;

export interface TubPoint {
  readonly id: string;
  /** CSS pixels, relative to the canvas. */
  readonly x: number;
  readonly y: number;
  readonly visible: boolean;
}

/** Where a vessel of the trio stands on screen: its balloon hangs above `top`. */
export interface VesselPoint {
  readonly id: VesselId;
  /** CSS pixels, relative to the canvas. */
  readonly x: number;
  readonly top: number;
  readonly visible: boolean;
}

export interface VitrineSceneOptions {
  readonly flavorIds: ReadonlyArray<string>;
  /** Flavors out of the vitrine today: their tubs wait under a steel lid and cannot be picked. */
  readonly unavailableIds?: ReadonlyArray<string>;
  readonly reducedMotion: boolean;
  /** Phones & low-RAM GPUs: skip post-processing bloom, HDRI PMREM, dynamic shadows & MSAA. */
  readonly lowPower?: boolean;
  readonly onLayout?: (points: ReadonlyArray<TubPoint>) => void;
  /** The pointer over one of the three vessels on the ledge (the first step), or off them. */
  readonly onVesselHover?: (id: ServeVessel | null) => void;
  /** One of the three vessels clicked on the ledge (the first step). */
  readonly onVesselPick?: (id: ServeVessel) => void;
  /** The pointer over a tub of the vitrine while the flavors are chosen, or off them. */
  readonly onTubHover?: (id: string | null) => void;
  /** A tub clicked while the flavors are chosen: its flavor goes in (or comes out). */
  readonly onTubPick?: (id: string) => void;
  /** Where the three vessels stand on screen, whenever it changes (the balloons follow them). */
  readonly onVesselLayout?: (points: ReadonlyArray<VesselPoint>) => void;
  readonly onServeStep?: (step: 'dip' | 'place', scoopIndex: number) => void;
  readonly onServeEnd?: () => void;
  /** Fired once when the guest drags to spin the finished gelato in 360°. */
  readonly onSpin?: () => void;
}

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

/**
 * One step of a critically damped spring for a value and its velocity: it leaves gently, travels
 * and lands gently, never overshooting. The camera moves between the steps on these (an exponential
 * ease started at full speed and then dragged, which read as a jolt followed by a crawl).
 */
function glide(x: number, v: number, target: number, omega: number, dt: number): [number, number] {
  const spring = { x, v };
  springTo(spring, target, omega, dt);
  return [spring.x, spring.v];
}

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
  private readonly scoopGroup = new THREE.Group();
  private readonly cone: THREE.Group;
  private readonly conePistacchio: THREE.Group;
  private readonly cup: THREE.Group;
  private readonly carry: THREE.Mesh;
  /** Flavors picked whose gelato is still to be prepared, and the pending idle callback. */
  private readonly prepQueue: string[] = [];
  private prepHandle = 0;
  private prepIsIdle = false;
  private disposed = false;
  private readonly scooper: THREE.Group;
  private readonly stack: THREE.Mesh[] = [];
  private readonly garnish: THREE.Points;
  private readonly garnishSeed: Float32Array;
  private garnishT = -1;
  private spinAngle = 0;
  private spinVel = 0;
  private dragging = false;
  private dragLastX = 0;
  private dragMoved = false;
  private spunOnce = false;

  private readonly scoopGeometry: THREE.BufferGeometry;
  private readonly surface = createGelatoSurface();
  private readonly crystal = createCrystalNormal();
  private readonly gelatoMaterials = new Map<string, THREE.MeshPhysicalMaterial>();
  private readonly moundMaterials = new Map<string, THREE.MeshPhysicalMaterial>();

  private vessel: ServeVessel | null = null;
  private step: LabStep = 'vessel';
  /** The three vessels waiting on the left of the ledge. */
  private readonly trio: ReturnType<typeof createVesselTrio>;
  private hoveredVessel: ServeVessel | null = null;
  /** The tub under the pointer while the flavors are chosen. */
  private pointedTub: string | null = null;
  /** 0…1: the camera on the trio (the first step). */
  private stageVessel = 1;
  /** 0…1: the camera travelling with the scoop along the counter (the serving). */
  private stageServe = 0;
  /** Where the camera looks along the trio: the vessel under the pointer, or the middle. */
  private vesselLookX = TRIO_X;
  /** 0…1: the chosen vessel on its way from the trio to the station. */
  private glide = 1;
  private glideFromX = STATION_X;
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
  private dollyV = 0;
  private stageVesselV = 0;
  private stageServeV = 0;
  private leanV = 0;
  private leanXV = 0;
  private cameraXV = 0;
  /** The gelatiere's place along the counter as the camera follows it: on a spring, not glued. */
  private followServeX = STATION_X;
  private followServeXV = 0;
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
  /** The pendant lamps over the counter (the room's), swinging a hair on their cords. */
  private lamps = new THREE.Group();
  /** The same finish as the end of the home's walk: a faint bloom on the lamps, a soft vignette. */
  private post: Post | null = null;
  /** A slow band of light that runs along the curved glass now and then. */
  private sweep: THREE.Mesh | null = null;
  /** The cold breathing off the chosen tubs. */
  private mist: ColdMist | null = null;
  private raf = 0;
  private running = false;
  private lastFrame = 0;
  private lastLayout = '';
  private lastVesselLayout = '';
  private cancelHdri: (() => void) | null = null;

  constructor(canvas: HTMLCanvasElement, options: VitrineSceneOptions) {
    this.options = options;
    const lowPower = Boolean(options.lowPower);
    this.scoopGeometry = buildScoopGeometry(lowPower ? 28 : 47);
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: !lowPower,
      alpha: false,
      powerPreference: lowPower ? 'low-power' : 'default',
    });
    this.renderer.setPixelRatio(lowPower ? 1 : Math.min(window.devicePixelRatio || 1, 1.5));
    // the room is the home's room: the same tone mapping, light, walls and finish (see set/room)
    this.renderer.toneMapping = ROOM_LIGHT.toneMapping;
    this.renderer.shadowMap.enabled = !lowPower;
    if (!lowPower) this.renderer.shadowMap.type = THREE.PCFShadowMap;

    this.scene.background = ROOM_SKY.clone();
    this.scene.environment = createStudioEnvironment(this.renderer);
    this.scene.environmentIntensity = ROOM_LIGHT.environmentIntensity;
    if (!lowPower) {
      this.cancelHdri = loadSalonHDRI(this.renderer, (envMap) => {
        const prev = this.scene.environment;
        this.scene.environment = envMap;
        prev?.dispose();
        if (!this.running) this.render();
      });
    }
    this.scene.fog = new THREE.Fog(ROOM_SKY.clone(), 40, 95);

    this.buildLights();
    this.buildRoom();
    this.buildVitrine();
    if (!lowPower) {
      this.post = new Post(this.renderer, this.scene, this.camera, { lowPower: false });
      this.post.setTilt(0);
      this.post.setBloom(ROOM_LIGHT.bloom);
      this.post.setVignette(ROOM_LIGHT.vignette);
    }

    // the gelato being served, on the ledge behind the glass
    // the cone stands in its walnut holder: the holder stands on the ledge
    this.served.position.set(STATION_X, CONE_ON_LEDGE_Y, LEDGE_Z);
    this.served.scale.setScalar(SERVE_SCALE);
    this.cone = this.buildCone('classic');
    this.conePistacchio = this.buildCone('pistacchio');
    this.cup = this.buildCup();
    this.served.add(this.cone, this.conePistacchio, this.cup, this.scoopGroup);
    // nothing at the station until the guest chooses how to take it
    this.cone.visible = false;
    this.conePistacchio.visible = false;
    this.cup.visible = false;
    this.scene.add(this.served);
    this.buildServedShadow();

    // the cup, the cone and the pistachio cone, side by side on the left of the ledge
    this.trio = createVesselTrio(this.disposables, this.repaint, LAB_TRIO_SPACING);
    this.trio.group.scale.setScalar(SERVE_SCALE);
    this.trio.group.position.set(TRIO_X, CONE_ON_LEDGE_Y, LEDGE_Z);
    this.scene.add(this.trio.group);

    this.carry = new THREE.Mesh(this.scoopGeometry, this.gelatoMaterial('pistacchio'));
    this.carry.visible = false;
    this.carry.castShadow = false;
    this.scene.add(this.carry);

    this.scooper = this.buildScooper();
    this.scooper.visible = false;
    this.scene.add(this.scooper);

    const garnish = this.buildGarnish();
    this.garnish = garnish.points;
    this.garnishSeed = garnish.seed;
    this.garnish.visible = false;
    this.scene.add(this.garnish);

    this.prepIsIdle = false;
    this.prepHandle = window.setTimeout(() => {
      this.prepHandle = 0;
      this.warmServeProps();
      this.schedulePrep();
    }, 1500);

    canvas.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointerup', this.handlePointerUp);
    window.addEventListener('pointercancel', this.handlePointerUp);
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
    this.post?.setSize(this.width, this.height, this.renderer.getPixelRatio());
    this.camera.aspect = this.width / this.height;
    this.camera.updateProjectionMatrix();
    // a new layout starts framed, without a pan from the old one
    this.cameraX = this.camera.aspect < 1.2 ? THREE.MathUtils.clamp(this.serveFocusX, -3, 3) * 0.85 : 0;
    this.cameraXV = 0;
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
    this.camera.zoom = 1.75;
    this.camera.updateProjectionMatrix();
    this.placeCamera();
    this.camera.lookAt(STATION_X - 0.3, GLASS_TOP + 0.5, LEDGE_Z);
    this.renderer.render(this.scene, this.camera);
    this.camera.zoom = 1;
    // copied in the same task as the render, so the drawing buffer is still there
    ctx.drawImage(this.renderer.domElement, 0, 0, width, height);
    this.renderer.setPixelRatio(ratio);
    this.resize(w0, h0);
    return out;
  }

  /**
   * The vessel the guest chose: it leaves its place in the trio and glides along the ledge to the
   * station, where the balls will go. `null` puts every vessel back in the trio.
   */
  setVessel(vessel: ServeVessel | null): void {
    if (vessel === this.vessel) return;
    if (this.serveT >= 0) this.reset();
    this.vessel = vessel;
    this.cone.visible = vessel === 'cone';
    this.conePistacchio.visible = vessel === 'cone-pistacchio';
    this.cup.visible = vessel === 'cup';
    for (const [id, item] of this.trio.items) item.visible = id !== vessel;
    if (vessel) {
      const slot = this.trio.items.get(vessel)!;
      this.glideFromX = this.trio.group.position.x + slot.position.x * SERVE_SCALE;
      this.glide = this.options.reducedMotion ? 1 : 0;
    }
    this.applyGlide();
    this.layoutStack();
    this.render();
  }

  /** Which step of the visit is on: the camera takes its place for it. */
  setStep(step: LabStep): void {
    if (step === this.step) return;
    this.step = step;
    if (step === 'serving') this.hoveredVessel = null;
    if (step !== 'flavors') {
      this.pointedTub = null;
      this.renderer.domElement.dataset.tub = '';
    }
    if (this.options.reducedMotion) {
      this.stageVessel = step === 'vessel' ? 1 : 0;
      this.stageServe = 0;
    }
    this.render();
  }

  /** A vessel pointed at in the panel or on the ledge: it rises a little, the camera turns to it. */
  setHoverVessel(id: ServeVessel | null): void {
    if (this.hoveredVessel === id) return;
    this.hoveredVessel = id;
    this.render();
  }

  /** The flavors chosen so far, in order. Changing them clears a gelato already served. */
  setSelection(ids: ReadonlyArray<string>): void {
    this.selection = [...ids];
    this.queueScoops(ids);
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
      this.scoopGroup.add(mesh);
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
    this.garnishT = -1;
    this.garnish.visible = false;
    this.dragging = false;
    this.spinVel = 0;
    this.spinAngle = 0;
    this.spunOnce = false;
    this.scoopGroup.rotation.y = 0;
    this.cup.rotation.y = 0;
    this.serveEnded = false;
    this.lastStepKey = '';
    this.dollyTarget = 0;
    this.serveFocusX = STATION_X;
    if (this.options.reducedMotion) this.dolly = 0;
    this.clearStack();
    this.carry.visible = false;
    this.scooper.visible = false;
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
    this.disposed = true;
    if (this.prepIsIdle) window.cancelIdleCallback(this.prepHandle);
    else window.clearTimeout(this.prepHandle);
    this.stop();
    this.cancelHdri?.();
    const canvas = this.renderer.domElement;
    canvas.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('pointercancel', this.handlePointerUp);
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
    this.post?.dispose();
    this.scene.environment?.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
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
    this.intro = Math.min(1, this.intro + dt / 0.85);
    if (this.serveT >= 0) {
      // a calm, readable pace: each ball takes a little over two seconds
      this.serveT += dt * 1.1;
      this.applyServe();
    } else {
      this.serveFocusX = STATION_X;
      this.scooper.visible = false;
    }
    if (this.glide < 1) {
      this.glide = Math.min(1, this.glide + dt / GLIDE_SECONDS);
      this.applyGlide();
    }

    // each step has its camera; the moves between them glide
    const still = this.options.reducedMotion;
    if (still) {
      this.stageVessel = this.step === 'vessel' ? 1 : 0;
      this.stageServe = 0;
      this.stageVesselV = this.stageServeV = 0;
    } else {
      [this.stageVessel, this.stageVesselV] = glide(this.stageVessel, this.stageVesselV, this.step === 'vessel' ? 1 : 0, 3.2, dt);
      [this.stageServe, this.stageServeV] = glide(this.stageServe, this.stageServeV, this.step === 'serving' ? 1 : 0, 2.9, dt);
    }
    // Keep the vessel trio calmly centered so hovering a balloon never pulls it away from the cursor
    this.vesselLookX = TRIO_X;
    // the vessel pointed at grows a touch, its foot never leaving the stone
    for (const [id, item] of this.trio.items) {
      const target = !still && this.step === 'vessel' && this.hoveredVessel === id ? 1 : 0;
      const lift = damp((item.userData.lift as number | undefined) ?? 0, target, 6, dt);
      item.userData.lift = lift;
      const grow = 1 + 0.05 * lift;
      item.scale.setScalar(grow);
      item.position.y = HOLDER_FOOT * (grow - 1);
    }

    // camera: on narrow screens it tracks the active tub / station along the counter
    const aspect = this.width / this.height;
    const narrow = aspect < 1.2;
    const followX = narrow ? THREE.MathUtils.clamp(this.serveFocusX, -3, 3) * 0.85 : 0;
    [this.cameraX, this.cameraXV] = glide(this.cameraX, this.cameraXV, followX, 3.4, dt);
    [this.followServeX, this.followServeXV] = glide(this.followServeX, this.followServeXV, this.serveFocusX, 3.6, dt);

    // the presentation dolly and the lean towards a tub, on springs (frame-rate independent: the
    // same glide at 60 or 144 Hz); the pointer parallax stays a slow, plain ease
    if (this.options.reducedMotion) {
      this.dollyV = 0;
    } else {
      [this.dolly, this.dollyV] = glide(this.dolly, this.dollyV, this.dollyTarget, 2.8, dt);
    }
    const hoverTub = this.hovered ? this.tubById(this.hovered) : undefined;
    const canLean = !narrow && this.serveT < 0 && this.step === 'flavors' && !this.options.reducedMotion;
    if (hoverTub) [this.leanX, this.leanXV] = glide(this.leanX, this.leanXV, hoverTub.top.x, 4.2, dt);
    const leanTarget = canLean && hoverTub ? 1 : 0;
    [this.lean, this.leanV] = glide(this.lean, this.leanV, leanTarget, 3.6, dt);
    this.parallaxX = damp(this.parallaxX, this.parallaxTargetX, 2.2, dt);
    this.parallaxY = damp(this.parallaxY, this.parallaxTargetY, 2.2, dt);

    // 360° turntable spin on the 3D gelato scoops (and 3D kraft cup); keep photographed 2D cones
    // facing the camera so they never turn edge-on or vanish when rotated.
    if (this.step === 'done') {
      if (!this.dragging) {
        this.spinAngle += this.spinVel;
        this.spinVel *= Math.exp(-dt * 5.2);
        if (!still && Math.abs(this.spinVel) < 0.0018) {
          this.spinAngle += dt * 0.14;
        }
      }
    } else {
      this.dragging = false;
      this.spinVel = 0;
      this.spinAngle = damp(this.spinAngle, 0, 5, dt);
    }
    this.scoopGroup.rotation.y = this.spinAngle;
    this.cup.rotation.y = this.vessel === 'cup' ? this.spinAngle : 0;

    if (this.garnishT >= 0) {
      this.updateGarnish(dt);
    }

    this.ambient(dt);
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
    if (this.post) this.post.render(this.time, this.options.reducedMotion);
    else this.renderer.render(this.scene, this.camera);
    this.emitLayout();
    this.emitVesselLayout();
  }

  private placeCamera(): void {
    const aspect = this.width / this.height;
    // fit the whole counter on wide screens; on phones show about half of it
    // (on a wide screen the flavors are chosen on the tubs themselves: the counter fills the width)
    const halfWidth = aspect < 1.2 ? 2.2 : COUNTER_W / 2 + 0.1;
    const tanHalf = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    const fit = halfWidth / (tanHalf * Math.max(0.4, aspect));
    const walkIn = this.options.reducedMotion ? 0 : 1 - ease(this.intro);
    const d = THREE.MathUtils.clamp(this.dolly, 0, 1);
    const baseDistance = THREE.MathUtils.clamp(fit, 7, 20) * (1 + 0.2 * walkIn);
    const leaning = THREE.MathUtils.clamp(this.lean, 0, 1) * (1 - d);
    // while the balls are made, the camera comes in and travels with the spade along the counter
    const serving = THREE.MathUtils.clamp(this.stageServe, 0, 1) * (1 - d);
    const distance = baseDistance * (1 - 0.52 * d) * (1 - 0.2 * leaning) * (1 - 0.22 * serving);

    const px = aspect >= 1.2 ? this.parallaxX * (1 - 0.6 * d) : 0;
    const py = aspect >= 1.2 ? this.parallaxY * (1 - 0.6 * d) : 0;
    const roamX = THREE.MathUtils.lerp(this.cameraX + this.leanX * 0.6 * leaning, this.followServeX * 0.65, serving);
    const focusX = THREE.MathUtils.lerp(roamX, STATION_X, d);
    // eye level a little above the glass: the vitrine and the gelatiere fill the frame, the floor
    // is a strip at the bottom instead of half the picture
    // on a phone the vitrine sits lower and bigger, the tubs are what the thumb taps
    const focusY = THREE.MathUtils.lerp(
      2.25 + (aspect < 1.2 ? 0.45 : 0) - 0.22 * leaning - 0.15 * serving,
      GLASS_TOP + 0.46,
      d,
    );
    const focusZ = THREE.MathUtils.lerp(-0.5, LEDGE_Z, d);
    const eye = new THREE.Vector3(
      focusX + px,
      THREE.MathUtils.lerp(2.3 + baseDistance * 0.14 - 0.9 * walkIn, GLASS_TOP + 1.0, d) + py,
      distance,
    );
    // the pointer moves the eye and the look together: the counter stays square, its lines level
    const look = new THREE.Vector3(focusX + px, focusY + py * 0.5, focusZ);

    // the first step: the three vessels on the ledge from a guest's height, a step back, so they
    // stand on the stone with the shelves behind them; the upper part of the picture is left to the
    // balloons that explain them
    const v = THREE.MathUtils.clamp(this.stageVessel, 0, 1);
    if (v > 0.0005) {
      // half the picture's height, in world units at the trio: wide enough for the three on a phone
      // on a screen, the three stand about 290 px apart so their balloons never touch; on a phone the
      // shot widens until the outer balloons fit (the middle one floats higher)
      const halfH = aspect >= 1 ? THREE.MathUtils.clamp(this.height * 0.0013, 0.92, 1.3) : 1.3 / Math.max(0.3, aspect);
      const near = halfH / tanHalf;
      const lookY = GLASS_TOP + 0.04 + halfH * 0.72;
      const vesselEye = new THREE.Vector3(
        this.vesselLookX + px * 0.14,
        lookY + 0.28 + py * 0.12 + 0.35 * walkIn,
        LEDGE_Z + near * (1 + 0.22 * walkIn),
      );
      const vesselLook = new THREE.Vector3(this.vesselLookX + px * 0.1, lookY + py * 0.08, LEDGE_Z);
      eye.lerp(vesselEye, v);
      look.lerp(vesselLook, v);
    }

    this.camera.position.copy(eye);
    this.camera.lookAt(look);
  }

  /** The chosen vessel along the ledge, from its place in the trio to the station, in a low arc. */
  private applyGlide(): void {
    const t = ease(this.glide);
    this.served.position.x = THREE.MathUtils.lerp(this.glideFromX, STATION_X, t);
    this.served.position.y = CONE_ON_LEDGE_Y + Math.sin(Math.PI * this.glide) * 0.2;
    this.served.rotation.z = Math.sin(Math.PI * this.glide) * -0.08;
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

    // realistic stainless-steel + walnut scooper dipping, sweeping, carrying & placing each scoop
    const id = this.serveIds[pose.scoop];
    const tub = id ? this.tubById(id) : undefined;
    const tubPos = tub
      ? tub.top.clone()
      : new THREE.Vector3(STATION_X, GLASS_TOP + 0.25, LEDGE_Z);
    const to = id ? this.stackWorldPosition(pose.scoop) : new THREE.Vector3(STATION_X, GLASS_TOP + 0.5, LEDGE_Z);

    const activeScoop =
      Boolean(id) &&
      pose.phase !== 'idle' &&
      pose.phase !== 'present' &&
      pose.phase !== 'done';

    if (activeScoop && id) {
      this.scooper.visible = true;
      const hoverAboveTub = new THREE.Vector3(tubPos.x, tubPos.y + 0.36, tubPos.z + 0.06);
      const dipInTub = new THREE.Vector3(tubPos.x, tubPos.y + 0.04, tubPos.z + 0.02);
      const hoverAboveCone = new THREE.Vector3(to.x, to.y + 0.17, to.z + 0.03);

      if (pose.phase === 'walk') {
        const u = Math.min(1, Math.max(0, (pose.x - STATION_X) / (tubPos.x - STATION_X || 1)));
        this.scooper.position.set(
          pose.x,
          THREE.MathUtils.lerp(GLASS_TOP + 0.56, hoverAboveTub.y, u),
          THREE.MathUtils.lerp(LEDGE_Z + 0.06, hoverAboveTub.z, u)
        );
        this.scooper.rotation.set(-0.18, -0.22, -0.22);
      } else if (pose.phase === 'dip') {
        this.scooper.position.lerpVectors(hoverAboveTub, dipInTub, pose.reach);
        this.scooper.rotation.set(-0.18 - 0.32 * pose.reach, -0.22, -0.22 - 0.15 * pose.reach);
      } else if (pose.phase === 'sweep') {
        const s = ease(pose.sweep);
        this.scooper.position.set(
          dipInTub.x + (s - 0.5) * 0.24,
          dipInTub.y + Math.sin(Math.PI * s) * 0.04,
          dipInTub.z + Math.sin(Math.PI * s) * 0.03
        );
        this.scooper.rotation.set(-0.48 + 0.42 * s, -0.2 + 0.25 * s, -0.35 + 0.5 * s);
      } else if (pose.phase === 'lift') {
        const u = 1 - pose.reach;
        this.scooper.position.set(
          dipInTub.x + 0.12 * (1 - u * 0.5),
          THREE.MathUtils.lerp(dipInTub.y, hoverAboveTub.y + 0.08, u),
          dipInTub.z
        );
        this.scooper.rotation.set(-0.06 + 0.04 * u, 0.05, 0.14 - 0.1 * u);
      } else if (pose.phase === 'back') {
        const span = STATION_X - tubPos.x;
        const u = Math.abs(span) > 0.001 ? THREE.MathUtils.clamp((pose.x - tubPos.x) / span, 0, 1) : 1;
        this.scooper.position.set(
          pose.x,
          THREE.MathUtils.lerp(hoverAboveTub.y + 0.08, hoverAboveCone.y, u) + Math.sin(Math.PI * u) * 0.16,
          THREE.MathUtils.lerp(hoverAboveTub.z, hoverAboveCone.z, u)
        );
        this.scooper.rotation.set(-0.02, 0.05 * (1 - u), 0.04 * (1 - u));
      } else if (pose.phase === 'place') {
        const k = ease(pose.placing);
        this.scooper.position.set(
          hoverAboveCone.x + k * 0.08,
          hoverAboveCone.y + Math.sin(Math.PI * k) * 0.08,
          hoverAboveCone.z + k * 0.04
        );
        // wrist tilts cleanly to release the scoop onto the cone/cup
        this.scooper.rotation.set(0.58 * Math.sin(Math.PI * Math.min(1, k * 1.15)), 0, 0.22 * k);
      }

      if (pose.ball > 0 || (pose.placing > 0 && pose.placing < 1)) {
        this.carry.visible = true;
        this.carry.material = this.gelatoMaterial(id);
        const bowlPos = this.scooper.position.clone().add(new THREE.Vector3(0, 0.025, 0));
        if (pose.placing > 0) {
          const k = ease(pose.placing);
          this.carry.position.lerpVectors(bowlPos, to, k);
          this.carry.position.y += Math.sin(Math.PI * k) * 0.08;
        } else {
          this.carry.position.copy(bowlPos);
        }
        const size = pose.placing > 0 ? 1 : pose.ball;
        this.carry.scale.setScalar(SERVE_SCALE * Math.max(0.001, size));
        this.carry.scale.y *= 0.78 + 0.22 * size;
      } else {
        this.carry.visible = false;
      }
    } else {
      this.scooper.visible = false;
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
      this.triggerGarnish();
      this.options.onServeEnd?.();
    }
  }

  private stackWorldPosition(index: number): THREE.Vector3 {
    const slot = this.scoopSlot(index);
    this.scoopGroup.updateMatrixWorld(true);
    return this.scoopGroup.localToWorld(new THREE.Vector3(slot.x, slot.y + BALL_CENTER, slot.z));
  }

  private vesselMouthY(): number {
    // Deeply seated inside the vessel rim so scoop #0 completely fills the waffle V-notch and cup lip with zero gap
    if (this.vessel === 'cup') return CUP_MOUTH_Y - 0.42;
    if (this.vessel === 'cone-pistacchio') return VESSEL_TOP['casquinha-artesanal'] - 0.96;
    return VESSEL_TOP['casquinha-artesanal'] - 0.84;
  }

  /** Organic nestled coordinates & scale per stacked scoop (tight overlap, subtle artisanal asymmetry). */
  private scoopSlot(index: number): {
    x: number;
    y: number;
    z: number;
    sx: number;
    sy: number;
    sz: number;
    rotZ: number;
  } {
    const top = this.vesselMouthY();
    const baseY = scoopRestY(top, 0) - 0.14;
    if (index === 0) {
      return { x: 0, y: baseY, z: 0, sx: 1.05, sy: 1.05, sz: 1.05, rotZ: -0.04 };
    }
    if (index === 1) {
      return { x: 0.05, y: baseY + 1.12, z: 0.03, sx: 0.97, sy: 0.98, sz: 0.97, rotZ: 0.055 };
    }
    return { x: -0.05, y: baseY + 2.12, z: 0.02, sx: 0.9, sy: 0.95, sz: 0.9, rotZ: -0.05 };
  }

  private pickVessel(event: MouseEvent): ServeVessel | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.set(
      ((event.clientX - rect.left) / rect.width) * 2 - 1,
      -((event.clientY - rect.top) / rect.height) * 2 + 1
    );
    this.raycaster.setFromCamera(this.pointer, this.camera);
    for (const hit of this.raycaster.intersectObjects(this.trio.group.children, true)) {
      let node: THREE.Object3D | null = hit.object;
      while (node && !node.userData.vessel) node = node.parent;
      if (node?.visible) return node.userData.vessel as ServeVessel;
    }
    return null;
  }

  private layoutStack(): void {
    this.stack.forEach((mesh, i) => {
      const slot = this.scoopSlot(i);
      mesh.position.set(slot.x, slot.y, slot.z);
      mesh.scale.set(slot.sx, slot.sy, slot.sz);
      mesh.rotation.z = slot.rotZ;
      // pressed onto the ball below: the collar hugs it tightly
      if (mesh.morphTargetInfluences) mesh.morphTargetInfluences[0] = i > 0 ? 1 : 0;
    });
  }

  private clearStack(): void {
    for (const mesh of this.stack) this.scoopGroup.remove(mesh);
    this.stack.length = 0;
  }

  // ================================================================ picking

  private readonly handlePointerDown = (event: PointerEvent) => {
    if (this.step !== 'done' || event.button !== 0) return;
    if (this.pickVessel(event)) return;
    this.dragging = true;
    this.dragMoved = false;
    this.dragLastX = event.clientX;
    this.spinVel = 0;
    this.renderer.domElement.style.cursor = 'grabbing';
  };

  private readonly handlePointerUp = () => {
    if (!this.dragging) return;
    this.dragging = false;
    this.renderer.domElement.style.cursor = this.step === 'done' ? 'grab' : '';
  };

  private readonly handlePointerMove = (event: PointerEvent) => {
    if (this.dragging && this.step === 'done') {
      const dx = event.clientX - this.dragLastX;
      this.dragLastX = event.clientX;
      if (Math.abs(dx) > 1.5) this.dragMoved = true;
      this.spinAngle += dx * 0.012;
      this.spinVel = dx * 0.011;
      if (!this.spunOnce && this.dragMoved) {
        this.spunOnce = true;
        this.options.onSpin?.();
      }
      return;
    }
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0 && !this.options.reducedMotion) {
      const nx = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      const ny = ((event.clientY - rect.top) / rect.height) * 2 - 1;
      this.parallaxTargetX = nx * 0.26;
      this.parallaxTargetY = -ny * 0.1;
    }
    // on the ledge, the vessels answer the pointer while choosing or assembling (so the guest can
    // switch vessels directly on the counter); the tubs answer while choosing flavors
    const tub = this.step === 'flavors' ? this.pickTub(event) : null;
    if (tub !== this.pointedTub) {
      this.pointedTub = tub;
      this.options.onTubHover?.(tub);
    }
    const canPickVessel = this.step === 'vessel' || this.step === 'flavors' || this.step === 'done';
    const vessel = !tub && canPickVessel ? this.pickVessel(event) : null;
    if (vessel !== this.hoveredVessel && canPickVessel) {
      this.options.onVesselHover?.(vessel);
      this.setHoverVessel(vessel);
    }
    const canvas = this.renderer.domElement;
    canvas.style.cursor = vessel ? 'pointer' : this.step === 'done' ? 'grab' : '';
    canvas.dataset.tub = tub ? 'on' : '';
  };

  private readonly handlePointerLeave = () => {
    this.parallaxTargetX = 0;
    this.parallaxTargetY = 0;
    if (this.hoveredVessel) {
      this.options.onVesselHover?.(null);
      this.setHoverVessel(null);
    }
    if (this.pointedTub) {
      this.pointedTub = null;
      this.options.onTubHover?.(null);
    }
    this.renderer.domElement.dataset.tub = '';
  };

  private readonly handleClick = (event: MouseEvent) => {
    if (this.dragMoved) {
      this.dragMoved = false;
      return;
    }
    if (this.step === 'flavors') {
      const tub = this.pickTub(event);
      if (tub) {
        this.options.onTubPick?.(tub);
        return;
      }
      const vessel = this.pickVessel(event);
      if (vessel) this.options.onVesselPick?.(vessel);
      return;
    }
    if (this.step !== 'vessel' && this.step !== 'done') return;
    const vessel = this.pickVessel(event);
    if (vessel) this.options.onVesselPick?.(vessel);
  };

  /** The tub under the pointer (its photo or its modelled heap), if any. */
  private pickTub(event: MouseEvent): string | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.set(
      ((event.clientX - rect.left) / rect.width) * 2 - 1,
      -((event.clientY - rect.top) / rect.height) * 2 + 1
    );
    this.raycaster.setFromCamera(this.pointer, this.camera);
    // the photos are cut out: a hit on the clear part of one (above a front tub's heap) goes on to
    // the tub that shows there
    for (const hit of this.raycaster.intersectObjects(
      this.tubs.map((t) => t.mound),
      false
    )) {
      const map = ((hit.object as THREE.Mesh).material as THREE.MeshBasicMaterial).map;
      if (map && hit.uv && alphaAt(map, hit.uv) < 0.35) continue;
      return this.tubs.find((t) => t.mound === hit.object)?.id ?? null;
    }
    return null;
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
      // a photographed tub has no tray to light up: the photo itself brightens a touch
      const photo = tub.mound.material as THREE.MeshBasicMaterial;
      if (photo.isMeshBasicMaterial) photo.color.setScalar(hovered ? 1.14 : selected ? 1.06 : 1);
      tub.group.position.y = (tub.group.userData.baseY as number) + (hovered ? 0.06 : selected ? 0.03 : 0);
    }
  }

  private emitVesselLayout(): void {
    // Only project vessel balloons while step === 'vessel' (avoids 60fps React re-renders during serving/done)
    if (this.step !== 'vessel' || !this.options.onVesselLayout) return;
    const v = new THREE.Vector3();
    const points: VesselPoint[] = [];
    // Project all three balloons onto one calm, uniform horizontal baseline above the resting vessels
    // (independent of hover lift or cup/cone height differences, so cards never stair-step or jitter).
    const uniformTopY = CONE_ON_LEDGE_Y + 3.25 * SERVE_SCALE;
    for (const [id, item] of this.trio.items) {
      const baseX = (item.userData.baseX as number | undefined) ?? item.position.x;
      const worldX = this.trio.group.position.x + baseX * SERVE_SCALE;
      v.set(worldX, uniformTopY, LEDGE_Z).project(this.camera);
      points.push({
        id,
        x: Math.round((((v.x + 1) / 2) * this.width) / 4) * 4,
        top: Math.round((((1 - v.y) / 2) * this.height) / 4) * 4,
        visible: item.visible && v.z < 1 && v.x > -1 && v.x < 1,
      });
    }
    const key = points.map((p) => `${p.x},${p.top},${p.visible ? 1 : 0}`).join('|');
    if (key === this.lastVesselLayout) return;
    this.lastVesselLayout = key;
    this.options.onVesselLayout(points);
  }

  private emitLayout(): void {
    // Only project tub tags while picking flavors (eliminates 60fps React re-renders while camera tracks serving)
    if (this.step !== 'flavors' || !this.options.onLayout) return;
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

  // ================================================================ preparing ahead

  /**
   * Builds each chosen flavor's gelato in an idle moment, as soon as it is picked: its texture is
   * painted, uploaded and its shader compiled before "Montar" is pressed, not on that click (which
   * used to paint every texture, read it back and compile on the spot, and froze the page).
   */
  private queueScoops(ids: ReadonlyArray<string>): void {
    for (const id of ids) {
      if (!this.gelatoMaterials.has(id) && !this.prepQueue.includes(id)) this.prepQueue.push(id);
    }
    this.schedulePrep();
  }

  private schedulePrep(): void {
    if (this.prepHandle || this.prepQueue.length === 0 || this.disposed) return;
    const run = () => {
      this.prepHandle = 0;
      const id = this.prepQueue.shift();
      if (id && !this.disposed) this.warmMaterial(this.gelatoMaterial(id));
      this.schedulePrep();
    };
    this.prepIsIdle = typeof window.requestIdleCallback === 'function';
    this.prepHandle = this.prepIsIdle
      ? window.requestIdleCallback(run, { timeout: 500 })
      : window.setTimeout(run, 40);
  }

  /** Uploads a material's textures and compiles its shader (in parallel where the browser can). */
  private warmMaterial(material: THREE.Material): void {
    if (this.disposed) return;
    for (const value of Object.values(material)) {
      if (value instanceof THREE.Texture) this.renderer.initTexture(value);
    }
    // the shader differs by whether the mesh receives shadows: the balls on the cone do, the one
    // carried on the spade does not, so both are prepared
    const group = new THREE.Group();
    for (const receives of [true, false]) {
      const probe = new THREE.Mesh(this.scoopGeometry, material);
      probe.castShadow = true;
      probe.receiveShadow = receives;
      group.add(probe);
    }
    void precompile(this.renderer, group, this.camera, this.scene, this.post !== null).catch(() => undefined);
  }

  /**
   * three.js compiles a shader the first time its object is drawn on screen: the spade and the
   * carried ball (hidden until the first serve) and the corners the close-up camera discovers would
   * all compile mid-performance. The whole room is compiled now instead, out of view included.
   */
  private warmServeProps(): void {
    if (this.disposed) return;
    const scooper = this.scooper.visible;
    const carry = this.carry.visible;
    this.scooper.visible = true;
    this.carry.visible = true;
    // the programs are created synchronously by the call; only their completion is awaited
    void precompile(this.renderer, this.scene, this.camera, this.scene, this.post !== null).catch(() => undefined);
    this.scooper.visible = scooper;
    this.carry.visible = carry;
  }

  /** A late texture (the gelato photo) is ready: show it, even when the loop is paused. */
  private readonly repaint = () => {
    if (!this.running) this.render();
  };

  /** Registers a texture for disposal and hands it back. */
  private own<T extends { dispose(): void }>(item: T): T {
    this.disposables.push(item);
    return item;
  }

  private buildLights(): void {
    // the light of the home's room once the camera is inside: the same key, fill and sky
    const key = new THREE.DirectionalLight(ROOM_LIGHT.keyColor, ROOM_LIGHT.keyIntensity);
    key.target.position.copy(ROOM_LIGHT.keyTarget);
    key.position.copy(ROOM_LIGHT.keyTarget).add(ROOM_LIGHT.keyFrom);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    const cam = key.shadow.camera;
    cam.left = -12;
    cam.right = 12;
    cam.top = 10;
    cam.bottom = -8;
    cam.near = 2;
    cam.far = 48;
    key.shadow.bias = -0.0005;
    key.shadow.radius = 4;
    key.shadow.normalBias = 0.04;
    const fill = new THREE.DirectionalLight(ROOM_LIGHT.fillColor, ROOM_LIGHT.fillIntensity);
    fill.position.copy(ROOM_LIGHT.fillFrom);
    this.scene.add(
      key,
      key.target,
      fill,
      // the strip lights inside the glass canopy (the same as in the home's vitrine)
      createVitrineLights(),
      new THREE.HemisphereLight(ROOM_LIGHT.hemiSky, ROOM_LIGHT.hemiGround, ROOM_LIGHT.hemiIntensity),
    );
  }

  private buildRoom(): void {
    // the home's room: the photographed back wall, cream plaster side walls, the cacos floor and
    // the beam with its three lamps. Deep enough that the camera's walk-in starts inside it
    const room = createRoom(this.disposables, () => {
      if (!this.running) this.render();
    }, 36);
    this.lamps = room.lamps;
    this.scene.add(room.group);
  }

  private buildVitrine(): void {
    // the same soft reflection on the glass as at the end of the home's walk
    const counter = createCounter(this.disposables, 0.3);
    this.scene.add(counter);
    this.sweep = createGlassSweep(counter, this.own(createSweepTexture()));

    // the tubs: two rows, tilted towards the guest, heaped like in an Italian vitrine
    const row = createTubRow({
      flavorIds: this.options.flavorIds,
      unavailableIds: this.options.unavailableIds,
      moundMaterial: (id) => this.moundMaterial(id),
      disposables: this.disposables,
      onTexture: () => {
        if (!this.running) this.render();
      },
    });
    this.scene.add(row.group);
    this.tubs.push(...row.tubs);
    this.mist = createColdMist(row.tubs, this.own(createPuffTexture()), this.disposables);
    this.scene.add(this.mist.group);
  }

  /** The tub's gelato: the balls' paint laid out at the tub's scale, plus the occlusion baked in the heap. */
  private moundMaterial(id: string): THREE.MeshPhysicalMaterial {
    let material = this.moundMaterials.get(id);
    if (!material) {
      const look = getFlavorLook(id);
      const map = createMoundTexture(look, hashString(id), this.repaint);
      this.disposables.push(map);
      material = createGelatoMaterial(look, map, this.surface, this.crystal);
      material.vertexColors = true;
      this.moundMaterials.set(id, material);
    }
    return material;
  }

  private gelatoMaterial(id: string): THREE.MeshPhysicalMaterial {
    let material = this.gelatoMaterials.get(id);
    if (!material) {
      const look = getFlavorLook(id);
      const map = createScoopTexture(look, hashString(id), this.repaint);
      this.disposables.push(map);
      material = createGelatoMaterial(look, map, this.surface, this.crystal);
      const made = material;
      // the photo swaps the maps (and the bump) when it arrives: prepare the new look right away
      applyTubPhotoToScoop(id, material, () => {
        this.repaint();
        this.warmMaterial(made);
      });
      this.gelatoMaterials.set(id, material);
    }
    return material;
  }

  /** Authentic brushed stainless-steel & turned walnut Italian gelato scooper, scaled to real cone proportion. */
  private buildScooper(): THREE.Group {
    const group = new THREE.Group();

    const steel = this.own(
      new THREE.MeshStandardMaterial({
        color: '#cdd2d6',
        metalness: 0.72,
        roughness: 0.42,
        envMapIntensity: 0.45,
        side: THREE.DoubleSide,
      })
    );
    const brass = this.own(
      new THREE.MeshStandardMaterial({
        color: '#b88f47',
        metalness: 0.74,
        roughness: 0.36,
        envMapIntensity: 0.5,
      })
    );
    const walnutTex = loadPbrTexture('walnut_wood.jpg', 0.5, 0.5, this.repaint);
    this.disposables.push(walnutTex);
    const walnut = this.own(
      new THREE.MeshStandardMaterial({
        map: walnutTex,
        color: '#8f694d',
        roughness: 0.54,
        metalness: 0.04,
      })
    );

    // Hemispherical stainless-steel scoop bowl centered at origin (scaled to match cone mouth & scoop ball)
    const bowlGeo = this.own(new THREE.SphereGeometry(0.28, 20, 14, 0, Math.PI * 2, Math.PI * 0.46, Math.PI * 0.54));
    const bowl = new THREE.Mesh(bowlGeo, steel);

    const rimGeo = this.own(new THREE.TorusGeometry(0.276, 0.017, 8, 24));
    const rim = new THREE.Mesh(rimGeo, steel);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.03;

    // Inner mechanical sweep blade
    const bladeGeo = this.own(new THREE.TorusGeometry(0.25, 0.01, 6, 18, Math.PI));
    const blade = new THREE.Mesh(bladeGeo, steel);
    blade.rotation.z = Math.PI;
    blade.position.y = 0.02;

    // Ergonomic angled neck, brass ferrule collar & turned walnut handle extending upward and back-right
    const handleGroup = new THREE.Group();
    handleGroup.position.set(0.22, 0.05, -0.05);
    handleGroup.rotation.set(-0.42, 0.24, -0.82);

    const neckGeo = this.own(new THREE.CylinderGeometry(0.034, 0.044, 0.52, 10));
    const neck = new THREE.Mesh(neckGeo, steel);
    neck.position.y = 0.26;

    const ferruleGeo = this.own(new THREE.CylinderGeometry(0.062, 0.052, 0.1, 14));
    const ferrule = new THREE.Mesh(ferruleGeo, brass);
    ferrule.position.y = 0.55;

    const gripPts = [
      new THREE.Vector2(0.052, 0),
      new THREE.Vector2(0.068, 0.22),
      new THREE.Vector2(0.082, 0.56),
      new THREE.Vector2(0.072, 0.84),
      new THREE.Vector2(0.042, 0.96),
      new THREE.Vector2(0, 0.98),
    ];
    const gripGeo = this.own(new THREE.LatheGeometry(gripPts, 16));
    const grip = new THREE.Mesh(gripGeo, walnut);
    grip.position.y = 0.6;

    const capGeo = this.own(new THREE.SphereGeometry(0.042, 12, 10));
    const cap = new THREE.Mesh(capGeo, brass);
    cap.position.y = 1.56;

    handleGroup.add(neck, ferrule, grip, cap);
    group.add(bowl, rim, blade, handleGroup);
    // Match real gelato scoop proportion (~0.095 world radius vs ~0.085 cone mouth & scoop radius)
    group.scale.setScalar(0.35);
    return group;
  }

  /** The photographed cone in its walnut holder on the travertine ledge. */
  private buildCone(variant: 'classic' | 'pistacchio'): THREE.Group {
    return createHeldCone(this.disposables, variant, this.repaint);
  }

  /** The photographed matte-cream cup resting flush on the travertine ledge. */
  private buildCup(): THREE.Group {
    return createHeldCup(this.disposables, this.repaint);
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

  /** Lightweight 32-particle pistachio & golden-crumb finishing shower over the completed gelato. */
  private buildGarnish(): { points: THREE.Points; seed: Float32Array } {
    const count = 32;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const seed = new Float32Array(count * 4);
    const palette = [
      new THREE.Color('#8fae56'), // toasted pistachio
      new THREE.Color('#a8c468'), // bright pistachio
      new THREE.Color('#d8a657'), // golden waffle crumb
      new THREE.Color('#c28740'), // caramel crunch
    ];
    for (let i = 0; i < count; i++) {
      const a = (i * 2.39996) % (Math.PI * 2);
      const r = 0.04 + ((i * 37) % 100) / 100 * 0.24;
      seed[i * 4] = Math.cos(a) * r;
      seed[i * 4 + 1] = 0.12 + ((i * 53) % 100) / 100 * 0.26;
      seed[i * 4 + 2] = Math.sin(a) * r;
      seed[i * 4 + 3] = ((i * 29) % 100) / 100 * 0.35; // stagger delay
      const col = palette[i % palette.length]!;
      colors[i * 3] = col.r;
      colors[i * 3 + 1] = col.g;
      colors[i * 3 + 2] = col.b;
    }
    const geo = this.own(new THREE.BufferGeometry());
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const mat = this.own(
      new THREE.PointsMaterial({
        size: 0.042,
        vertexColors: true,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      })
    );
    const points = new THREE.Points(geo, mat);
    points.frustumCulled = false;
    return { points, seed };
  }

  private triggerGarnish(): void {
    if (this.options.reducedMotion || this.stack.length === 0) return;
    const top = this.stackWorldPosition(this.stack.length - 1);
    this.garnish.position.set(top.x, top.y + 0.16, top.z);
    this.garnishT = 0;
    this.garnish.visible = true;
    this.updateGarnish(0);
  }

  private updateGarnish(dt: number): void {
    this.garnishT += dt;
    const duration = 1.45;
    if (this.garnishT >= duration) {
      this.garnishT = -1;
      this.garnish.visible = false;
      return;
    }
    const attr = this.garnish.geometry.getAttribute('position') as THREE.BufferAttribute;
    const arr = attr.array as Float32Array;
    const count = arr.length / 3;
    for (let i = 0; i < count; i++) {
      const delay = this.garnishSeed[i * 4 + 3]!;
      const t = Math.max(0, (this.garnishT - delay) / (duration - delay));
      arr[i * 3] = this.garnishSeed[i * 4]! * (1 + t * 0.35);
      arr[i * 3 + 1] = this.garnishSeed[i * 4 + 1]! - t * t * 0.56;
      arr[i * 3 + 2] = this.garnishSeed[i * 4 + 2]! * (1 + t * 0.35);
    }
    attr.needsUpdate = true;
    const mat = this.garnish.material as THREE.PointsMaterial;
    const fadeIn = Math.min(1, this.garnishT / 0.18);
    const fadeOut = Math.max(0, 1 - Math.max(0, this.garnishT - 0.85) / 0.6);
    mat.opacity = fadeIn * fadeOut * 0.92;
  }
}

/** A small copy of each cutout's alpha, read once, so the pointer can tell the tub from the clear around it. */
const ALPHA_W = 128;
const alphaMasks = new WeakMap<THREE.Texture, { data: Uint8ClampedArray; w: number; h: number } | null>();

/** The opacity (0…1) of a cutout photo at a point of it; 1 while the image is not there yet. */
function alphaAt(texture: THREE.Texture, uv: THREE.Vector2): number {
  let mask = alphaMasks.get(texture);
  if (mask === undefined) {
    const image = texture.image as (CanvasImageSource & { width: number; height: number }) | undefined;
    if (!image || !image.width) return 1;
    const w = ALPHA_W;
    const h = Math.max(1, Math.round((ALPHA_W * image.height) / image.width));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    mask = null;
    if (ctx) {
      ctx.drawImage(image, 0, 0, w, h);
      mask = { data: ctx.getImageData(0, 0, w, h).data, w, h };
    }
    alphaMasks.set(texture, mask);
  }
  if (!mask) return 1;
  const x = Math.min(mask.w - 1, Math.max(0, Math.floor(uv.x * mask.w)));
  // uv.y runs up the photo, the rows of the image run down
  const y = Math.min(mask.h - 1, Math.max(0, Math.floor((1 - uv.y) * mask.h)));
  return mask.data[(y * mask.w + x) * 4 + 3]! / 255;
}

/** Cord above a lamp of the room (see ROOM_LAMPS): the pivot of its swing. */
const LAMP_CORD = 0.4 + ROOM_LAMPS.cordLength;
/** The sky over the open room: the home's day sky, which tone maps to the page's cream. */
const ROOM_SKY = new THREE.Color().setRGB(1.1584, 1.0856, 0.996);
/** A sheen crosses the glass for SWEEP_RUN seconds, once every SWEEP_EVERY. */
const SWEEP_RUN = 2.6;
const SWEEP_EVERY = 9;

