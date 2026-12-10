import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { loadPbrTexture } from '../pbrAssets';
import { createLamps } from './props';
import { createSalonBackdrop } from './salon';

/**
 * The inside of the Batel house, shared by the end of the home's walk and the Lab, so the two
 * rooms are one room: the same walls, floor, photographed back wall, lamps and light. Everything
 * here is in the counter's own frame (the counter at z = 0, the guest towards +z).
 */

/** Width and height of the room (the facade's, seen from inside). */
export const ROOM_W = 13;
export const ROOM_H = 6.6;
/** Where the back wall stands, behind the counter. */
export const ROOM_BACK_Z = -3.2;

/** Sampled from the edges of salon_backdrop: the shaded plaster at its sides, the wainscot at its foot. */
const SIDE_WALL_TINT = '#b89a78';
const WAINSCOT_COLOR = '#4a201b';
/** The wainscot of the photo is about a tenth of the wall high. */
const WAINSCOT_H = 0.7;
/** The pendant lamps over the counter: where they hang and how bright they are once lit. */
export const ROOM_LAMPS = { xs: [-3.6, 0, 3.6], y: 4.75, z: -0.2, cordLength: 1.3, intensity: 1.1 } as const;

/**
 * The light inside. The home reaches these values as the camera walks in (from the street's
 * brighter day light); the Lab starts on them.
 */
export const ROOM_LIGHT = {
  toneMapping: THREE.NeutralToneMapping,
  /** A soft, slightly warm key from the front left, high: the shop window's light. */
  keyColor: new THREE.Color(0xfff4ea).lerp(new THREE.Color(0xffebd0), 0.9),
  keyIntensity: 1.4,
  /** From the key's target to the key (the sun's direction at the end of the walk). */
  keyFrom: new THREE.Vector3(-12, 9.5, 15),
  keyTarget: new THREE.Vector3(0, 1.5, 2.6),
  fillColor: new THREE.Color(0xe2e8ff),
  fillIntensity: 0.22,
  fillFrom: new THREE.Vector3(10, 6, 8),
  hemiSky: new THREE.Color(0xf2f2ff),
  hemiGround: new THREE.Color(0xb08a6c),
  hemiIntensity: 0.16,
  environmentIntensity: 0.52,
  /** The post-processing inside: a faint bloom on the lamps and a soft vignette. */
  bloom: 0.12,
  vignette: 0.22,
} as const;

/** The cacos floor, quieter than on the page. */
export function createCacosFloorTexture(onLoad: () => void): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const tex = new THREE.CanvasTexture(canvas);
  const image = new Image();
  image.onload = () => {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.filter = 'saturate(85%) brightness(1.04) contrast(0.92)';
    ctx.drawImage(image, 0, 0, 512, 512);
    tex.needsUpdate = true;
    onLoad();
  };
  image.src = '/assets/patterns/cacos.svg';
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(5.2, 3.4);
  tex.anisotropy = 8;
  return tex;
}

/** The floor's material: the cacos under a warm cream. `depth` sets the tile repeat to the floor's length. */
export function createRoomFloorMaterial(
  disposables: Array<{ dispose(): void }>,
  onLoad: () => void,
  depth = 8.1
): THREE.MeshStandardMaterial {
  const map = createCacosFloorTexture(onLoad);
  map.repeat.set(5.2, 3.4 * (depth / 8.1));
  const material = new THREE.MeshStandardMaterial({ map, color: '#e8ddcc', roughness: 0.5 });
  disposables.push(map, material);
  return material;
}

/** The cream Venetian plaster of the walls inside. */
export function createRoomPlaster(disposables: Array<{ dispose(): void }>, onLoad: () => void): THREE.MeshStandardMaterial {
  const map = loadPbrTexture('plaster_venetian.jpg', 2.2, 1.4, onLoad);
  const material = new THREE.MeshStandardMaterial({
    map,
    bumpMap: map,
    bumpScale: 0.015,
    color: '#fbf4ea',
    roughness: 0.9,
  });
  disposables.push(map, material);
  return material;
}

/** The wood of the beam the lamps hang from. */
export function createRoomWood(disposables: Array<{ dispose(): void }>): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({ color: '#8d5a3a', roughness: 0.8 });
  disposables.push(material);
  return material;
}

/** The beam across the room, over the counter. */
export function createRoomBeam(wood: THREE.Material, disposables: Array<{ dispose(): void }>): THREE.Mesh {
  const geometry = new RoundedBoxGeometry(ROOM_W - 0.3, 0.26, 0.4, 2, 0.06);
  disposables.push(geometry);
  const beam = new THREE.Mesh(geometry, wood);
  beam.position.set(0, ROOM_H - 0.1, -0.2);
  beam.castShadow = true;
  beam.receiveShadow = true;
  return beam;
}

/** The pendant lamps over the counter, lit. */
export function createRoomLamps(): THREE.Group {
  const lamps = createLamps({
    xs: [...ROOM_LAMPS.xs],
    y: ROOM_LAMPS.y,
    z: ROOM_LAMPS.z,
    cordLength: ROOM_LAMPS.cordLength,
  });
  lamps.traverse((o) => {
    if (o.userData.lampPart === 'light') (o as THREE.PointLight).intensity = ROOM_LAMPS.intensity;
  });
  return lamps;
}

export interface Room {
  readonly group: THREE.Group;
  readonly lamps: THREE.Group;
}

/**
 * The room for the Lab: the back wall with the photographed salon, the two side walls running
 * towards the guest, the cacos floor, and the beam with its lamps. (The home builds the same room
 * into its house, with the facade as the fourth wall.)
 */
export function createRoom(disposables: Array<{ dispose(): void }>, onLoad: () => void, depth = 26): Room {
  const group = new THREE.Group();
  const plaster = createRoomPlaster(disposables, onLoad);
  const length = depth;
  const midZ = ROOM_BACK_Z + length / 2;

  const floorGeo = new THREE.PlaneGeometry(ROOM_W, length);
  disposables.push(floorGeo);
  const floor = new THREE.Mesh(floorGeo, createRoomFloorMaterial(disposables, onLoad, length));
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0.02, midZ);
  floor.receiveShadow = true;
  group.add(floor);

  // the side walls carry on the photographed back wall: its warm, shaded plaster (in bare cream they
  // read as a blank white panel beside the photo) and its dark burgundy wainscot along the floor
  const sidePlaster = plaster.clone();
  sidePlaster.color.set(SIDE_WALL_TINT);
  const wainscot = new THREE.MeshStandardMaterial({ color: WAINSCOT_COLOR, roughness: 0.62 });
  const sideGeo = new THREE.BoxGeometry(0.3, ROOM_H, length);
  const wainscotGeo = new THREE.BoxGeometry(0.34, WAINSCOT_H, length);
  disposables.push(sidePlaster, wainscot, sideGeo, wainscotGeo);
  for (const x of [-ROOM_W / 2 + 0.15, ROOM_W / 2 - 0.15]) {
    const side = new THREE.Mesh(sideGeo, sidePlaster);
    side.position.set(x, ROOM_H / 2, midZ);
    side.receiveShadow = true;
    group.add(side);
    const band = new THREE.Mesh(wainscotGeo, wainscot);
    band.position.set(x, WAINSCOT_H / 2, midZ);
    band.receiveShadow = true;
    group.add(band);
  }

  const backGeo = new THREE.BoxGeometry(ROOM_W, ROOM_H, 0.3);
  disposables.push(backGeo);
  const back = new THREE.Mesh(backGeo, plaster);
  back.position.set(0, ROOM_H / 2, ROOM_BACK_Z - 0.15);
  back.receiveShadow = true;
  group.add(back);

  const backdrop = createSalonBackdrop(ROOM_W - 0.56, ROOM_H - 0.14, disposables, onLoad);
  backdrop.mesh.position.set(0, ROOM_H / 2, ROOM_BACK_Z + 0.03);
  group.add(backdrop.mesh);

  group.add(createRoomBeam(createRoomWood(disposables), disposables));
  const lamps = createRoomLamps();
  group.add(lamps);
  return { group, lamps };
}
