import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { createColdMist } from '@/features/lab/scene/set/mist';

const anchors = [
  { id: 'a', top: new THREE.Vector3(-1, 2, 0) },
  { id: 'b', top: new THREE.Vector3(1, 2, 0) },
];

const visibleXs = (group: THREE.Group) =>
  group.children.filter((child) => child.visible).map((child) => child.position.x);

describe('cold mist', () => {
  it('rises only from the chosen tubs and fades away when they are dropped', () => {
    const mist = createColdMist(anchors, new THREE.Texture(), []);
    mist.update(1 / 60, 0, []);
    expect(visibleXs(mist.group)).toHaveLength(0);

    for (let i = 0; i < 90; i += 1) mist.update(1 / 60, i / 60, ['b']);
    const xs = visibleXs(mist.group);
    expect(xs.length).toBeGreaterThan(0);
    expect(xs.every((x) => x > 0)).toBe(true);

    for (let i = 0; i < 240; i += 1) mist.update(1 / 60, i / 60, []);
    expect(visibleXs(mist.group)).toHaveLength(0);
  });
});
