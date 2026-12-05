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
