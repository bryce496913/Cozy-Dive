import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { ICE, KELP } from '../src/config/passage';
import { TANK } from '../src/config/office';
import { DrawnScenery } from '../src/discovery/DrawnScenery';
import {
  iceGlow,
  iceGlowMaterial,
  iceGlowSkin,
} from '../src/environment/ice/IceEnvironment';
import { iceUndersideAt } from '../src/environment/ice/IceTerrain';
import {
  UNDERSTORY,
  understoryLayout,
  understoryRosette,
} from '../src/environment/kelp/KelpEnvironment';
import {
  inGrottoClear,
  kelpSeabed,
  laneWeight,
  overSinkhole,
} from '../src/environment/kelp/KelpTerrain';
import { aquariumPrints } from '../src/environment/office/OfficeCraft';
import {
  REEF_CRESTS,
  ReefCrests,
  crestSeats,
} from '../src/environment/outer/ReefCrests';
import type { ReefPlacement } from '../src/environment/outer/OuterReefLayout';
import {
  REEF_MINI_TUNING,
  ReefMinis,
} from '../src/environment/outer/ReefMinis';
import { outerReefLayout } from '../src/environment/outer/OuterReefLayout';
import { atOnce, inSlices } from '../src/environment/shared/Slices';
import {
  RECLAIM,
  ShipwreckModel,
  hullInset,
} from '../src/environment/wreck/ShipwreckModel';
import { SHIP, hullX } from '../src/environment/wreck/WreckLayout';
import { WRECK_GROWTH } from '../src/environment/wreck/WreckGrowth';

/** Astra A11B: each place as one composition, and its small animals in plain sight. */
const box = (name: string, at: [number, number, number], size = 1) => {
  const m = new THREE.Mesh(
    new THREE.BoxGeometry(size, size, size),
    new THREE.MeshBasicMaterial(),
  );
  m.name = name;
  m.position.set(...at);
  return m;
};

describe('scenery as it is drawn', () => {
  const root = new THREE.Group();
  root.add(box('rock', [0, 0, 0]), box('water', [0, 2, 0]));
  const many = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshBasicMaterial(),
    2,
  );
  many.name = 'coral';
  many.setMatrixAt(0, new THREE.Matrix4().makeTranslation(3, 0, 0));
  many.setMatrixAt(1, new THREE.Matrix4().makeTranslation(300, 0, 0));
  root.add(many);
  const s = new DrawnScenery([root], { x: 0, y: 0, z: 0 }, 5, /water/);
  it('sees past open water and what it is told to skip, not past rock or coral', () => {
    expect(s.clear({ x: 0, y: 3, z: 0 }, { x: 0, y: 0.6, z: 0 })).toBe(true);
    expect(s.clear({ x: -2, y: 0, z: 0 }, { x: 1, y: 0, z: 0 })).toBe(false);
    expect(s.clear({ x: 3, y: 0, z: 2 }, { x: 3, y: 0, z: -2 })).toBe(false);
    expect(s.clear({ x: -2, y: 0, z: 2 }, { x: 4, y: 0, z: 2 })).toBe(true);
  });
  it('finds the surface below, facing up', () => {
    const hit = s.below({ x: 3.1, y: 2, z: 0 }, 4)!;
    expect(hit.name).toBe('coral');
    expect(hit.point.y).toBeCloseTo(0.5);
    expect(hit.normal.y).toBeCloseTo(1);
    expect(s.below({ x: 2, y: 2, z: 0 }, 4)).toBeUndefined();
  });
});

describe('reef miniatures seated by the reef as drawn', () => {
  const placements = outerReefLayout().placements;
  it('keeps every home when nothing better is drawn', () => {
    const minis = new ReefMinis(placements),
      before = minis.homes;
    const empty = new THREE.Group();
    atOnce(minis.settle((at) => new DrawnScenery([empty], at, 3)));
    expect(minis.homes.harlequin).toEqual(before.harlequin);
    expect(minis.homes.frogfish).toEqual(before.frogfish);
    expect(minis.homes.mimic).toEqual(before.mimic);
    minis.dispose();
  });
  it('puts the shrimp pair on a drawn plate and never behind it', () => {
    const minis = new ReefMinis(placements),
      plate = placements[minis.homes.harlequin.source.index],
      root = new THREE.Group(),
      shelf = new THREE.Mesh(
        new THREE.CylinderGeometry(0.8, 0.8, 0.04, 24),
        new THREE.MeshBasicMaterial(),
      );
    shelf.name = 'Outer coral OuterCoral_plate_0';
    shelf.position.set(
      plate.position.x,
      plate.position.y + 0.3,
      plate.position.z,
    );
    root.add(shelf);
    atOnce(minis.settle((at) => new DrawnScenery([root], at, 3)));
    const h = minis.homes.harlequin;
    expect(h.position.y).toBeCloseTo(plate.position.y + 0.32, 3);
    const seen = new DrawnScenery([root], h.position, 3);
    expect(seen.clear(h.view, { ...h.position, y: h.position.y + 0.04 })).toBe(
      true,
    );
    expect(
      Math.hypot(
        h.view.x - h.position.x,
        h.view.y - h.position.y,
        h.view.z - h.position.z,
      ),
    ).toBeLessThan(REEF_MINI_TUNING.reach);
    for (const other of ['pipefish', 'frogfish', 'mimic'] as const) {
      const o = minis.homes[other].position;
      expect(
        Math.hypot(o.x - h.position.x, o.z - h.position.z),
      ).toBeGreaterThanOrEqual(REEF_MINI_TUNING.spacing);
    }
    minis.dispose();
  });
});

describe('work in slices', () => {
  function* work(steps: number) {
    for (let i = 0; i < steps; i++) yield;
    return steps;
  }
  it('gives the same answer, and stops once it is not wanted', async () => {
    expect(atOnce(work(40))).toBe(40);
    expect(await inSlices(work(40), () => true, 0)).toBe(40);
    let asked = 0;
    expect(await inSlices(work(40), () => ++asked < 3, 0)).toBeUndefined();
    expect(asked).toBe(3);
  });
});

describe('reef crests', () => {
  const seatsOn = (...a: Parameters<typeof crestSeats>) =>
    atOnce(crestSeats(...a));
  const rock = new THREE.BoxGeometry(1, 1, 1),
    place = (x: number, family: ReefPlacement['family'] = 'rock') =>
      ({
        family,
        template: 0,
        position: { x, y: 0, z: -40 },
        yaw: 0,
        scale: { x: 3, y: 2, z: 3 },
      }) as ReefPlacement;
  it('grows only on bare tops, apart and clear of the miniatures', () => {
    const seats = seatsOn([place(0)], () => rock, undefined, []);
    expect(seats.length).toBeGreaterThan(2);
    for (const s of seats) {
      expect(s.at.y).toBeCloseTo(1);
      expect(s.normal.y).toBeCloseTo(1);
      for (const o of seats)
        if (o !== s)
          expect(o.at.distanceTo(s.at)).toBeGreaterThanOrEqual(
            REEF_CRESTS.spacing,
          );
    }
    expect(seatsOn([place(0)], () => rock, undefined, [])).toEqual(seats);
    expect(
      seatsOn([place(0)], () => rock, undefined, [{ x: 0, y: 1, z: -40 }]),
    ).toHaveLength(0);
    expect(
      seatsOn([place(0), place(0, 'massive')], () => rock, undefined, [])
        .length,
    ).toBeLessThan(seats.length);
    const c = new ReefCrests(seats);
    expect(c.mesh.count).toBe(seats.length);
    c.dispose();
  });
});

describe('kelp understory', () => {
  const plants = understoryLayout();
  it('lines the lane without entering it, the grotto or the sinkhole', () => {
    expect(plants.length).toBeGreaterThan(80);
    expect(understoryLayout()).toEqual(plants);
    for (const p of plants) {
      expect(laneWeight(p.x, p.z)).toBeLessThanOrEqual(0.02);
      expect(inGrottoClear(p.x, p.z)).toBe(false);
      expect(overSinkhole(p.x, p.z)).toBe(false);
      expect(Math.abs(p.x)).toBeLessThanOrEqual(KELP.forest.halfWidth);
      expect(p.y).toBeCloseTo(kelpSeabed(p.x, p.z) - 0.04, 6);
    }
    expect(UNDERSTORY.each).toBeLessThan(6);
  });
  it('is low and light', () => {
    const g = understoryRosette();
    g.computeBoundingBox();
    expect(g.boundingBox!.max.y).toBeLessThan(1);
    expect(g.boundingBox!.min.y).toBeGreaterThan(-0.12);
    expect(g.getAttribute('sway')).toBeDefined();
    expect(g.getAttribute('position').count / 3).toBeLessThan(750);
    g.dispose();
  });
});

describe('light through the sea ice', () => {
  it('is brightest at the holes, never negative or above one', () => {
    for (let x = -25; x <= 25; x += 1.3)
      for (let z = -62; z <= -5; z += 1.3) {
        const k = iceGlow(x, z);
        expect(k).toBeGreaterThan(0);
        expect(k).toBeLessThanOrEqual(1);
      }
    const h = ICE.holes[0];
    expect(iceGlow(h.x + h.r, h.z)).toBeGreaterThan(0.2);
  });
  it('lies just under the ice and needs no lights or fog', () => {
    const g = iceGlowSkin(),
      p = g.getAttribute('position');
    for (let i = 0; i < p.count; i += 97)
      expect(p.getY(i)).toBeCloseTo(
        iceUndersideAt(p.getX(i), p.getZ(i)) - 0.05,
        4,
      );
    const m = iceGlowMaterial();
    expect(m.fog).toBe(false);
    expect(m.depthWrite).toBe(false);
    g.dispose();
    m.dispose();
  });
});

describe('the wreck and the office', () => {
  it('adds growth to the ends and the port side, outside and in known kinds', () => {
    for (const [name] of RECLAIM.kinds)
      expect(WRECK_GROWTH.some((k) => k.name === name)).toBe(true);
    for (const c of RECLAIM.clumps) {
      expect(Math.abs(c.side)).toBe(1);
      expect(c.z).toBeGreaterThan(SHIP.bowZ);
      expect(c.z).toBeLessThan(SHIP.sternZ);
      expect(c.band).toBeGreaterThan(0.3);
    }
  });
  it('joins only when asked, on the outside of the hull, leaving the first growth as it was', () => {
    const ship = new ShipwreckModel(),
      first = ship.growthMeshes.map(({ mesh }) => ({
        mesh,
        at: Array.from(mesh.instanceMatrix.array),
        count: mesh.count,
      }));
    atOnce(ship.reclaim());
    const added = ship.growthMeshes.slice(first.length);
    expect(added).toHaveLength(RECLAIM.kinds.length);
    for (const { mesh, at, count } of first) {
      expect(mesh.count).toBe(count);
      expect(Array.from(mesh.instanceMatrix.array)).toEqual(at);
    }
    const m = new THREE.Matrix4(),
      p = new THREE.Vector3();
    let colonies = 0;
    for (const { mesh } of added)
      for (let i = 0; i < mesh.count; i++, colonies++) {
        mesh.getMatrixAt(i, m);
        p.setFromMatrixPosition(m);
        // On the plating or just beyond it, never inboard.
        expect(Math.abs(p.x)).toBeGreaterThan(
          hullX(p.z, p.y) - hullInset(p.y, p.z) - 0.27,
        );
      }
    expect(colonies).toBeGreaterThan(120);
    atOnce(ship.reclaim());
    expect(ship.growthMeshes).toHaveLength(first.length + added.length);
    ship.dispose();
  });
  it('hangs the prints on the wall with clear space above the tank', () => {
    let low = Infinity,
      wall = Infinity;
    aquariumPrints({
      add: (_key, g, at) => {
        g.computeBoundingBox();
        low = Math.min(low, at[1] + g.boundingBox!.min.y);
        wall = Math.min(wall, at[0]);
        g.dispose();
      },
    });
    expect(low).toBeGreaterThan(TANK.position.y + TANK.size.y + 0.2);
    expect(wall).toBeGreaterThan(1.75);
  });
});
