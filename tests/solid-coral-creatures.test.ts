import { describe, expect, it } from 'vitest';
import { BlockerPool, pushOutOfBlockers } from '../src/player/creatureBlock';
import { COLLISION } from '../src/config/world';

describe('Playtest: large creatures are solid', () => {
  it('pushes the swimmer out of a body and stops them swimming into it', () => {
    const state = {
        position: { x: 0.5, y: 0, z: 0 },
        velocity: { x: -1, y: 0.2, z: 0 },
      },
      blockers = new BlockerPool().add({ x: 0, y: 0, z: 0 }, 1).list;
    expect(pushOutOfBlockers(state, blockers)).toBe(true);
    expect(state.position.x).toBeCloseTo(1 + COLLISION.playerRadius, 6);
    // The part heading into it is gone; the rest (sliding past) is kept.
    expect(state.velocity.x).toBeCloseTo(0, 6);
    expect(state.velocity.y).toBeCloseTo(0.2, 6);
  });
  it('leaves a swimmer clear of every body alone', () => {
    const state = {
      position: { x: 3, y: 0, z: 0 },
      velocity: { x: -1, y: 0, z: 0 },
    };
    expect(
      pushOutOfBlockers(
        state,
        new BlockerPool().add({ x: 0, y: 0, z: 0 }, 1).list,
      ),
    ).toBe(false);
    expect(state.position.x).toBe(3);
  });
});

describe('Playtest: the ice garden glass sponges are solid', () => {
  it('gives each tall sponge a box round its trunk', async () => {
    const { IceGarden } = await import('../src/environment/ice/IceGarden');
    const garden = new IceGarden([]);
    const solids = garden.solids();
    expect(solids.length).toBeGreaterThan(5);
    for (const c of solids) {
      expect(c.max.y - c.min.y).toBeGreaterThan(0.4);
      expect(c.max.x).toBeGreaterThan(c.min.x);
    }
    garden.dispose();
  });
});

describe('Playtest: instanced corals are solid', () => {
  it('gives each copy an oriented, trimmed box (a turned fan stays a thin slab)', async () => {
    const THREE = await import('three');
    const { instanceSolids } =
      await import('../src/environment/shared/InstanceSolids');
    const fan = new THREE.BoxGeometry(2, 2, 0.1).translate(0, 1, 0),
      mesh = new THREE.InstancedMesh(fan, new THREE.MeshBasicMaterial(), 2);
    mesh.setMatrixAt(
      0,
      new THREE.Matrix4().makeRotationY(Math.PI / 2).setPosition(5, 0, 0),
    );
    // A copy too small to block the swimmer.
    mesh.setMatrixAt(1, new THREE.Matrix4().makeScale(0.1, 0.1, 0.1));
    const solids = instanceSolids(mesh);
    expect(solids).toHaveLength(1);
    const c = solids[0];
    // Turned a quarter: thin along x, wide along z, standing on the ground.
    expect(c.max.x - c.min.x).toBeLessThan(0.2);
    expect(c.max.z - c.min.z).toBeGreaterThan(1.2);
    expect(c.min.y).toBeCloseTo(0, 5);
    expect((c.min.x + c.max.x) / 2).toBeCloseTo(5, 5);
    fan.dispose();
    mesh.dispose();
  });
});
