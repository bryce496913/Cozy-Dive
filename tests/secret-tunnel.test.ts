import { describe, expect, it } from 'vitest';
import { SECRET, WRECK_CAVE } from '../src/config/passage';
import { crossing } from '../src/player/passage';
import { caveFloor, inTunnelReach } from '../src/environment/cave/CaveTerrain';
import { wreckMazeBoxes } from '../src/environment/wreck/WreckMaze';
import { SHIP } from '../src/environment/wreck/WreckLayout';

describe('Playtest: the secret tunnel and the wreck maze', () => {
  const ready = { outer: true, kelp: false };
  it('swimming into the ice mouth comes out of the hole in the outer reef cliff', () => {
    // Playtest: just past the deep threshold, 2.4 m into the tunnel.
    const inside = { x: SECRET.ice.x - 2.6, y: SECRET.ice.y, z: SECRET.ice.z };
    const c = crossing('ice', inside, ready);
    expect(c?.target).toBe('outer');
    // Arriving deep in the far tunnel (2.4 m in), facing out of it.
    expect(c?.to.origin.z).toBeCloseTo(SECRET.outer.z + 2.4, 6);
    expect(c?.to.forward).toEqual({ x: 0, z: -1 });
    // Only deep inside: just within the mouth it is still the ice.
    expect(
      crossing('ice', { ...inside, x: SECRET.ice.x - 1 }, ready),
    ).toBeNull();
    // Not from in front of the mouth, nor while the outer waters are not ready.
    expect(
      crossing('ice', { ...inside, x: SECRET.ice.x + 1 }, ready),
    ).toBeNull();
    expect(crossing('ice', inside, { outer: false, kelp: false })).toBeNull();
  });
  it('the links are two-way, and only into a world that is ready', () => {
    const all = { outer: true, kelp: true, cave: true, ice: true, wreck: true };
    const intoCliff = { ...SECRET.outer, z: SECRET.outer.z + 2.6 };
    expect(crossing('outer', intoCliff, all)?.target).toBe('ice');
    expect(crossing('outer', intoCliff, { ...all, ice: false })).toBeNull();
    const intoWreckWall = { ...WRECK_CAVE.wreck, x: WRECK_CAVE.wreck.x + 2.6 };
    expect(crossing('wreck', intoWreckWall, all)?.target).toBe('cave');
    const intoCaveWall = { ...WRECK_CAVE.cave, x: WRECK_CAVE.cave.x + 2.6 };
    expect(crossing('cave', intoCaveWall, all)?.target).toBe('wreck');
    expect(crossing('cave', intoCaveWall, { ...all, wreck: false })).toBeNull();
  });
  it('keeps the relocated cave mouth above the sand with an open approach', () => {
    const p = WRECK_CAVE.cave;
    // Playtest: every crevice-formation mouth sits 1.6 m over its floor, as in the tank.
    expect(p.y - caveFloor(p.x, p.z)).toBeCloseTo(1.6, 0);
    expect(inTunnelReach({ x: p.x - 2.5, y: p.y, z: p.z })).toBe(true);
  });
  it('the maze stays inside the hold', () => {
    for (const [a, b] of wreckMazeBoxes()) {
      expect(a[2]).toBeGreaterThanOrEqual(SHIP.hold.foreZ - 1e-9);
      expect(b[2]).toBeLessThanOrEqual(SHIP.hold.aftZ + 1e-9);
      expect(b[1]).toBeLessThanOrEqual(SHIP.deck + 1e-9);
      expect(Math.max(Math.abs(a[0]), Math.abs(b[0]))).toBeLessThan(SHIP.half);
    }
  });
});

describe('Playtest: the outer end of the ice tunnel is reachable', () => {
  it('swaps in the open channel, short of the solid cliff face', async () => {
    const { LINK_DEPTH } = await import('../src/player/passage');
    const { SECRET, OUTER } = await import('../src/config/passage');
    const swapZ = SECRET.outer.z + LINK_DEPTH;
    // A swimmer of radius 0.28 must get 0.05 m past it before touching the cliff.
    expect(swapZ + 0.05 + 0.28).toBeLessThan(OUTER.cliffZ);
  });
});

describe('Playtest: every linking tunnel can be swum to its swap point', () => {
  it('wall easing stands down along each tunnel past its deep swap point', async () => {
    const P = await import('../src/config/passage');
    const { easeInWreck } =
      await import('../src/environment/wreck/WreckLayout');
    const { easeInIce } = await import('../src/environment/ice/IceTerrain');
    const { easeInCave } = await import('../src/environment/cave/CaveTerrain');
    const ends = [
      { frame: P.WRECK_LINK_FRAME, inward: 1, ease: easeInWreck },
      { frame: P.CAVE_LINK_FRAME, inward: -1, ease: easeInCave },
      { frame: P.SECRET_ICE_FRAME, inward: 1, ease: easeInIce },
    ] as const;
    for (const { frame, inward, ease } of ends) {
      const fx = frame.forward.x * inward,
        fz = frame.forward.z * inward;
      for (const d of [0, 1.5, 2.6]) {
        const p = {
          x: frame.origin.x + fx * d,
          y: frame.origin.y,
          z: frame.origin.z + fz * d,
        };
        const dir = ease(p, { x: fx, y: 0, z: fz });
        expect(dir.x * fx + dir.z * fz).toBeCloseTo(1, 6);
      }
    }
  });
});

describe('Playtest: nothing scattered blocks the way into a linking tunnel', () => {
  it('drops small colliders in front of the mouth, keeps walls and the formation', async () => {
    const THREE = await import('three');
    const P = await import('../src/config/passage');
    const { creviceMouth, clearApproach } =
      await import('../src/environment/passage/SecretTunnel');
    const f = P.SECRET_ICE_FRAME;
    const mouth = creviceMouth(f, 1);
    const at = (x: number, half: number) => ({
      planes: [],
      min: { x: x - half, y: f.origin.y - half, z: f.origin.z - half },
      max: { x: x + half, y: f.origin.y + half, z: f.origin.z + half },
    });
    // The ice tunnel runs -x: a rock 3 m out in front (+x), a wall far bigger, one well aside.
    const rock = at(f.origin.x + 3, 1),
      wall = at(f.origin.x + 3, 20),
      aside = { ...at(f.origin.x + 3, 1) };
    aside.min = { ...aside.min, z: aside.min.z + 10 };
    aside.max = { ...aside.max, z: aside.max.z + 10 };
    const kept = clearApproach(
      new THREE.Group(),
      [rock, wall, aside, ...mouth.colliders],
      mouth,
      f,
      1,
    );
    expect(kept).not.toContain(rock);
    expect(kept).toContain(wall);
    expect(kept).toContain(aside);
    for (const c of mouth.colliders) expect(kept).toContain(c);
    mouth.dispose();
  });
  it('instanced rocks in the approach are hidden along with their colliders', async () => {
    const THREE = await import('three');
    const P = await import('../src/config/passage');
    const { creviceMouth, clearApproach } =
      await import('../src/environment/passage/SecretTunnel');
    const f = P.SECRET_OUTER_FRAME;
    const mouth = creviceMouth(f, -1);
    const root = new THREE.Group(),
      rocks = new THREE.InstancedMesh(
        new THREE.BoxGeometry(1, 1, 1),
        new THREE.MeshBasicMaterial(),
        2,
      ),
      m = new THREE.Matrix4(),
      scale = new THREE.Vector3();
    // One rock in the tunnel's approach (+z of the outer mouth), one far aside.
    rocks.setMatrixAt(
      0,
      m.makeTranslation(f.origin.x, f.origin.y, f.origin.z + 1.5),
    );
    rocks.setMatrixAt(
      1,
      m.makeTranslation(f.origin.x + 30, f.origin.y, f.origin.z),
    );
    root.add(rocks, mouth.root);
    clearApproach(root, [], mouth, f, -1);
    rocks.getMatrixAt(0, m);
    expect(scale.setFromMatrixScale(m).length()).toBe(0);
    rocks.getMatrixAt(1, m);
    expect(scale.setFromMatrixScale(m).length()).toBeGreaterThan(1);
    rocks.geometry.dispose();
    mouth.dispose();
  });
});
