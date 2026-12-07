import * as THREE from 'three';
import type { CatalystId, VesselId } from '../labTypes';
import { getCatalystLook, getFlavorLook } from './flavorLook';
import { createStudioEnvironment } from './studio';
import { createGelatoMaterial } from './gelatoMaterial';
import {
  CONE_H,
  CONE_R,
  VESSEL_TOP,
  buildCapsuleGeometry,
  buildConeDipGeometry,
  buildChunkGeometry,
  buildMeltDrips,
  BALL_CENTER,
  BALL_RADIUS,
  buildConeGeometry,
  buildCupGeometry,
  buildSauceCap,
  buildScoopGeometry,
  coneDipPoint,
  scoopRestY,
} from './geometry';
import {
  FORM_TOTAL,
  MELT_TOTAL,
  REST_SQUASH,
  buildSwarm,
  easeInCubic,
  easeOutCubic,
  formPose,
  meltPose,
  sampleSwarm,
  type BallPose,
  type SwarmPiece,
} from './formMotion';
import {
  createCapsuleTexture,
  createCupTexture,
  createCrystalNormal,
  createGelatoSurface,
  createScoopTexture,
  createShadowTexture,
  createTurntableTexture,
  createWaffleTextures,
  hashString,
  mulberry32,
  type GelatoSurface,
} from './textures';

/* ------------------------------------------------------------------ */
/* Public API                                                          */
/* ------------------------------------------------------------------ */

interface SceneScoop {
  readonly id: string;
}

export interface SceneState {
  readonly vesselId: VesselId;
  readonly catalystId: CatalystId;
  readonly scoops: ReadonlyArray<SceneScoop>;
}

/** Where a scoop's right edge lands on the canvas, in % of its width/height. */
export interface LayoutPoint {
  readonly x: number;
  readonly y: number;
}

/** Camera framing. Defaults are the Lab's (scene pushed left to leave room for the callouts). */
export interface SceneFraming {
  /** Fraction of the canvas width the scene is pushed left. */
  readonly viewShift?: number;
  readonly cameraDistance?: number;
  /** Height the camera looks at. */
  readonly targetY?: number;
}

export interface GelatoSceneOptions {
  readonly reducedMotion: boolean;
  readonly framing?: SceneFraming;
  /** When false the turntable cannot be dragged (the canvas never captures the pointer). */
  readonly interactive?: boolean;
  /** The lab-bench rings under the vessel. Off on the page, where the gelato just stands. */
  readonly showTurntable?: boolean;
  readonly onLayout: (points: ReadonlyArray<LayoutPoint>) => void;
  readonly onContextLost?: () => void;
}

/* ------------------------------------------------------------------ */
/* Tuning                                                              */
/* ------------------------------------------------------------------ */

const FLOOR_Y = -0.62;
const CAMERA_TARGET_Y = 2.85;
const CAMERA_DISTANCE = 18.4;
/** Fraction of the canvas width the scene is pushed left, leaving room for the callouts. */
const VIEW_SHIFT = 0.075;
const CAMERA_ELEVATION = (16 * Math.PI) / 180;
const SCOOP_BASE = 0.4;
/** The vessel rises from (and sinks back to) this far below its resting height. */
const RISE_DIST = 7;
/** Upper scoops settle onto the stack as soon as the removed ball starts to melt away. */
const SINK_DELAY = 0.3;

function hash01Local(n: number): number {
  const v = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return v - Math.floor(v);
}

interface Spring {
  x: number;
  v: number;
}

/** Semi-implicit spring. All springs here are (over)damped: gelato is viscous, it never wobbles. */
function stepSpring(s: Spring, target: number, k: number, c: number, dt: number): void {
  const sub = 2;
  const h = dt / sub;
  for (let i = 0; i < sub; i += 1) {
    s.v += (-k * (s.x - target) - c * s.v) * h;
    s.x += s.v * h;
  }
}

/* ------------------------------------------------------------------ */
/* Entities                                                            */
/* ------------------------------------------------------------------ */

type ScoopPhase = 'waiting' | 'scooping' | 'resting' | 'taking';

interface Topping {
  readonly object: THREE.Object3D;
  /** Returns false once the animation has finished. */
  update(dt: number): boolean;
  dispose(): void;
}

interface ScoopEntity {
  readonly id: string;
  readonly group: THREE.Group;
  index: number;
  /** Resting height of the ball centre (spring-driven when the stack changes). */
  y: number;
  vy: number;
  targetY: number;
  pendingTargetY: number;
  targetDelay: number;
  squash: Spring;
  squashTarget: number;
  /** The scoop mesh, whose "drape" morph target is driven by `drape`. */
  mesh: THREE.Mesh;
  /** 0 = plain ball, 1 = collar drooped over the ball underneath. */
  drape: Spring;
  phase: ScoopPhase;
  wait: number;
  /** Timeline of the current scooping / taking animation. */
  t: number;
  /** Vertical offset from the resting height during scooping/taking. */
  yRel: number;
  /** Uniform scale driven by the choreography (a ball melts to 0 while it is scooped out). */
  scaleK: number;
  /** The ingredients that fall and fuse into this ball while it forms. */
  swarm: Swarm | null;
  landed: boolean;
  pressed: boolean;
  topping: Topping | null;
  toppingKey: string;
  /** Pieces of the flavor's own ingredient resting on the top ball (when there is no topping). */
  garnish: THREE.InstancedMesh | null;
}

interface Swarm {
  readonly mesh: THREE.InstancedMesh;
  readonly pieces: ReadonlyArray<SwarmPiece>;
  dispose(): void;
}

interface Assembly {
  readonly vesselId: VesselId;
  readonly root: THREE.Group;
  readonly scoops: ScoopEntity[];
  /** 0 → below the floor, 1 → in place. */
  rise: number;
  riseWait: number;
  bump: Spring;
  leaving: boolean;
  leaveT: number;
}

/* ------------------------------------------------------------------ */
/* Scene                                                               */
/* ------------------------------------------------------------------ */

export class GelatoScene {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera: THREE.PerspectiveCamera;
  private readonly turntable = new THREE.Group();
  private readonly shadow: THREE.Mesh;
  private readonly clock = { last: 0 };
  private readonly options: GelatoSceneOptions;
  private readonly canvas: HTMLCanvasElement;
  private readonly viewShift: number;

  // shared, cached resources (disposed with the scene)
  private readonly disposables: Array<{ dispose(): void }> = [];
  private readonly waffle = createWaffleTextures();
  private readonly surface: GelatoSurface = createGelatoSurface();
  private readonly crystal = createCrystalNormal();
  private readonly scoopGeometries: Array<THREE.BufferGeometry | undefined> = [undefined, undefined, undefined];
  private readonly scoopMaterials = new Map<string, THREE.MeshPhysicalMaterial>();
  private chunkGeometry: THREE.BufferGeometry | null = null;
  private meltGeometry: THREE.BufferGeometry | null = null;
  private garnishMaterial: THREE.MeshStandardMaterial | null = null;
  private readonly coneGeometry = buildConeGeometry();
  private readonly dipGeometry = buildConeDipGeometry();
  private cupGeometry: THREE.LatheGeometry | null = null;
  private capsuleGeometry: THREE.LatheGeometry | null = null;
  private readonly coneMaterial: THREE.MeshStandardMaterial;
  private readonly lipMaterial: THREE.MeshStandardMaterial;
  private readonly dipMaterial: THREE.MeshPhysicalMaterial;
  private cupMaterial: THREE.MeshStandardMaterial | null = null;
  private capsuleMaterial: THREE.MeshStandardMaterial | null = null;

  // ingredient swarm (shared by every ball)
  private readonly swarmGeometry = buildChunkGeometry();
  private readonly swarmMaterial = new THREE.MeshStandardMaterial({
    roughness: 0.62,
    metalness: 0,
    flatShading: true,
  });

  private readonly dummy = new THREE.Object3D();
  // camera: `focus` 0 = whole gelato, 1 = macro on the top ball (critically damped, never bouncy)
  private readonly baseTargetY: number;
  private readonly baseDistance: number;
  private readonly focus: Spring = { x: 0, v: 0 };
  private focusTarget = 0;
  /** Phones and small screens get fewer particles and a cheaper camera. */
  private readonly lowPower: boolean;
  private assembly: Assembly | null = null;
  private readonly leavingAssemblies: Assembly[] = [];
  private state: SceneState | null = null;
  private raf = 0;
  private running = false;
  private visible = true;
  private time = 0;
  private reducedMotion: boolean;
  private dirty = true;
  private wasAnimating = true;
  private lastRenderMs = 0;

  // turntable interaction
  private yaw = -0.4;
  private spinVel = 0;
  private dragging = false;
  private lastInteraction = -10;
  private dragX = 0;
  private dragVel = 0;

  private pointerDown = (e: PointerEvent) => {
    this.dragging = true;
    this.dirty = true;
    this.dragX = e.clientX;
    this.dragVel = 0;
    this.spinVel = 0;
    this.lastInteraction = this.time;
    this.canvas.setPointerCapture(e.pointerId);
  };

  private pointerMove = (e: PointerEvent) => {
    if (!this.dragging) return;
    this.dirty = true;
    const dx = e.clientX - this.dragX;
    this.dragX = e.clientX;
    this.yaw += dx * 0.012;
    this.dragVel = this.dragVel * 0.6 + dx * 0.012 * 60 * 0.4;
    this.lastInteraction = this.time;
  };

  private pointerUp = (e: PointerEvent) => {
    if (!this.dragging) return;
    this.dragging = false;
    this.dirty = true;
    this.spinVel = Math.max(-7, Math.min(7, this.dragVel));
    this.lastInteraction = this.time;
    if (this.canvas.hasPointerCapture(e.pointerId)) this.canvas.releasePointerCapture(e.pointerId);
  };

  private contextLost = (e: Event) => {
    e.preventDefault();
    this.stop();
    this.options.onContextLost?.();
  };

  private tick = (now: number) => {
    if (!this.running) return;
    if (!this.wasAnimating && !this.dirty && !this.dragging && !this.reducedMotion && now - this.lastRenderMs < 33) {
      this.raf = requestAnimationFrame(this.tick);
      return;
    }
    const dt = Math.min(0.05, this.clock.last ? (now - this.clock.last) / 1000 : 0.016);
    this.clock.last = now;
    const animating = this.update(dt);
    this.wasAnimating = animating;
    if (!this.reducedMotion || animating || this.dirty) {
      this.renderer.render(this.scene, this.camera);
      this.lastRenderMs = now;
    }
    this.dirty = false;
    this.raf = requestAnimationFrame(this.tick);
  };

  constructor(canvas: HTMLCanvasElement, options: GelatoSceneOptions) {
    this.canvas = canvas;
    this.options = options;
    this.reducedMotion = options.reducedMotion;
    this.lowPower = window.matchMedia('(max-width: 760px)').matches;
    this.viewShift = options.framing?.viewShift ?? VIEW_SHIFT;
    const targetY = options.framing?.targetY ?? CAMERA_TARGET_Y;
    const distance = options.framing?.cameraDistance ?? CAMERA_DISTANCE;
    this.baseTargetY = targetY;
    this.baseDistance = distance;

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    // --- camera: fixed, slightly above, so scoop tops and toppings read well
    this.camera = new THREE.PerspectiveCamera(28, 1, 0.5, 80);
    this.camera.position.set(
      0,
      targetY + distance * Math.sin(CAMERA_ELEVATION),
      distance * Math.cos(CAMERA_ELEVATION)
    );
    this.camera.lookAt(0, targetY, 0);

    // --- light: soft studio env + warm key + rim
    this.scene.environment = createStudioEnvironment(this.renderer);
    this.scene.environmentIntensity = 0.62;

    const key = new THREE.DirectionalLight(0xfff0dc, 3.4);
    key.position.set(4.5, 9, 7);
    key.target.position.set(0, 3, 0);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.left = -4;
    key.shadow.camera.right = 4;
    key.shadow.camera.top = 8;
    key.shadow.camera.bottom = -2;
    key.shadow.camera.near = 1;
    key.shadow.camera.far = 30;
    key.shadow.bias = -0.0004;
    key.shadow.normalBias = 0.025;
    key.shadow.radius = 2;
    const rim = new THREE.DirectionalLight(0xffe0cc, 2.0);
    rim.position.set(-6, 5, -5);
    this.scene.add(key, key.target, rim);

    // --- floor: static soft shadow + rotating lab turntable
    const shadowTex = createShadowTexture();
    const turnTex = createTurntableTexture();
    const shadowMat = new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false });
    this.shadow = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 4.2), shadowMat);
    this.shadow.rotation.x = -Math.PI / 2;
    this.shadow.position.y = FLOOR_Y + 0.005;
    this.shadow.renderOrder = -2;
    this.scene.add(this.shadow);

    const ringMat = new THREE.MeshBasicMaterial({ map: turnTex, transparent: true, depthWrite: false });
    const rings = new THREE.Mesh(new THREE.PlaneGeometry(5.8, 5.8), ringMat);
    rings.rotation.x = -Math.PI / 2;
    rings.position.y = FLOOR_Y;
    rings.renderOrder = -3;
    rings.visible = options.showTurntable !== false;
    this.turntable.add(rings);
    this.scene.add(this.turntable);

    // --- shared materials
    this.coneMaterial = new THREE.MeshStandardMaterial({
      map: this.waffle.map,
      bumpMap: this.waffle.bump,
      bumpScale: 3,
      roughness: 0.82,
      side: THREE.DoubleSide,
    });
    this.lipMaterial = new THREE.MeshStandardMaterial({ color: '#e0b073', roughness: 0.75 });
    this.dipMaterial = new THREE.MeshPhysicalMaterial({
      color: '#3a1b10',
      roughness: 0.3,
      clearcoat: 0.7,
      clearcoatRoughness: 0.25,
    });
    this.disposables.push(
      shadowTex,
      turnTex,
      shadowMat,
      ringMat,
      rings.geometry,
      this.shadow.geometry,
      this.waffle.map,
      this.waffle.bump,
      this.surface.normal,
      this.surface.roughness,
      this.crystal,
      this.coneGeometry,
      this.dipGeometry,
      this.coneMaterial,
      this.lipMaterial,
      this.dipMaterial,
      this.swarmGeometry,
      this.swarmMaterial,
      ...(this.scene.environment ? [this.scene.environment] : [])
    );

    if (options.interactive !== false) {
      canvas.addEventListener('pointerdown', this.pointerDown);
      canvas.addEventListener('pointermove', this.pointerMove);
      canvas.addEventListener('pointerup', this.pointerUp);
      canvas.addEventListener('pointercancel', this.pointerUp);
    }
    canvas.addEventListener('webglcontextlost', this.contextLost);
  }

  /* ---------------------------------------------------------------- */
  /* Lifecycle                                                         */
  /* ---------------------------------------------------------------- */

  start(): void {
    if (this.running || !this.visible) return;
    this.running = true;
    this.clock.last = 0;
    this.raf = requestAnimationFrame(this.tick);
  }

  stop(): void {
    this.running = false;
    cancelAnimationFrame(this.raf);
  }

  /**
   * Runs the simulation forward by `seconds` in fixed steps and renders one frame. Used by the
   * dev bench and by screenshot tooling, so a given moment looks the same on any machine.
   */
  advance(seconds: number): void {
    const step = 1 / 60;
    let left = seconds;
    while (left > 1e-6) {
      const dt = Math.min(step, left);
      this.update(dt);
      left -= dt;
    }
    this.renderer.render(this.scene, this.camera);
  }

  setVisible(visible: boolean): void {
    this.visible = visible;
    if (visible) this.start();
    else this.stop();
  }

  /** 0 frames the whole gelato, 1 moves in on the top ball (macro). Eased by the scene. */
  setFocus(value: number): void {
    this.focusTarget = Math.min(1, Math.max(0, value));
    this.dirty = true;
  }

  private applyCamera(): void {
    const f = Math.min(1, Math.max(0, this.focus.x));
    const eased = f * f * (3 - 2 * f);
    const top = this.state ? VESSEL_TOP[this.state.vesselId] : 0;
    const count = this.state ? Math.max(0, this.state.scoops.length - 1) : 0;
    const ballY = scoopRestY(top, count) + BALL_CENTER + 0.1;
    const distance = this.baseDistance * (1 - 0.56 * eased);
    const targetY = this.baseTargetY + (ballY - this.baseTargetY) * eased;
    this.camera.position.set(
      0,
      targetY + distance * Math.sin(CAMERA_ELEVATION),
      distance * Math.cos(CAMERA_ELEVATION)
    );
    this.camera.lookAt(0, targetY, 0);
  }

  setReducedMotion(value: boolean): void {
    this.reducedMotion = value;
  }

  resize(width: number, height: number): void {
    if (width < 2 || height < 2) return;
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.setViewOffset(width, height, width * this.viewShift, 0, width, height);
    this.camera.updateProjectionMatrix();
    this.emitLayout();
    this.renderer.render(this.scene, this.camera);
  }

  dispose(): void {
    this.stop();
    const c = this.canvas;
    c.removeEventListener('pointerdown', this.pointerDown);
    c.removeEventListener('pointermove', this.pointerMove);
    c.removeEventListener('pointerup', this.pointerUp);
    c.removeEventListener('pointercancel', this.pointerUp);
    c.removeEventListener('webglcontextlost', this.contextLost);

    if (this.assembly) this.removeAssembly(this.assembly);
    for (const old of this.leavingAssemblies) this.removeAssembly(old);
    this.leavingAssemblies.length = 0;
    for (const material of this.scoopMaterials.values()) {
      material.map?.dispose();
      material.dispose();
    }
    this.scoopMaterials.clear();
    this.chunkGeometry?.dispose();
    this.meltGeometry?.dispose();
    this.garnishMaterial?.dispose();
    for (const item of this.disposables) item.dispose();
    this.disposables.length = 0;
    this.renderer.dispose();
    // Release the GPU context right away instead of waiting for GC (browsers cap live contexts).
    this.renderer.forceContextLoss();
  }

  /* ---------------------------------------------------------------- */
  /* State → scene diff                                                */
  /* ---------------------------------------------------------------- */

  setState(next: SceneState): void {
    const prev = this.state;
    this.state = next;
    this.dirty = true;

    const current = this.assembly;
    if (!current || current.vesselId !== next.vesselId) {
      this.rebuild(next, prev !== null);
    } else {
      this.reconcile(current, next);
    }
    if (this.focus.x > 0.001) this.applyCamera();
    this.emitLayout();
  }

  private rebuild(next: SceneState, animateOut: boolean): void {
    const old = this.assembly;
    if (old) {
      // Any ingredients still falling onto the old stack leave with it.
      for (const e of old.scoops) this.disposeSwarm(e);
      if (animateOut && !this.reducedMotion) {
        old.leaving = true;
        old.leaveT = 0;
        this.leavingAssemblies.push(old);
        this.spinVel += 3;
      } else {
        this.removeAssembly(old);
      }
    }

    const assembly = this.createAssembly(next.vesselId);
    this.assembly = assembly;
    this.turntable.add(assembly.root);
    const top = VESSEL_TOP[next.vesselId];
    const instant = this.reducedMotion;

    next.scoops.forEach((scoop, index) => {
      const entity = this.createScoop(scoop.id, index, top);
      // One ball is born every ~1.6 s, so the stack builds up layer by layer.
      entity.wait = instant ? 0 : 0.2 + index * 1.6;
      if (instant) this.settleInstantly(entity);
      assembly.root.add(entity.group);
      assembly.scoops.push(entity);
    });
    if (instant) {
      assembly.rise = 1;
      assembly.riseWait = 0;
    }
  }

  private reconcile(assembly: Assembly, next: SceneState): void {
    const top = VESSEL_TOP[next.vesselId];
    const nextIds = next.scoops.map((s) => s.id);
    let removedFromBelow = false;

    // A ball with another ball resting on it melts from underneath: the upper one has to wait
    // a moment and then sink into the gap, so decide that *before* anything changes state.
    const buried = new Set(
      assembly.scoops
        .filter((e) =>
          assembly.scoops.some(
            (o) => o !== e && o.index > e.index && (o.phase === 'resting' || o.phase === 'scooping')
          )
        )
        .map((e) => e.id)
    );

    let removedAny = false;
    for (const entity of [...assembly.scoops]) {
      if (entity.phase === 'taking' || nextIds.includes(entity.id)) continue;
      if (entity.phase === 'waiting' || entity.phase === 'scooping' || this.reducedMotion) {
        // Never fully on the stack (or no motion wanted): just remove it.
        this.removeScoop(assembly, entity);
        continue;
      }
      removedAny = true;
      removedFromBelow = removedFromBelow || buried.has(entity.id);
      entity.phase = 'taking';
      entity.t = 0;
      this.disposeSwarm(entity);
      this.applyPose(assembly, entity, meltPose(0));
    }

    nextIds.forEach((id, index) => {
      let entity = assembly.scoops.find((e) => e.phase !== 'taking' && e.id === id);
      if (!entity) {
        entity = this.createScoop(id, index, top);
        // replacing: wait until the old ball is on its way out
        if (removedAny) entity.wait = 0.9;
        if (this.reducedMotion) this.settleInstantly(entity);
        assembly.root.add(entity.group);
        assembly.scoops.push(entity);
      }
      entity.index = index;
      entity.pendingTargetY = scoopRestY(top, index);
      if (this.reducedMotion || entity.phase === 'waiting') {
        entity.targetY = entity.pendingTargetY;
        entity.y = entity.targetY;
        entity.targetDelay = 0;
      } else {
        // Scoops above a removed one sink only once the removed ball has mostly melted.
        const sinking = entity.targetY > entity.pendingTargetY + 1e-6;
        entity.targetDelay = sinking && removedFromBelow ? SINK_DELAY : 0;
      }
    });
  }

  private settleInstantly(entity: ScoopEntity): void {
    entity.y = entity.targetY;
    entity.phase = 'resting';
    entity.landed = true;
    entity.squash.x = REST_SQUASH;
    entity.drape.x = entity.index > 0 ? 1 : 0;
    entity.group.visible = true;
  }

  /* ---------------------------------------------------------------- */
  /* Builders                                                          */
  /* ---------------------------------------------------------------- */

  private createAssembly(vesselId: VesselId): Assembly {
    const root = new THREE.Group();
    root.add(this.createVessel(vesselId));
    root.position.y = -RISE_DIST;
    return {
      vesselId,
      root,
      scoops: [],
      rise: 0,
      riseWait: this.leavingAssemblies.length > 0 ? 0.3 : 0.1,
      bump: { x: 0, v: 0 },
      leaving: false,
      leaveT: 0,
    };
  }

  private createVessel(vesselId: VesselId): THREE.Group {
    const group = new THREE.Group();
    const shadowed = (mesh: THREE.Mesh) => {
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      return mesh;
    };

    if (vesselId === 'casquinha-artesanal' || vesselId === 'casquinha-premium') {
      const premium = vesselId === 'casquinha-premium';
      group.add(shadowed(new THREE.Mesh(this.coneGeometry, this.coneMaterial)));

      const lipGeo = new THREE.TorusGeometry(CONE_R + 0.005, 0.07, 12, 60);
      const lip = shadowed(new THREE.Mesh(lipGeo, premium ? this.dipMaterial : this.lipMaterial));
      lip.rotation.x = Math.PI / 2;
      lip.position.y = CONE_H;
      group.add(lip);
      this.pendingDispose(group, lipGeo);

      if (premium) {
        group.add(shadowed(new THREE.Mesh(this.dipGeometry, this.dipMaterial)));
        group.add(this.createGranella());
      }
    } else if (vesselId === 'copinho-lab') {
      if (!this.cupGeometry) {
        this.cupGeometry = buildCupGeometry();
        this.disposables.push(this.cupGeometry);
      }
      if (!this.cupMaterial) {
        const cupMap = createCupTexture();
        this.cupMaterial = new THREE.MeshStandardMaterial({ map: cupMap, roughness: 0.6 });
        this.disposables.push(cupMap, this.cupMaterial);
      }
      group.add(shadowed(new THREE.Mesh(this.cupGeometry, this.cupMaterial)));
    } else {
      if (!this.capsuleGeometry) {
        this.capsuleGeometry = buildCapsuleGeometry();
        this.disposables.push(this.capsuleGeometry);
      }
      if (!this.capsuleMaterial) {
        const capMap = createCapsuleTexture();
        this.capsuleMaterial = new THREE.MeshStandardMaterial({
          map: capMap,
          roughness: 0.42,
          metalness: 0.05,
        });
        this.disposables.push(capMap, this.capsuleMaterial);
      }
      group.add(shadowed(new THREE.Mesh(this.capsuleGeometry, this.capsuleMaterial)));
    }
    return group;
  }

  /** Geometries created per vessel instance are disposed with it. */
  private pendingDispose(owner: THREE.Object3D, item: { dispose(): void }): void {
    owner.userData.ownDisposables = [
      ...((owner.userData.ownDisposables as Array<{ dispose(): void }>) ?? []),
      item,
    ];
  }

  /** Roasted pistachio & hazelnut granella scattered over the chocolate dip. */
  private createGranella(): THREE.InstancedMesh {
    const count = 70;
    const geo = new THREE.IcosahedronGeometry(1, 0);
    const mat = new THREE.MeshStandardMaterial({ roughness: 0.7, flatShading: true });
    const mesh = new THREE.InstancedMesh(geo, mat, count);
    const rand = mulberry32(2026);
    const dummy = new THREE.Object3D();
    const palette = ['#9db876', '#7f9d57', '#dfb57b', '#c99a5c'].map((c) => new THREE.Color(c));
    for (let k = 0; k < count; k += 1) {
      const p = coneDipPoint(rand() * Math.PI * 2, Math.pow(rand(), 0.8));
      dummy.position.copy(p);
      dummy.rotation.set(rand() * 6, rand() * 6, rand() * 6);
      dummy.scale.setScalar(0.035 + rand() * 0.04);
      dummy.updateMatrix();
      mesh.setMatrixAt(k, dummy.matrix);
      mesh.setColorAt(k, palette[Math.floor(rand() * palette.length)]!);
    }
    mesh.castShadow = true;
    mesh.frustumCulled = false;
    this.pendingDispose(mesh, geo);
    this.pendingDispose(mesh, mat);
    return mesh;
  }

  /**
   * Gelato material: pale-ish colour from the flavour texture, micro relief + broken-up
   * roughness from the shared surface maps, and a faint self-lighting of the same colour that
   * stands in for the light scattering through real, slightly translucent ice cream.
   */
  private scoopMaterial(flavorId: string): THREE.MeshPhysicalMaterial {
    let material = this.scoopMaterials.get(flavorId);
    if (!material) {
      const look = getFlavorLook(flavorId);
      const map = createScoopTexture(look, hashString(flavorId));
      material = createGelatoMaterial(look, map, this.surface, this.crystal);
      this.scoopMaterials.set(flavorId, material);
    }
    return material;
  }

  private getScoopGeometry(flavorId: string): THREE.BufferGeometry {
    const seeds = [11, 47, 83] as const;
    const slot = hashString(flavorId) % seeds.length;
    let geometry = this.scoopGeometries[slot];
    if (!geometry) {
      geometry = buildScoopGeometry(seeds[slot]!);
      this.scoopGeometries[slot] = geometry;
      this.disposables.push(geometry);
    }
    return geometry;
  }

  private createScoop(flavorId: string, index: number, vesselTop: number): ScoopEntity {
    const geometry = this.getScoopGeometry(flavorId);
    const mesh = new THREE.Mesh(geometry, this.scoopMaterial(flavorId));
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.rotation.y = (hashString(flavorId) % 628) / 100;

    // the first ball in a cone softens a little over the rim
    if (index === 0 && vesselTop === VESSEL_TOP['casquinha-artesanal']) {
      this.meltGeometry ??= buildMeltDrips(11);
      const melt = new THREE.Mesh(this.meltGeometry, this.scoopMaterial(flavorId));
      melt.castShadow = true;
      mesh.add(melt);
    }

    const group = new THREE.Group();
    group.add(mesh);
    group.visible = false;

    const targetY = scoopRestY(vesselTop, index);
    const entity: ScoopEntity = {
      id: flavorId,
      group,
      index,
      y: targetY,
      vy: 0,
      targetY,
      pendingTargetY: targetY,
      targetDelay: 0,
      squash: { x: REST_SQUASH, v: 0 },
      squashTarget: REST_SQUASH,
      mesh,
      drape: { x: 0, v: 0 },
      phase: 'waiting',
      wait: 0,
      t: 0,
      yRel: 0,
      scaleK: 1,
      swarm: null,
      landed: false,
      pressed: false,
      topping: null,
      toppingKey: '',
      garnish: null,
    };
    group.position.y = targetY;
    return entity;
  }

  /* ---------------------------------------------------------------- */
  /* The ingredient swarm                                              */
  /* ---------------------------------------------------------------- */

  /** The real ingredients of a flavour, as a tiny palette: inclusions first, then the base. */
  private ingredientPalette(flavorId: string): THREE.Color[] {
    const look = getFlavorLook(flavorId);
    const tones = [...(look.bits ?? []).map((b) => b.color), look.swirl ?? look.dark, look.base];
    return tones.map((c) => new THREE.Color(c));
  }

  /** Pieces of pistachio, cacao, cherry… that fall, spiral in and melt into the new ball. */
  private createSwarm(entity: ScoopEntity): void {
    const palette = this.ingredientPalette(entity.id);
    const count = this.lowPower ? 26 : 44;
    const pieces = buildSwarm(count, hashString(entity.id), palette.length);
    const mesh = new THREE.InstancedMesh(this.swarmGeometry, this.swarmMaterial, count);
    mesh.frustumCulled = false;
    mesh.castShadow = false;
    pieces.forEach((piece, k) => {
      const tone = palette[piece.tone] ?? palette[0]!;
      mesh.setColorAt(k, tone.clone().offsetHSL(0, 0.04, (hash01Local(k + piece.tone) - 0.5) * 0.08));
    });
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    // parented to the ball's group so it follows the turntable; scale is reset by the swarm update
    entity.group.parent?.add(mesh);
    mesh.visible = false;
    entity.swarm = {
      mesh,
      pieces,
      dispose: () => {
        mesh.parent?.remove(mesh);
        mesh.dispose();
      },
    };
  }

  private disposeSwarm(entity: ScoopEntity): void {
    entity.swarm?.dispose();
    entity.swarm = null;
  }

  private writeSwarm(entity: ScoopEntity, t: number, centerY: number, ballScale: number): void {
    const swarm = entity.swarm;
    if (!swarm) return;
    const dummy = this.dummy;
    let live = false;
    swarm.pieces.forEach((piece, k) => {
      const s = sampleSwarm(piece, t, centerY, ballScale);
      if (s.scale <= 0.001) {
        dummy.scale.setScalar(0);
      } else {
        live = true;
        dummy.position.set(s.x, entity.y + s.y, s.z);
        dummy.rotation.set(
          piece.spin[0] * t,
          piece.spin[1] * t,
          piece.spin[2] * t
        );
        dummy.scale.set(piece.size * s.scale * 1.25, piece.size * s.scale * 0.85, piece.size * s.scale);
      }
      dummy.updateMatrix();
      swarm.mesh.setMatrixAt(k, dummy.matrix);
    });
    swarm.mesh.instanceMatrix.needsUpdate = true;
    swarm.mesh.visible = live;
  }

  /** Apply a choreography pose to the ball (turntable space). */
  private applyPose(assembly: Assembly, e: ScoopEntity, pose: BallPose): void {
    e.squashTarget = pose.squashTarget + (this.restSquash(assembly, e) - REST_SQUASH);
    e.yRel = pose.ballY;
    e.scaleK = Math.max(0.0001, pose.scale);
  }

  /* ---------------------------------------------------------------- */
  /* Toppings                                                          */
  /* ---------------------------------------------------------------- */

  private createTopping(
    scoop: ScoopEntity,
    catalystId: CatalystId,
    vesselId: VesselId
  ): Topping | null {
    const look = getCatalystLook(catalystId);
    const parts: Topping[] = [];
    const container = new THREE.Group();
    const seed = hashString(`${scoop.id}${catalystId}`);

    if (look.kind === 'crumbs' || look.kind === 'flakes') {
      parts.push(this.createSprinkles(container, catalystId, look.colors, look.kind === 'flakes', seed));
    } else if (look.kind === 'sauce') {
      parts.push(this.createSauce(container, look.colors[0] ?? '#3a1b10', Boolean(look.cherry), seed));
    }
    if (vesselId === 'copinho-lab') {
      parts.push(this.createWafer(container));
    }
    if (parts.length === 0) return null;

    scoop.group.add(container);
    return {
      object: container,
      update: (dt) => {
        let active = false;
        for (const part of parts) active = part.update(dt) || active;
        return active;
      },
      dispose: () => {
        scoop.group.remove(container);
        for (const part of parts) part.dispose();
      },
    };
  }

  private createSprinkles(
    container: THREE.Group,
    catalystId: CatalystId,
    palette: ReadonlyArray<string>,
    flakes: boolean,
    seed: number
  ): Topping {
    const rand = mulberry32(seed);
    const boxy = catalystId === 'crumble-speculoos';
    // chopped crumbs: many tiny pieces and a few larger ones, like a real handful
    const count = flakes ? 80 : this.lowPower ? 90 : 150;
    const geometry = boxy
      ? new THREE.BoxGeometry(1, 0.55, 0.8)
      : flakes
        ? new THREE.OctahedronGeometry(1, 0)
        : buildChunkGeometry();
    const material = new THREE.MeshStandardMaterial({
      roughness: flakes ? 0.22 : 0.78,
      flatShading: true,
      emissive: flakes ? new THREE.Color('#ffffff') : new THREE.Color('#000000'),
      emissiveIntensity: flakes ? 0.12 : 0,
    });
    const mesh = new THREE.InstancedMesh(geometry, material, count);
    mesh.castShadow = false;
    mesh.frustumCulled = false;

    const colors = palette.map((c) => new THREE.Color(c));
    const dummy = new THREE.Object3D();
    interface Piece {
      theta: number;
      phi: number;
      lift: number;
      vy: number;
      delay: number;
      scale: number;
      rx: number;
      ry: number;
      rz: number;
      sx: number;
      sy: number;
      sz: number;
      landed: boolean;
    }
    const pieces: Piece[] = [];
    // crumbs land mostly on the crown, thinning out down the sides
    const phiMax = flakes ? 1.08 : 0.95;
    for (let k = 0; k < count; k += 1) {
      pieces.push({
        theta: rand() * Math.PI * 2,
        phi: flakes
          ? Math.acos(1 - rand() * (1 - Math.cos(phiMax)))
          : Math.acos(1 - Math.pow(rand(), 1.15) * (1 - Math.cos(phiMax))),
        // sprinkled from a hand just above the scoop, not dropped from the sky
        lift: this.reducedMotion ? 0 : 1.4 + rand() * 2,
        vy: 0,
        delay: this.reducedMotion ? 0 : rand() * 0.6,
        scale: flakes
          ? 0.03 + rand() * 0.026
          : boxy
            ? 0.05 + rand() * 0.045
            : 0.016 + Math.pow(rand(), 2.2) * 0.05,
        rx: rand() * 6,
        ry: rand() * 6,
        rz: rand() * 6,
        sx: (rand() - 0.5) * 10,
        sy: (rand() - 0.5) * 10,
        sz: (rand() - 0.5) * 10,
        landed: this.reducedMotion,
      });
      const color = colors[Math.floor(rand() * colors.length)] ?? new THREE.Color('#ffffff');
      mesh.setColorAt(k, color.clone().offsetHSL(0, 0, (rand() - 0.5) * 0.06));
    }
    container.add(mesh);

    const writeMatrix = (k: number, p: Piece, hidden: boolean) => {
      // pressed a little into the gelato, so they sit in it instead of floating on it
      const R = BALL_RADIUS + (flakes ? 0.012 : 0.006);
      const x = R * Math.sin(p.phi) * Math.sin(p.theta);
      const z = R * Math.sin(p.phi) * Math.cos(p.theta);
      const y = BALL_CENTER + R * Math.cos(p.phi) + p.lift;
      dummy.position.set(x, y, z);
      dummy.rotation.set(p.rx, p.ry, p.rz);
      dummy.scale.setScalar(hidden ? 0 : p.scale);
      if (flakes) dummy.scale.y *= 0.55;
      dummy.updateMatrix();
      mesh.setMatrixAt(k, dummy.matrix);
    };

    pieces.forEach((p, k) => writeMatrix(k, p, !this.reducedMotion));
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;

    return {
      object: mesh,
      update: (dt) => {
        let active = false;
        pieces.forEach((p, k) => {
          if (p.landed) return;
          if (p.delay > 0) {
            p.delay -= dt;
            active = true;
            return;
          }
          // light things fall slowly and tumble; they stick on contact (no bounce)
          p.vy -= 14 * dt;
          p.vy = Math.max(p.vy, -4.5);
          p.lift += p.vy * dt;
          p.rx += p.sx * dt;
          p.ry += p.sy * dt;
          p.rz += p.sz * dt;
          if (p.lift <= 0) {
            p.lift = 0;
            p.landed = true;
          } else {
            active = true;
          }
          writeMatrix(k, p, false);
        });
        mesh.instanceMatrix.needsUpdate = true;
        return active;
      },
      dispose: () => {
        container.remove(mesh);
        geometry.dispose();
        material.dispose();
        mesh.dispose();
      },
    };
  }

  private createSauce(container: THREE.Group, color: string, cherry: boolean, seed: number): Topping {
    const cap = buildSauceCap(seed);
    const material = new THREE.MeshPhysicalMaterial({
      color,
      roughness: 0.22,
      clearcoat: 1,
      clearcoatRoughness: 0.08,
    });
    const mesh = new THREE.Mesh(cap.geometry, material);
    mesh.castShadow = false;
    mesh.frustumCulled = false;
    container.add(mesh);

    let t = this.reducedMotion ? 10 : 0;
    cap.setGrow(this.reducedMotion ? 1 : 0.01);

    let cherryGroup: THREE.Group | null = null;
    const cherryParts: Array<{ dispose(): void }> = [];
    const CHERRY_REST_Y = BALL_CENTER + BALL_RADIUS + 0.07;
    if (cherry) {
      cherryGroup = new THREE.Group();
      const ballGeo = new THREE.SphereGeometry(0.2, 28, 20);
      const ballMat = new THREE.MeshPhysicalMaterial({
        color: '#560d1d',
        roughness: 0.22,
        clearcoat: 1,
        clearcoatRoughness: 0.06,
      });
      const ball = new THREE.Mesh(ballGeo, ballMat);
      ball.scale.set(1, 0.92, 1);
      ball.castShadow = true;
      const stemGeo = new THREE.CylinderGeometry(0.012, 0.016, 0.36, 8);
      const stemMat = new THREE.MeshStandardMaterial({ color: '#5a3d1e', roughness: 0.8 });
      const stem = new THREE.Mesh(stemGeo, stemMat);
      stem.position.set(0.05, 0.3, 0);
      stem.rotation.z = -0.35;
      cherryGroup.add(ball, stem);
      cherryGroup.position.set(0.04, this.reducedMotion ? CHERRY_REST_Y : CHERRY_REST_Y + 1.1, 0.02);
      cherryGroup.visible = this.reducedMotion;
      container.add(cherryGroup);
      cherryParts.push(ballGeo, ballMat, stemGeo, stemMat);
    }

    return {
      object: mesh,
      update: (dt) => {
        t += dt;
        // the sauce flows down the scoop and sets
        const g = easeOutCubic(Math.min(1, t / 1.4));
        let active = g < 1;
        if (g < 1 || t < 1.5) cap.setGrow(Math.max(0.01, g));
        if (cherryGroup && t > 0.9) {
          // the cherry is set down gently on the sauce
          const q = Math.min(1, (t - 0.9) / 0.45);
          cherryGroup.visible = true;
          cherryGroup.position.y = CHERRY_REST_Y + 1.1 * (1 - easeOutCubic(q));
          if (q < 1) active = true;
        } else if (cherryGroup) {
          active = true;
        }
        return active;
      },
      dispose: () => {
        container.remove(mesh);
        cap.geometry.dispose();
        material.dispose();
        if (cherryGroup) container.remove(cherryGroup);
        for (const item of cherryParts) item.dispose();
      },
    };
  }

  /** "Biscoito da casa" slid into the top scoop of the Copinho de Ensaio. */
  private createWafer(container: THREE.Group): Topping {
    const geometry = new THREE.BoxGeometry(0.95, 0.07, 0.55);
    const material = new THREE.MeshStandardMaterial({
      map: this.waffle.map,
      bumpMap: this.waffle.bump,
      bumpScale: 1.5,
      roughness: 0.8,
    });
    const wafer = new THREE.Mesh(geometry, material);
    wafer.rotation.set(0.18, 0.5, -0.6);
    wafer.castShadow = true;
    const holder = new THREE.Group();
    holder.add(wafer);
    const rest = new THREE.Vector3(0.42, 0.86, 0.12);
    const from = new THREE.Vector3(1.5, 1.9, 0.3);
    holder.position.copy(this.reducedMotion ? rest : from);
    holder.visible = this.reducedMotion;
    container.add(holder);

    let t = this.reducedMotion ? 10 : 0;
    return {
      object: holder,
      update: (dt) => {
        t += dt;
        if (t < 0.25) return true;
        const q = Math.min(1, (t - 0.25) / 0.55);
        holder.visible = true;
        holder.position.lerpVectors(from, rest, easeOutCubic(q));
        return q < 1;
      },
      dispose: () => {
        container.remove(holder);
        geometry.dispose();
        material.dispose();
      },
    };
  }

  /* ---------------------------------------------------------------- */
  /* Frame update                                                      */
  /* ---------------------------------------------------------------- */

  /** Returns true while anything is moving (used to idle when reduced-motion). */
  private update(dt: number): boolean {
    this.time += dt;
    let animating = false;

    // --- turntable
    if (this.dragging) {
      animating = true;
    } else {
      this.yaw += this.spinVel * dt;
      this.spinVel *= Math.exp(-2.2 * dt);
      if (Math.abs(this.spinVel) < 0.02) this.spinVel = 0;
      const idle = this.time - this.lastInteraction > 1.4;
      if (idle && !this.reducedMotion) this.yaw += 0.3 * dt;
      if (this.spinVel !== 0) animating = true;
    }
    this.turntable.rotation.y = this.yaw;

    // --- camera focus
    if (this.reducedMotion) {
      this.focus.x = this.focusTarget;
      this.focus.v = 0;
    } else {
      stepSpring(this.focus, this.focusTarget, 30, 11, dt);
    }
    if (Math.abs(this.focus.x - this.focusTarget) > 0.0005 || Math.abs(this.focus.v) > 0.002) {
      animating = true;
      this.applyCamera();
    } else if (this.focus.x !== this.focusTarget) {
      this.focus.x = this.focusTarget;
      this.focus.v = 0;
      this.applyCamera();
    }

    // --- assemblies
    const bob = this.reducedMotion ? 0 : Math.sin(this.time * 1.5) * 0.06;
    this.shadow.scale.setScalar(1 - bob * 0.9);

    for (let i = this.leavingAssemblies.length - 1; i >= 0; i -= 1) {
      const old = this.leavingAssemblies[i]!;
      old.leaveT += dt;
      const p = Math.min(1, old.leaveT / 0.55);
      old.root.position.y = -easeInCubic(p) * RISE_DIST + bob;
      animating = true;
      if (p >= 1) {
        this.removeAssembly(old);
        this.leavingAssemblies.splice(i, 1);
      }
    }

    if (this.assembly && this.updateAssembly(this.assembly, dt, bob)) animating = true;
    return animating;
  }

  private updateAssembly(assembly: Assembly, dt: number, bob: number): boolean {
    let animating = false;

    // vessel glides up into place (no overshoot)
    if (assembly.riseWait > 0) {
      assembly.riseWait -= dt;
      animating = true;
    } else if (assembly.rise < 1) {
      assembly.rise = Math.min(1, assembly.rise + dt / 0.85);
      animating = true;
    }
    stepSpring(assembly.bump, 0, 180, 30, dt);
    if (Math.abs(assembly.bump.x) > 0.001 || Math.abs(assembly.bump.v) > 0.01) animating = true;
    assembly.root.position.y =
      bob + assembly.bump.x - (1 - easeOutCubic(assembly.rise)) * RISE_DIST;

    for (let i = assembly.scoops.length - 1; i >= 0; i -= 1) {
      const e = assembly.scoops[i]!;

      if (e.phase !== 'taking' && e.targetDelay > 0) {
        e.targetDelay -= dt;
        if (e.targetDelay <= 0) e.targetY = e.pendingTargetY;
      } else if (e.phase !== 'taking' && e.targetY !== e.pendingTargetY) {
        e.targetY = e.pendingTargetY;
      }

      if (e.phase === 'waiting') {
        animating = true;
        if (assembly.rise > 0.88) e.wait -= dt;
        if (e.wait <= 0 && assembly.rise > 0.88) {
          e.phase = 'scooping';
          e.t = 0;
          this.createSwarm(e);
          // Fall through to the 'scooping' case below so the very first frame already has the
          // ball in its starting pose (nothing flashes at the origin).
          e.group.visible = true;
        }
      }

      switch (e.phase) {
        case 'scooping': {
          animating = true;
          e.t += dt;
          const pose = formPose(Math.min(e.t, FORM_TOTAL));
          if (pose.pressed && !e.pressed) {
            e.pressed = true;
            this.onPress(assembly, e);
          }
          if (pose.released) e.landed = true;
          this.applyPose(assembly, e, pose);
          this.writeSwarm(e, e.t, pose.ballY, pose.scale);
          if (e.t >= FORM_TOTAL) {
            e.phase = 'resting';
            e.landed = true;
            this.disposeSwarm(e);
          }
          break;
        }

        case 'resting':
          // Viscous settling: critically damped, never overshoots.
          if (Math.abs(e.y - e.targetY) > 1e-4 || Math.abs(e.vy) > 1e-3) {
            e.vy += (-70 * (e.y - e.targetY) - 17 * e.vy) * dt;
            e.y += e.vy * dt;
            animating = true;
          } else {
            e.y = e.targetY;
            e.vy = 0;
          }
          e.squashTarget = this.restSquash(assembly, e);
          e.yRel = 0;
          e.group.position.x = 0;
          e.group.position.z = 0;
          break;

        case 'taking': {
          animating = true;
          e.t += dt;
          if (e.t >= MELT_TOTAL) {
            this.removeScoop(assembly, e);
            continue;
          }
          this.applyPose(assembly, e, meltPose(e.t));
          break;
        }
      }

      // The collar droops over the ball below once this ball is pressed onto it.
      const drapeTarget =
        e.index > 0 && (e.phase === 'resting' || (e.phase === 'scooping' && e.pressed)) ? 1 : 0;
      if (this.reducedMotion) {
        e.squash.x = e.squashTarget;
        e.squash.v = 0;
        e.drape.x = drapeTarget;
        e.drape.v = 0;
      }
      stepSpring(e.squash, e.squashTarget, 130, 26, dt);
      stepSpring(e.drape, drapeTarget, 45, 14, dt);
      if (Math.abs(e.squash.x - e.squashTarget) > 0.002 || Math.abs(e.squash.v) > 0.02) animating = true;
      if (Math.abs(e.drape.x - drapeTarget) > 0.004 || Math.abs(e.drape.v) > 0.02) animating = true;
      if (e.mesh.morphTargetInfluences) {
        e.mesh.morphTargetInfluences[0] = Math.min(1, Math.max(0, e.drape.x));
      }

      // squash about the base so the ball presses into what is under it
      const sy = (1 + e.squash.x) * e.scaleK;
      const sxz = (1 - 0.55 * e.squash.x) * e.scaleK;
      e.group.scale.set(sxz, sy, sxz);
      e.group.position.y = e.y + e.yRel + SCOOP_BASE * (sy - 1);
      if (e.phase === 'taking') e.group.visible = e.scaleK > 0.02;
    }

    this.syncToppings(assembly);
    for (const e of assembly.scoops) {
      if (e.topping && e.topping.update(dt)) animating = true;
    }
    return animating;
  }

  /**
   * Toppings live on the top scoop. They are (re)built once that scoop has been released by the
   * tool, and dropped as soon as a new scoop is added on top or the catalyst changes. A ball that
   * is being taken away keeps its topping with it.
   */
  private syncToppings(assembly: Assembly): void {
    if (!this.state) return;
    let top: ScoopEntity | null = null;
    for (const e of assembly.scoops) {
      if (e.phase === 'taking') continue;
      if (!top || e.index > top.index) top = e;
    }

    const plain = getCatalystLook(this.state.catalystId).kind === 'none';
    for (const e of assembly.scoops) {
      if (e.phase === 'taking') continue;
      const wantGarnish = plain && e === top && e.landed;
      if (wantGarnish && !e.garnish) this.addGarnish(e);
      else if (!wantGarnish && e.garnish) this.dropGarnish(e);
      const key = e === top && e.landed ? `${e.id}|${this.state.catalystId}` : '';
      if (key === e.toppingKey) continue;
      e.topping?.dispose();
      e.topping = null;
      e.toppingKey = key;
      if (key) e.topping = this.createTopping(e, this.state.catalystId, assembly.vesselId);
    }
  }

  /**
   * Resting squash of a ball: pressed gelato slumps a little, and a ball carrying others on top
   * is flatter and wider than the one on the very top.
   */
  private restSquash(assembly: Assembly, e: ScoopEntity): number {
    let above = 0;
    for (const o of assembly.scoops) {
      if (o === e || o.index <= e.index) continue;
      if (o.phase === 'resting' || (o.phase === 'scooping' && o.pressed)) above += 1;
    }
    return REST_SQUASH - 0.025 * above - (e.index > 0 ? 0.025 : 0);
  }

  /** The ball being pressed on makes everything under it (and the vessel) sink a hair. */
  private onPress(assembly: Assembly, pressed: ScoopEntity): void {
    for (const other of assembly.scoops) {
      if (other.phase === 'taking' || other.index >= pressed.index) continue;
      other.squash.v -= 0.35;
    }
    assembly.bump.v -= 1.6;
  }

  /** A few pieces of the real ingredient on the crown, like a ball served in the shop. */
  private addGarnish(e: ScoopEntity): void {
    const colors = (getFlavorLook(e.id).bits ?? []).filter((b) => b.shape === 'chunk').map((b) => b.color);
    if (colors.length === 0) return;
    this.chunkGeometry ??= buildChunkGeometry();
    this.garnishMaterial ??= new THREE.MeshStandardMaterial({ roughness: 0.55 });
    const rand = mulberry32(hashString(e.id) + 7);
    const count = 7;
    const pieces = new THREE.InstancedMesh(this.chunkGeometry, this.garnishMaterial, count);
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    for (let i = 0; i < count; i += 1) {
      const phi = 0.1 + rand() * 0.7;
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
    pieces.frustumCulled = false;
    e.mesh.add(pieces);
    e.garnish = pieces;
  }

  private dropGarnish(e: ScoopEntity): void {
    if (!e.garnish) return;
    e.mesh.remove(e.garnish);
    e.garnish.dispose();
    e.garnish = null;
  }

  private removeScoop(assembly: Assembly, e: ScoopEntity): void {
    this.dropGarnish(e);
    e.topping?.dispose();
    e.topping = null;
    this.disposeSwarm(e);
    assembly.root.remove(e.group);
    const at = assembly.scoops.indexOf(e);
    if (at >= 0) assembly.scoops.splice(at, 1);
  }

  private removeAssembly(assembly: Assembly): void {
    for (const e of [...assembly.scoops]) {
      this.dropGarnish(e);
      e.topping?.dispose();
      e.topping = null;
      this.disposeSwarm(e);
    }
    this.turntable.remove(assembly.root);
    assembly.root.traverse((obj) => {
      const own = obj.userData.ownDisposables as Array<{ dispose(): void }> | undefined;
      if (own) for (const item of own) item.dispose();
      if (obj instanceof THREE.InstancedMesh) obj.dispose();
    });
    if (this.assembly === assembly) this.assembly = null;
  }

  /* ---------------------------------------------------------------- */
  /* Layout for HTML callouts                                          */
  /* ---------------------------------------------------------------- */

  private emitLayout(): void {
    if (!this.state) return;
    this.camera.updateMatrixWorld();
    const top = VESSEL_TOP[this.state.vesselId];
    const v = new THREE.Vector3();
    const points: LayoutPoint[] = this.state.scoops.map((_, index) => {
      v.set(1.18, scoopRestY(top, index) + BALL_CENTER, 0).project(this.camera);
      return { x: (v.x * 0.5 + 0.5) * 100, y: (-v.y * 0.5 + 0.5) * 100 };
    });
    this.options.onLayout(points);
  }
}
