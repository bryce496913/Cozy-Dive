import assert from 'node:assert/strict';

/**
 * Graphics memory once the outer worlds are released. They no longer return to the exact first
 * counts: their shared library models stay in the tank's asset cache for the next visit, within
 * this budget. That nothing builds up is `astra.py --swim smoke --rounds 2`'s to show.
 */
const RETAINED = { geometries: 220, textures: 100 };
export function assertRetained(after, before) {
  for (const [kind, budget] of Object.entries(RETAINED))
    assert(
      after[kind] - before[kind] <= budget,
      `${kind} stay within the cache's budget: ${before[kind]} → ${after[kind]}`,
    );
}
