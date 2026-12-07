import * as THREE from 'three';
import { damp } from '../math';

/** Puffs per tub, and how long each takes to rise and vanish. */
const PUFFS = 7;
const LIFE = 3.4;
const PEAK_OPACITY = 0.66;

export interface MistAnchor {
  readonly id: string;
  /** The middle of the gelato surface, a little above it (see Tub.top). */
  readonly top: THREE.Vector3;
}

export interface ColdMist {
  readonly group: THREE.Group;
  /** Moves the puffs. `activeIds` are the tubs breathing cold right now. */
  update(dt: number, time: number, activeIds: ReadonlyArray<string>): void;
}

/** The −12 °C made visible: a faint breath rising from the tubs the guest has chosen. */
export function createColdMist(
  anchors: ReadonlyArray<MistAnchor>,
  puff: THREE.Texture,
  disposables: Array<{ dispose(): void }>,
): ColdMist {
  const group = new THREE.Group();
  const columns = anchors.map((anchor) => ({
    anchor,
    strength: 0,
    sprites: Array.from({ length: PUFFS }, () => {
      const material = new THREE.SpriteMaterial({
        map: puff,
        color: '#dfecff',
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      disposables.push(material);
      const sprite = new THREE.Sprite(material);
      sprite.visible = false;
      // before the vitrine glass, which otherwise wins the depth test and hides what is inside it
      sprite.renderOrder = -1;
      group.add(sprite);
      return sprite;
    }),
  }));

  return {
    group,
    update(dt, time, activeIds) {
      for (const column of columns) {
        const target = activeIds.includes(column.anchor.id) ? 1 : 0;
        column.strength = damp(column.strength, target, 2.4, dt);
        const on = column.strength > 0.01;
        const { top } = column.anchor;
        column.sprites.forEach((sprite, i) => {
          sprite.visible = on;
          if (!on) return;
          const age = (time / LIFE + i / PUFFS) % 1;
          // spread across the pan, drifting a little as it climbs
          const lane = ((i * 0.618) % 1) - 0.5;
          sprite.position.set(
            top.x + lane * 0.42 + 0.05 * Math.sin(time * 0.9 + i * 2.1),
            top.y - 0.22 + age * 0.5,
            top.z + 0.08,
          );
          sprite.scale.setScalar(0.22 + age * 0.34);
          (sprite.material as THREE.SpriteMaterial).opacity =
            PEAK_OPACITY * column.strength * Math.sin(Math.PI * age);
        });
      }
    },
  };
}

/** A soft round puff, white fading to nothing. */
export function createPuffTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  const glow = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  glow.addColorStop(0, 'rgba(255, 255, 255, 0.9)');
  glow.addColorStop(0.45, 'rgba(255, 255, 255, 0.4)');
  glow.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 64, 64);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}
