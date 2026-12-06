import { describe, expect, it } from 'vitest';
import {
  FrameStats,
  diagnosticsEnabled,
  formatSnapshot,
  heapMegabytes,
  snapshot,
} from '../src/platform/diagnostics';

describe('FrameStats', () => {
  it('averages over a rolling window and ignores invalid samples', () => {
    const s = new FrameStats(4);
    expect(s.averageFps).toBe(0);
    for (const dt of [0.02, 0.02, 0, Number.NaN, -1, 0.04, 0.04, 0.04, 0.04])
      s.push(dt);
    expect(s.averageFrameTime).toBeCloseTo(0.04);
    expect(s.averageFps).toBeCloseTo(25);
    expect(s.currentFps).toBeCloseTo(25);
    expect(s.worstFrameTime).toBeCloseTo(0.04);
  });
  it('tracks the worst frame', () => {
    const s = new FrameStats(10);
    [1 / 60, 0.1, 1 / 60].forEach((d) => s.push(d));
    expect(s.worstFrameTime).toBeCloseTo(0.1);
  });
});

describe('snapshot formatting', () => {
  it('marks unavailable metrics as n/a rather than inventing values', () => {
    const text = formatSnapshot(
      snapshot(new FrameStats(), null, {
        heapMb: null,
        initMs: null,
        errors: 0,
        glErrors: null,
      }),
    );
    expect(text).toContain('draws n/a');
    expect(text).toContain('heap n/a');
    expect(text).toContain('gl errors n/a');
  });
  it('reads renderer info when present', () => {
    const s = snapshot(
      new FrameStats(),
      {
        render: { calls: 12, triangles: 3400 },
        memory: { geometries: 5, textures: 1 },
        programs: [1, 2],
      },
      { heapMb: 9.5, initMs: 40, errors: 1, glErrors: 0 },
    );
    expect(s.drawCalls).toBe(12);
    expect(s.programs).toBe(2);
  });
  it('reads heap only from a numeric performance.memory', () => {
    expect(heapMegabytes({})).toBeNull();
    expect(heapMegabytes(null)).toBeNull();
    expect(heapMegabytes({ memory: { usedJSHeapSize: 2097152 } })).toBe(2);
  });
});

describe('diagnosticsEnabled', () => {
  it('is off by default in the browser and overridable by URL', () => {
    expect(diagnosticsEnabled('', false)).toBe(false);
    expect(diagnosticsEnabled('?diagnostics=1', false)).toBe(true);
    expect(diagnosticsEnabled('?diagnostics=0', true)).toBe(false);
    expect(diagnosticsEnabled('?other=1', true)).toBe(true);
  });
});
