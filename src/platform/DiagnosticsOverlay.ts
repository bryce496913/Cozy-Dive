import type { WebGLRenderer } from 'three';
import { FrameMeter } from '../ui/frameMeter';
import {
  formatSnapshot,
  heapMegabytes,
  rendererCounts,
  type DiagnosticsSnapshot,
} from './diagnostics';

/**
 * NX-001: on-screen diagnostics. Owns its element and listeners; refreshes twice a second (the
 * FrameMeter's summary interval), so the per-frame cost is one ring-buffer write. No console
 * output: Brewser notes console writes can switch a canvas into text rendering.
 */
export class DiagnosticsOverlay {
  private readonly meter = new FrameMeter();
  private readonly element = document.createElement('pre');
  private readonly abort = new AbortController();
  private lastAt = 0;
  private errors = 0;
  /** First JS error and first shader failure, kept verbatim for on-device triage. */
  private firstError = '';
  private shaderErrors = 0;
  private firstShaderError = '';
  private readonly state: DiagnosticsSnapshot = {
    frame: null,
    world: 'starting',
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
  private renderer?: WebGLRenderer;
  /** Startup step, shown until frames arrive, so a hang during boot says where it stopped. */
  private bootPhase = 'starting';
  constructor(host: HTMLElement, renderer?: WebGLRenderer) {
    this.element.className = 'nx-diagnostics';
    this.element.setAttribute('aria-hidden', 'true');
    Object.assign(this.element.style, {
      position: 'fixed',
      left: '8px',
      top: '8px',
      margin: '0',
      padding: '6px 8px',
      font: '12px/1.35 monospace',
      color: '#d8f5ea',
      background: 'rgba(4, 30, 34, 0.72)',
      zIndex: '1000',
      pointerEvents: 'none',
      whiteSpace: 'pre-wrap',
      maxWidth: '90vw',
    });
    host.append(this.element);
    const signal = this.abort.signal;
    window.addEventListener(
      'error',
      (event) => this.noteError(event.message || String(event.error)),
      { signal },
    );
    window.addEventListener(
      'unhandledrejection',
      (event) => this.noteError(`unhandled: ${String(event.reason)}`),
      { signal },
    );
    if (renderer) this.attach(renderer);
    this.phase('starting');
  }
  /** Connects the renderer once it exists (the overlay is created before it, at boot). */
  attach(renderer: WebGLRenderer): void {
    this.renderer = renderer;
    // Replaces three's console report (console output can switch Brewser to text rendering).
    renderer.debug.checkShaderErrors = true;
    renderer.debug.onShaderError = (gl, program, vertex, fragment) => {
      this.shaderErrors++;
      if (this.firstShaderError) return;
      const log = (text: string | null, label: string): string =>
        text?.trim() ? `${label}: ${text.trim()}` : '';
      this.firstShaderError = [
        log(gl.getProgramInfoLog(program), 'program'),
        log(gl.getShaderInfoLog(vertex), 'vertex'),
        log(gl.getShaderInfoLog(fragment), 'fragment'),
      ]
        .filter(Boolean)
        .join('\n')
        .slice(0, 600);
    };
  }
  /** Records a startup step and shows it at once (frames may not be running yet). */
  phase(step: string): void {
    this.bootPhase = step;
    if (this.state.frame) return;
    let text = `boot: ${step}`;
    if (this.firstError) text += `\nfirst error: ${this.firstError}`;
    this.element.textContent = text;
  }
  /** An error caught by the game itself (not thrown to the window). */
  report(error: unknown): void {
    this.noteError(error instanceof Error ? error.message : String(error));
    this.phase(`${this.bootPhase} (failed)`);
  }
  set bootMs(ms: number) {
    this.state.bootMs = ms;
  }
  /**
   * Call once per animation frame: the space shown and how long its world took to build
   * (null when it was never built, e.g. the tank).
   */
  frame(now: number, world: string, worldMs: number | null): void {
    const summary = this.meter.record(this.lastAt ? now - this.lastAt : 0);
    this.lastAt = now;
    if (!summary || !this.renderer) return;
    const s = this.state;
    s.frame = summary;
    s.world = world;
    s.lastWorldMs = worldMs;
    Object.assign(s, rendererCounts(this.renderer.info));
    s.heapMb = heapMegabytes(performance);
    s.errors = this.errors;
    try {
      const gl = this.renderer.getContext();
      // Bounded drain: getError is a synchronous GPU round-trip, so only on refresh.
      let errors = 0;
      while (errors < 8 && gl.getError() !== gl.NO_ERROR) errors++;
      s.glErrors = errors;
    } catch {
      s.glErrors = null;
    }
    let text = formatSnapshot(s);
    text += `\nshader errors ${this.shaderErrors}`;
    if (this.firstShaderError) text += `\n${this.firstShaderError}`;
    if (this.firstError) text += `\nfirst error: ${this.firstError}`;
    this.element.textContent = text;
  }
  private noteError(message: string): void {
    this.errors++;
    if (!this.firstError) this.firstError = message.slice(0, 300);
    if (!this.state.frame) this.phase(this.bootPhase);
  }
  dispose(): void {
    this.abort.abort();
    this.element.remove();
  }
}
