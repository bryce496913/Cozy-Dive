import type { FrameSummary } from '../ui/frameMeter';

/**
 * NX-001: lightweight renderer diagnostics for the experimental Switch build. Frame timing comes
 * from the game's existing FrameMeter; everything else is read, never estimated. A metric the
 * runtime does not expose is shown as "n/a".
 */
export interface RendererInfoLike {
  render: { calls: number; triangles: number };
  memory: { geometries: number; textures: number };
  programs?: readonly unknown[] | null;
}
export interface DiagnosticsSnapshot {
  frame: FrameSummary | null;
  world: string;
  drawCalls: number | null;
  triangles: number | null;
  geometries: number | null;
  textures: number | null;
  programs: number | null;
  heapMb: number | null;
  bootMs: number | null;
  lastWorldMs: number | null;
  errors: number;
  glErrors: number | null;
}

export function heapMegabytes(perf: unknown): number | null {
  const memory = (perf as { memory?: { usedJSHeapSize?: unknown } } | null)
    ?.memory;
  const used = memory?.usedJSHeapSize;
  return typeof used === 'number' && Number.isFinite(used)
    ? used / 1048576
    : null;
}

export function rendererCounts(
  info: RendererInfoLike | null,
): Pick<
  DiagnosticsSnapshot,
  'drawCalls' | 'triangles' | 'geometries' | 'textures' | 'programs'
> {
  return {
    drawCalls: info ? info.render.calls : null,
    triangles: info ? info.render.triangles : null,
    geometries: info ? info.memory.geometries : null,
    textures: info ? info.memory.textures : null,
    programs: info?.programs ? info.programs.length : null,
  };
}

const show = (value: number | null, digits = 0): string =>
  value === null ? 'n/a' : value.toFixed(digits);

export function formatSnapshot(s: DiagnosticsSnapshot): string {
  const f = s.frame;
  return [
    `world ${s.world}`,
    f
      ? `FPS ${f.fps.toFixed(0)}  frame ${f.meanMs.toFixed(1)} ms  p95 ${f.p95Ms.toFixed(1)} ms`
      : 'FPS measuring…',
    `draws ${show(s.drawCalls)}  tris ${show(s.triangles)}`,
    `geo ${show(s.geometries)}  tex ${show(s.textures)}  prog ${show(s.programs)}`,
    `heap ${show(s.heapMb, 1)} MB  boot ${show(s.bootMs)} ms  last world ${show(s.lastWorldMs)} ms`,
    `errors ${s.errors}  gl errors ${show(s.glErrors)}`,
  ].join('\n');
}

/** Enabled by build profile or `?diagnostics=1`; `?diagnostics=0` forces off. */
export function diagnosticsEnabled(
  search: string,
  byDefault: boolean,
): boolean {
  const value = new URLSearchParams(search).get('diagnostics');
  if (value === '1') return true;
  if (value === '0') return false;
  return byDefault;
}
