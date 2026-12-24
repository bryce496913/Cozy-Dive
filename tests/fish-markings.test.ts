import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { profileBody } from '../src/geometry/lowPoly/geometry';
import { CORE_FISH, CORE_FISH_IDS } from '../src/fish/lowPoly/designs';
import {
  drawMarkings,
  fishMarkings,
  type Marking,
} from '../src/fish/lowPoly/markings';

const DEPTH = 0.4;
const body = () =>
  profileBody(
    [-0.4, -0.2, 0, 0.2, 0.4].map((x) => ({
      x,
      width: 0.16 - x * x * 0.4,
      height: DEPTH * (1 - x * x * 3),
    })),
    12,
  );
/** Area by colour, on the left flank and the right. */
function areas(g: THREE.BufferGeometry) {
  const p = g.getAttribute('position'),
    c = g.getAttribute('color'),
    out = new Map<string, [number, number]>(),
    [a, b, d] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i);
    b.fromBufferAttribute(p, i + 1);
    d.fromBufferAttribute(p, i + 2);
    const left = a.z + b.z + d.z > 0 ? 0 : 1,
      key = new THREE.Color(c.getX(i), c.getY(i), c.getZ(i)).getHexString(),
      sum = out.get(key) ?? [0, 0];
    sum[left] += b.sub(a).cross(d.sub(a)).length() / 2;
    out.set(key, sum);
  }
  return out;
}
const total = (m: Map<string, [number, number]>) =>
  [...m.values()].reduce((s, [l, r]) => s + l + r, 0);
const PALETTE = ['#ff0000', '#00ff00', '#0000ff'];
const patch: Marking = {
  tone: 2,
  outline: [
    [-0.13, -0.21],
    [0.09, -0.17],
    [0.14, 0.23],
    [-0.07, 0.31],
  ],
};
const draw = (marks: readonly Marking[]) =>
  drawMarkings(body(), PALETTE, DEPTH, () => 0, marks, true);
const inside = (outline: Marking['outline'], x: number, y: number) => {
  let within = false;
  outline.forEach(([ax, ay], i) => {
    const [bx, by] = outline[(i + 1) % outline.length];
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax)
      within = !within;
  });
  return within;
};

describe('Common fish markings', () => {
  it('cuts a marking into the skin without opening or adding surface', () => {
    const plain = areas(draw([])),
      marked = areas(draw([patch]));
    expect(total(marked) / total(plain)).toBeCloseTo(1, 2);
    const [left, right] = marked.get('0000ff')!;
    expect(left).toBeGreaterThan(0);
    expect(left / right).toBeCloseTo(1, 2);
  });
  it('draws the same marking whichever way round its outline is written', () => {
    const one = areas(draw([patch])).get('0000ff')!,
      two = areas(
        draw([{ ...patch, outline: [...patch.outline].reverse() }]),
      ).get('0000ff')!;
    expect(one[0]).toBeCloseTo(two[0], 6);
  });
  it('lays a small mark just over whole skin', () => {
    const plain = areas(draw([])),
      laid = areas(draw([{ ...patch, over: true }]));
    expect(laid.get('ff0000')![0]).toBeCloseTo(plain.get('ff0000')![0], 6);
    expect(laid.get('0000ff')![0]).toBeGreaterThan(0);
  });
  it('never lays one mark over another, where they would part as the fish bends', () => {
    for (const id of CORE_FISH_IDS) {
      const laid = fishMarkings(id).filter((m) => m.over);
      let deepest = 0;
      for (let x = -0.4975; x < 0.5; x += 0.005)
        for (let y = -0.4975; y < 0.5; y += 0.005)
          deepest = Math.max(
            deepest,
            laid.filter((m) => inside(m.outline, x, y)).length,
          );
      expect(deepest, id).toBeLessThan(2);
    }
  });
  it('uses only tones the species has', () => {
    for (const id of CORE_FISH_IDS)
      for (const { tone } of fishMarkings(id))
        expect(tone, id).toBeLessThan(CORE_FISH[id].palette.length);
  });
  it('gives each blotched or barred species markings of its own', () => {
    const ids = [
        'kelp-bass',
        'great-barracuda',
        'blackfin-icefish',
        'bald-notothen',
        'antarctic-toothfish',
        'giant-sea-bass',
        'queensland-grouper',
      ] as const,
      shapes = ids.map((id) =>
        JSON.stringify(
          fishMarkings(id)
            .filter((m) => !m.near)
            .map((m) => m.outline),
        ),
      );
    expect(new Set(shapes).size).toBe(ids.length);
    for (const s of shapes) expect(s.length).toBeGreaterThan(50);
  });
});
