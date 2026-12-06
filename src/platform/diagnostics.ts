/**
 * Lightweight frame/renderer diagnostics. Disabled unless explicitly enabled,
 * so normal browser gameplay pays nothing. Unavailable metrics are reported as
 * "n/a", never estimated.
 */
export class FrameStats {
  private readonly samples: Float64Array;
  private index = 0;
  private count = 0;
  private total = 0;
  constructor(capacity = 120) {
    this.samples = new Float64Array(Math.max(1, capacity));
  }
  /** Records one frame duration in seconds; non-positive/invalid values are ignored. */
  push(dt: number): void {
    if (!Number.isFinite(dt) || dt <= 0) return;
    if (this.count === this.samples.length)
      this.total -= this.samples[this.index];
    else this.count++;
    this.samples[this.index] = dt;
    this.total += dt;
    this.index = (this.index + 1) % this.samples.length;
  }
  get last(): number {
    if (!this.count) return 0;
    return this.samples[
      (this.index - 1 + this.samples.length) % this.samples.length
    ];
  }
  get averageFrameTime(): number {
    return this.count ? this.total / this.count : 0;
  }
  get averageFps(): number {
    const t = this.averageFrameTime;
    return t > 0 ? 1 / t : 0;
  }
  get currentFps(): number {
    return this.last > 0 ? 1 / this.last : 0;
  }
  /** Worst frame in the window, in seconds. */
  get worstFrameTime(): number {
    let worst = 0;
    for (let i = 0; i < this.count; i++)
      worst = Math.max(worst, this.samples[i]);
    return worst;
  }
}

export interface RendererInfoLike {
  render: { calls: number; triangles: number };
  memory: { geometries: number; textures: number };
  programs?: readonly unknown[] | null;
}

export interface DiagnosticsSnapshot {
  fps: number;
  averageFps: number;
  frameMs: number;
  worstMs: number;
  drawCalls: number | null;
  triangles: number | null;
  geometries: number | null;
  textures: number | null;
  programs: number | null;
  heapMb: number | null;
  initMs: number | null;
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

export function snapshot(
  stats: FrameStats,
  info: RendererInfoLike | null,
  extra: {
    heapMb: number | null;
    initMs: number | null;
    errors: number;
    glErrors: number | null;
  },
): DiagnosticsSnapshot {
  return {
    fps: stats.currentFps,
    averageFps: stats.averageFps,
    frameMs: stats.last * 1000,
    worstMs: stats.worstFrameTime * 1000,
    drawCalls: info ? info.render.calls : null,
    triangles: info ? info.render.triangles : null,
    geometries: info ? info.memory.geometries : null,
    textures: info ? info.memory.textures : null,
    programs: info?.programs ? info.programs.length : null,
    ...extra,
  };
}

const show = (value: number | null, digits = 0): string =>
  value === null ? 'n/a' : value.toFixed(digits);

export function formatSnapshot(s: DiagnosticsSnapshot): string {
  return [
    `FPS ${show(s.fps)} (avg ${show(s.averageFps, 1)})`,
    `frame ${show(s.frameMs, 1)} ms (worst ${show(s.worstMs, 1)})`,
    `draws ${show(s.drawCalls)}  tris ${show(s.triangles)}`,
    `geo ${show(s.geometries)}  tex ${show(s.textures)}  prog ${show(s.programs)}`,
    `fish 0  creatures 0 (not in v0.1)`,
    `heap ${show(s.heapMb, 1)} MB  init ${show(s.initMs)} ms`,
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
