import * as THREE from 'three';
import type { ServePose } from '../../experience/serveMotion';
import { damp } from '../math';
import { CHEF_STATION_X, CHEF_Z, PALETTE } from './palette';

export interface Chef {
  readonly root: THREE.Group;
  readonly torso: THREE.Group;
  readonly head: THREE.Group;
  readonly eyes: THREE.Mesh[];
  readonly brows: THREE.Mesh[];
  readonly mouth: THREE.Mesh;
  readonly rightShoulder: THREE.Group;
  readonly rightElbow: THREE.Group;
  readonly leftShoulder: THREE.Group;
  readonly leftElbow: THREE.Group;
  readonly spadeTip: THREE.Object3D;
}


/** Shirt stripes: cream with a thin burgundy line, along the v of a lathe or a capsule. */
function createStripeTexture(repeat: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 4;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = PALETTE.jacket;
  ctx.fillRect(0, 0, 4, 64);
  ctx.fillStyle = PALETTE.burgundy;
  ctx.fillRect(0, 22, 4, 20);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, repeat);
  tex.magFilter = THREE.LinearFilter;
  return tex;
}

/**
 * The face, painted like a glazed figurine: skin with the blush brushed on (a canvas over the
 * sphere's UVs: u 0.25 faces the guest, v runs from the crown down).
 */
function createFaceTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = PALETTE.skin;
  ctx.fillRect(0, 0, 512, 256);
  for (const u of [0.25 - 0.098, 0.25 + 0.098]) {
    const g = ctx.createRadialGradient(u * 512, 0.565 * 256, 0, u * 512, 0.565 * 256, 26);
    g.addColorStop(0, 'rgba(232, 124, 112, 0.75)');
    g.addColorStop(1, 'rgba(232, 124, 112, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 512, 256);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * The gelatiere, as a hand-painted ceramic figurine (the same miniature world as the house): a
 * glazed finish, a cream-and-burgundy striped shirt with the sleeves rolled up, a burgundy apron,
 * an ochre neckerchief and the paper cap of an Italian gelateria. Built from primitives, waist up.
 * The rig (shoulders, elbows, the spade tip) is what the choreography drives; keep it in place.
 */
export function createChef(): Chef {
  const glaze = (params: THREE.MeshPhysicalMaterialParameters) =>
    new THREE.MeshPhysicalMaterial({ roughness: 0.5, clearcoat: 0.6, clearcoatRoughness: 0.28, ...params });
  const skin = glaze({ color: PALETTE.skin });
  const face = glaze({ map: createFaceTexture() });
  const shirt = glaze({ map: createStripeTexture(9) });
  const sleeve = glaze({ map: createStripeTexture(3) });
  const cream = glaze({ color: PALETTE.jacket });
  const apron = glaze({ color: PALETTE.burgundy, roughness: 0.6 });
  const scarfMat = glaze({ color: PALETTE.ochre });
  const hair = glaze({ color: PALETTE.hair, roughness: 0.42, clearcoat: 0.8 });
  const ink = glaze({ color: PALETTE.ink, roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.1 });
  const white = new THREE.MeshBasicMaterial({ color: '#ffffff' });
  const shadowed = <T extends THREE.Mesh>(m: T) => {
    m.castShadow = true;
    return m;
  };

  const root = new THREE.Group();
  root.position.set(CHEF_STATION_X, 0, CHEF_Z);
  const torso = new THREE.Group();
  torso.position.y = 1.35;
  root.add(torso);

  // the body: a soft bell with sloping shoulders, narrower at the top than the old jacket
  const bell = new THREE.SplineCurve(
    [
      [0.0, -0.32],
      [0.58, -0.32],
      [0.62, 0.15],
      [0.6, 0.7],
      [0.55, 1.08],
      [0.46, 1.32],
      [0.3, 1.47],
      [0.14, 1.53],
      [0.0, 1.54],
    ].map(([x, y]) => new THREE.Vector2(x, y))
  );
  const profile = bell.getPoints(40);
  const body = shadowed(new THREE.Mesh(new THREE.LatheGeometry(profile, 48), shirt));
  body.receiveShadow = true;
  torso.add(body);
  const radiusAt = (y: number) => {
    let best = profile[0]!;
    for (const pt of profile) if (Math.abs(pt.y - y) < Math.abs(best.y - y)) best = pt;
    return best.x;
  };

  // a bib apron: the skirt wrapped round the front, a bib up the chest, a band at the waist
  const apronProfile = profile
    .filter((pt) => pt.y <= 0.78 && pt.y > -0.32)
    .map((pt) => new THREE.Vector2(pt.x + 0.018, pt.y));
  torso.add(shadowed(new THREE.Mesh(new THREE.LatheGeometry(apronProfile, 40, -1.35, 2.7), apron)));
  const bibProfile = profile
    .filter((pt) => pt.y >= 0.74 && pt.y <= 1.18)
    .map((pt) => new THREE.Vector2(pt.x + 0.016, pt.y));
  torso.add(shadowed(new THREE.Mesh(new THREE.LatheGeometry(bibProfile, 24, -0.42, 0.84), apron)));
  const tie = shadowed(new THREE.Mesh(new THREE.TorusGeometry(radiusAt(0.78) + 0.025, 0.035, 10, 48), apron));
  tie.rotation.x = Math.PI / 2;
  tie.position.y = 0.78;
  torso.add(tie);
  // the bib's straps over the shoulders
  for (const side of [-1, 1]) {
    const strap = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.022, 6, 24, Math.PI * 0.55), apron);
    strap.rotation.set(0, Math.PI / 2, Math.PI * 0.5);
    strap.position.set(side * 0.21, 1.12, 0.02);
    torso.add(strap);
  }

  // neck and the ochre neckerchief, knotted at the front
  const neck = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, 0.3, 20), skin));
  neck.position.y = 1.62;
  torso.add(neck);
  const kerchief = shadowed(new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.065, 10, 28), scarfMat));
  kerchief.rotation.x = Math.PI / 2;
  kerchief.position.y = 1.6;
  torso.add(kerchief);
  const knot = shadowed(new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.26, 3), scarfMat));
  knot.rotation.set(Math.PI - 0.25, Math.PI / 6, 0);
  knot.scale.z = 0.45;
  knot.position.set(0, 1.47, 0.24);
  torso.add(knot);

  // head
  const head = new THREE.Group();
  head.position.y = 2.0;
  torso.add(head);
  head.scale.setScalar(1.06);
  const skull = shadowed(new THREE.Mesh(new THREE.SphereGeometry(0.5, 48, 32), face));
  skull.scale.set(1, 0.96, 0.95);
  head.add(skull);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.045, 14, 10), glaze({ color: '#eaa587' }));
  nose.scale.set(1.1, 0.9, 1);
  nose.position.set(0, -0.06, 0.475);
  head.add(nose);
  for (const side of [-1, 1]) {
    const ear = shadowed(new THREE.Mesh(new THREE.SphereGeometry(0.08, 14, 10), skin));
    ear.scale.set(0.5, 1, 0.8);
    ear.position.set(side * 0.47, -0.04, 0);
    head.add(ear);
  }
  // a soft bob tucked behind the ears, with a side-swept fringe
  const hairBack = shadowed(
    new THREE.Mesh(new THREE.SphereGeometry(0.535, 40, 24, 0, Math.PI * 2, 0, Math.PI * 0.6), hair)
  );
  hairBack.rotation.x = -0.55;
  hairBack.position.set(0, 0.02, -0.05);
  head.add(hairBack);
  const nape = shadowed(new THREE.Mesh(new THREE.SphereGeometry(0.47, 32, 20), hair));
  nape.scale.set(1.06, 0.78, 0.78);
  nape.position.set(0, -0.1, -0.18);
  head.add(nape);
  const fringe = new THREE.Mesh(
    new THREE.SphereGeometry(0.53, 32, 16, Math.PI * 0.62, Math.PI * 0.76, 0, Math.PI * 0.27),
    hair
  );
  fringe.rotation.set(0.14, 0, -0.16);
  head.add(fringe);

  // the gelateria's paper cap: a long narrow oval worn a little tilted, cream with a burgundy band
  const cap = new THREE.Group();
  cap.position.set(0.05, 0.38, -0.02);
  cap.rotation.set(-0.1, 0, -0.2);
  head.add(cap);
  // tapered sides, pinched into a soft crest along the top
  const capBody = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.5, 0.3, 48), cream));
  capBody.scale.set(0.6, 1, 1.02);
  capBody.position.y = 0.09;
  cap.add(capBody);
  const crest = shadowed(new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 0.62, 6, 16), cream));
  crest.rotation.x = Math.PI / 2;
  crest.scale.set(1, 1, 0.9);
  crest.position.y = 0.23;
  cap.add(crest);
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.49, 0.03, 8, 48), apron);
  band.rotation.x = Math.PI / 2;
  band.scale.set(0.66, 1.02, 1);
  band.position.y = 0;
  cap.add(band);

  // the face: oval eyes with a glint, brows that lift with the smile, a small curved mouth
  const eyes: THREE.Mesh[] = [];
  const brows: THREE.Mesh[] = [];
  const eyeGeometry = new THREE.SphereGeometry(0.062, 18, 14);
  eyeGeometry.scale(1, 1.3, 0.55);
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(eyeGeometry, ink);
    eye.position.set(side * 0.16, -0.01, 0.455);
    eye.rotation.y = side * 0.32;
    const glint = new THREE.Mesh(new THREE.SphereGeometry(0.019, 8, 6), white);
    glint.position.set(0.018, 0.03, 0.03);
    eye.add(glint);
    head.add(eye);
    eyes.push(eye);
    const brow = new THREE.Mesh(new THREE.CapsuleGeometry(0.016, 0.08, 4, 8), hair);
    brow.rotation.z = Math.PI / 2 - side * 0.14;
    brow.position.set(side * 0.165, 0.13, 0.45);
    brow.userData.baseY = 0.13;
    head.add(brow);
    brows.push(brow);
  }
  const mouth = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.015, 8, 24, Math.PI), ink);
  mouth.rotation.z = Math.PI;
  mouth.position.set(0, -0.15, 0.455);
  head.add(mouth);

  // arms: a striped upper arm, the sleeve rolled at the elbow, a bare forearm and a small hand
  const arm = (side: number) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.52, 1.24, 0);
    shoulder.add(shadowed(new THREE.Mesh(new THREE.SphereGeometry(0.15, 20, 14), sleeve)));
    const upper = shadowed(new THREE.Mesh(new THREE.CapsuleGeometry(0.14, 0.42, 6, 16), sleeve));
    upper.position.y = -0.3;
    shoulder.add(upper);
    const elbow = new THREE.Group();
    elbow.position.y = -0.6;
    shoulder.add(elbow);
    const roll = shadowed(new THREE.Mesh(new THREE.TorusGeometry(0.135, 0.05, 10, 24), cream));
    roll.rotation.x = Math.PI / 2;
    roll.position.y = -0.02;
    elbow.add(roll);
    elbow.add(shadowed(new THREE.Mesh(new THREE.SphereGeometry(0.115, 18, 12), skin)));
    const fore = shadowed(new THREE.Mesh(new THREE.CapsuleGeometry(0.105, 0.34, 6, 16), skin));
    fore.position.y = -0.24;
    elbow.add(fore);
    const hand = shadowed(new THREE.Mesh(new THREE.SphereGeometry(0.115, 20, 16), skin));
    hand.scale.set(1, 1.15, 0.8);
    hand.position.y = -0.53;
    elbow.add(hand);
    torso.add(shoulder);
    return { shoulder, elbow, hand };
  };
  const right = arm(1);
  const left = arm(-1);

  // the spade (spatola), held in the right hand
  const spade = new THREE.Group();
  spade.position.set(0, -0.6, 0);
  right.elbow.add(spade);
  const handle = shadowed(
    new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.42, 12), glaze({ color: PALETTE.ochre }))
  );
  handle.position.y = -0.12;
  spade.add(handle);
  const blade = shadowed(
    new THREE.Mesh(
      new THREE.CapsuleGeometry(0.1, 0.2, 6, 12),
      new THREE.MeshStandardMaterial({ color: '#e7e3dc', roughness: 0.2, metalness: 0.9 })
    )
  );
  blade.scale.z = 0.25;
  blade.position.y = -0.46;
  spade.add(blade);
  const spadeTip = new THREE.Object3D();
  spadeTip.position.set(0, -0.5, 0.12);
  spade.add(spadeTip);

  return {
    root,
    torso,
    head,
    eyes,
    brows,
    mouth,
    rightShoulder: right.shoulder,
    rightElbow: right.elbow,
    leftShoulder: left.shoulder,
    leftElbow: left.elbow,
    spadeTip,
  };
}

export interface ChefPoseOptions {
  /** Seconds since the scene started (for the breathing, the wave and the blink). */
  readonly time: number;
  readonly dt: number;
  /** Reduced motion: no breathing, no blinking. */
  readonly still: boolean;
  /** Where the head should look along the counter, relative to the chef (world units). */
  readonly lookX: number;
  /** Next blink, kept by the caller between frames. */
  readonly blink: { at: number };
}

/**
 * Puts the gelatiere in the pose of one moment of the serving choreography.
 *
 * The choreography gives a target pose; each part of the body follows it with its own lag, so the
 * movement has follow-through instead of stopping dead at the end of every step: the shoulder
 * leads, the elbow and the head trail a little behind, the body sways after the feet. Reduced
 * motion (and `dt` 0, for screenshots) snaps straight to the pose.
 */
export function poseChef(chef: Chef, pose: ServePose, options: ChefPoseOptions): void {
  const { time, lookX, blink } = options;
  const idle = options.still ? 0 : 1;
  const dt = options.still ? 0 : options.dt;

  chef.root.position.x = damp(chef.root.position.x, pose.x, 14, dt);
  chef.root.position.y = pose.bob * idle;
  chef.torso.rotation.x = damp(chef.torso.rotation.x, pose.lean * 0.32, 9, dt);
  chef.torso.scale.y = 1 + 0.012 * Math.sin(time * 2.1) * idle;

  // right arm: reaches forward and down into the tub, drags the spade across it
  const rs = chef.rightShoulder.rotation;
  rs.x = damp(rs.x, -0.25 - pose.reach * 1.25, 16, dt);
  rs.z = damp(rs.z, 0.12 + (pose.sweep - 0.5) * 0.5 * pose.reach, 16, dt);
  chef.rightElbow.rotation.x = damp(chef.rightElbow.rotation.x, -0.35 - pose.reach * 0.45, 10, dt);

  // left arm: rests, then waves while presenting (an unhurried wave, not a flutter)
  const wave = pose.present;
  const ls = chef.leftShoulder.rotation;
  ls.x = damp(ls.x, -0.2 - wave * 0.4, 8, dt);
  ls.z = damp(ls.z, -0.12 - wave * 2.3, 8, dt);
  chef.leftElbow.rotation.x = damp(
    chef.leftElbow.rotation.x,
    -0.3 - wave * 0.4 + Math.sin(time * 5.2) * 0.3 * wave * idle,
    10,
    dt
  );

  // head: looks at the tub being scooped, at the hovered tub, or at the guest
  const yaw = THREE.MathUtils.clamp(lookX * 0.18, -0.55, 0.55);
  chef.head.rotation.y = damp(chef.head.rotation.y, yaw, 5, dt);
  chef.head.rotation.x = damp(chef.head.rotation.x, 0.12 + pose.lean * 0.25, 7, dt);

  // blink every few seconds; the happy squint and smile melt in rather than switch on
  const happyTarget = pose.phase === 'present' || pose.phase === 'done' ? 1 : 0;
  const smile = damp(chef.mouth.scale.x, 1 + happyTarget * 0.35, 6, dt);
  const happy = (smile - 1) / 0.35;
  let eyeY = 1;
  if (idle && time > blink.at) {
    const b = (time - blink.at) / 0.14;
    eyeY = b < 1 ? 1 - Math.sin(Math.PI * b) * 0.9 : 1;
    if (b >= 1) blink.at = time + 2.6 + ((time * 7.3) % 2.2);
  }
  for (const eye of chef.eyes) eye.scale.y = Math.min(eyeY, 1 - happy * 0.65);
  chef.mouth.scale.setScalar(smile);
  for (const brow of chef.brows) brow.position.y = (brow.userData.baseY as number) + happy * 0.035;
}
