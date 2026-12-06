import { describe, expect, it } from 'vitest';
import {
  diagnosticsEnabled,
  formatSnapshot,
  heapMegabytes,
  rendererCounts,
  type DiagnosticsSnapshot,
} from '../src/platform/diagnostics';

const empty: DiagnosticsSnapshot = {
  frame: null,
  world: 'aquarium',
  drawCalls: null,
  triangles: null,
  geometries: null,
  textures: null,
  programs: null,
  heapMb: null,
  bootMs: null,
  lastWorldMs: null,
  errors: 0,
  glErrors: null,
};

describe('NX-001 diagnostics', () => {
  it('marks unavailable metrics as n/a rather than inventing values', () => {
    const text = formatSnapshot(empty);
    expect(text).toContain('FPS measuring…');
    expect(text).toContain('draws n/a');
    expect(text).toContain('heap n/a');
    expect(text).toContain('gl errors n/a');
  });
  it('formats frame summaries and renderer counts', () => {
    const text = formatSnapshot({
      ...empty,
      frame: { meanMs: 33.3, fps: 30.03, p95Ms: 41 },
      ...rendererCounts({
        render: { calls: 12, triangles: 3400 },
        memory: { geometries: 5, textures: 1 },
        programs: [1, 2],
      }),
    });
    expect(text).toContain('FPS 30');
    expect(text).toContain('p95 41.0 ms');
    expect(text).toContain('draws 12  tris 3400');
    expect(text).toContain('prog 2');
  });
  it('reports programs as n/a when the renderer does not list them', () => {
    expect(
      rendererCounts({
        render: { calls: 1, triangles: 1 },
        memory: { geometries: 1, textures: 1 },
      }).programs,
    ).toBeNull();
    expect(rendererCounts(null).drawCalls).toBeNull();
  });
  it('reads heap only from a numeric performance.memory', () => {
    expect(heapMegabytes({})).toBeNull();
    expect(heapMegabytes(null)).toBeNull();
    expect(heapMegabytes({ memory: { usedJSHeapSize: 'x' } })).toBeNull();
    expect(heapMegabytes({ memory: { usedJSHeapSize: 2097152 } })).toBe(2);
  });
  it('is off by default in the browser and overridable by URL', () => {
    expect(diagnosticsEnabled('', false)).toBe(false);
    expect(diagnosticsEnabled('?diagnostics=1', false)).toBe(true);
    expect(diagnosticsEnabled('?diagnostics=0', true)).toBe(false);
    expect(diagnosticsEnabled('?other=1', true)).toBe(true);
  });
});
