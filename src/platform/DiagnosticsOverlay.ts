import type { WebGLRenderer } from 'three';
import {
  FrameStats,
  formatSnapshot,
  heapMegabytes,
  snapshot,
} from './diagnostics';

const REFRESH_SECONDS = 0.5;

/** DOM overlay + console log of diagnostics; owns its element and listeners. */
export class DiagnosticsOverlay {
  readonly stats = new FrameStats();
  private readonly element = document.createElement('pre');
  private readonly abort = new AbortController();
  private sinceRefresh = 0;
  private errors = 0;
  initMs: number | null = null;
  constructor(
    host: HTMLElement,
    private readonly renderer: WebGLRenderer,
  ) {
    this.element.className = 'diagnostics';
    this.element.setAttribute('aria-hidden', 'true');
    Object.assign(this.element.style, {
      position: 'fixed',
      left: '8px',
      bottom: '56px',
      margin: '0',
      padding: '6px 8px',
      font: '12px/1.35 monospace',
      color: '#d8f5ea',
      background: 'rgba(4, 30, 34, 0.72)',
      zIndex: '50',
      pointerEvents: 'none',
      whiteSpace: 'pre',
    });
    host.append(this.element);
    const onError = (): void => {
      this.errors++;
    };
    window.addEventListener('error', onError, { signal: this.abort.signal });
    window.addEventListener('unhandledrejection', onError, {
      signal: this.abort.signal,
    });
  }
  /** Call once per rendered frame with that frame's dt in seconds. */
  frame(dt: number): void {
    this.stats.push(dt);
    this.sinceRefresh += dt;
    if (this.sinceRefresh < REFRESH_SECONDS) return;
    this.sinceRefresh = 0;
    const gl = this.renderer.getContext();
    let glErrors: number | null = 0;
    try {
      // Bounded drain: getError is a sync GPU round-trip, so only on refresh.
      for (let i = 0; i < 8 && gl.getError() !== gl.NO_ERROR; i++) glErrors++;
    } catch {
      glErrors = null;
    }
    const text = formatSnapshot(
      snapshot(this.stats, this.renderer.info, {
        heapMb: heapMegabytes(performance),
        initMs: this.initMs,
        errors: this.errors,
        glErrors,
      }),
    );
    this.element.textContent = text;
  }
  dispose(): void {
    this.abort.abort();
    this.element.remove();
  }
}
