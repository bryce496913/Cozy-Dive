import type { SwimInput } from '../player/swimming';
import type { PlayerControls } from './PlayerControls';
import { PITCH_LIMIT } from './SwimControls';
import {
  depthInput,
  knobOffset,
  lookDelta,
  stickVector,
  touchTransition,
  type TouchLifecycleEvent,
  fingerDown,
} from './touchInput';

/** One finger being followed: where it landed and where it was last seen (CSS px). */
interface Tracked {
  id: number;
  startX: number;
  startY: number;
  lastX: number;
  lastY: number;
}

/**
 * Touch pass: the phone and tablet scheme. A thumb pad appears where the left thumb lands, the
 * rest of the screen drags to look, two buttons rise and sink, and a pause button leaves the
 * world. Engaged replaces pointer lock: the Enter buttons engage; the pause button, Escape, a
 * hidden tab, losing focus and leaving the page pause and clear every held touch.
 */
export class TouchControls implements PlayerControls {
  yaw = 0;
  pitch = -0.06;
  private targetYaw = 0;
  private targetPitch = -0.06;
  readonly input: SwimInput = { forward: 0, right: 0, up: 0 };
  sensitivity = 1;
  invertLook = false;
  reducedMotion = false;
  private engaged = false;
  private stick: Tracked | null = null;
  private look: Tracked | null = null;
  private rising = false;
  private sinking = false;
  private readonly delta = { yaw: 0, pitch: 0 };
  private readonly abort = new AbortController();
  private readonly root: HTMLElement;
  private readonly pad: HTMLElement;
  private readonly knob: HTMLElement;
  private lookLayer?: HTMLElement;
  constructor(
    host: HTMLElement,
    private readonly onLock: (locked: boolean) => void,
  ) {
    this.root = document.createElement('div');
    this.root.className = 'touch-controls';
    this.root.hidden = true;
    this.root.innerHTML = `<div class="touch-look" aria-hidden="true"></div><div class="touch-pad" aria-hidden="true" hidden><span class="touch-knob"></span></div><div class="touch-depth"><button type="button" class="touch-button" data-depth="up" aria-label="Rise">▲</button><button type="button" class="touch-button" data-depth="down" aria-label="Sink">▼</button></div><button type="button" class="touch-button touch-pause" aria-label="Pause">❚❚</button>`;
    host.append(this.root);
    this.pad = this.root.querySelector('.touch-pad')!;
    this.knob = this.root.querySelector('.touch-knob')!;
    const options = { signal: this.abort.signal },
      look = (this.lookLayer =
        this.root.querySelector<HTMLElement>('.touch-look')!);
    look.addEventListener('pointerdown', this.down, options);
    // Moves and lifts are heard on the whole document: a touch's events go to the element it first
    // landed on, so a finger that came down on the pause screen never reaches the look layer.
    document.addEventListener('pointermove', this.move, options);
    document.addEventListener('pointerup', this.up, options);
    document.addEventListener('pointercancel', this.up, options);
    look.addEventListener('lostpointercapture', this.up, options);
    for (const button of this.root.querySelectorAll<HTMLButtonElement>(
      '[data-depth]',
    )) {
      const rise = button.dataset.depth === 'up';
      const hold = (on: boolean) => (event: PointerEvent) => {
        event.preventDefault();
        if (rise) this.rising = on;
        else this.sinking = on;
        button.classList.toggle('is-held', on);
      };
      button.addEventListener('pointerdown', hold(true), options);
      for (const type of ['pointerup', 'pointercancel', 'pointerleave'])
        button.addEventListener(type, hold(false) as EventListener, options);
      // No long-press menu or text selection on a held button.
      button.addEventListener(
        'contextmenu',
        (e) => e.preventDefault(),
        options,
      );
    }
    this.root
      .querySelector('.touch-pause')!
      .addEventListener('click', () => this.apply('pause'), options);
    document.addEventListener(
      'visibilitychange',
      () => {
        if (document.hidden) this.apply('hidden');
      },
      options,
    );
    window.addEventListener('blur', () => this.apply('blur'), options);
    window.addEventListener('pagehide', () => this.apply('pagehide'), options);
    document.addEventListener(
      'keydown',
      (event) => {
        if (this.engaged && event.code === 'Escape') this.apply('escape');
      },
      options,
    );
  }
  get locked(): boolean {
    return this.engaged;
  }
  /** The visible controls, for the prompt chip and onboarding to sit beside. */
  get element(): HTMLElement {
    return this.root;
  }
  private apply(event: TouchLifecycleEvent): void {
    const next = touchTransition(this.engaged, event);
    this.drop();
    if (!next.changed) return;
    this.engaged = next.engaged;
    this.root.hidden = !next.engaged;
    this.onLock(next.engaged);
  }
  engage(): boolean {
    this.apply('engage');
    return true;
  }
  release(): void {
    this.apply('pause');
  }
  private down = (event: PointerEvent): void => {
    if (!this.engaged) return;
    event.preventDefault();
    this.track(event);
  };
  /** Follow a finger: the left part of the screen is the thumb pad, the rest looks. */
  private track(event: PointerEvent): boolean {
    const tracked: Tracked = {
      id: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      lastX: event.clientX,
      lastY: event.clientY,
    };
    // The left part of the screen is the thumb pad (once); everything else, and a second
    // finger on the left, looks.
    const leftSide = event.clientX < window.innerWidth * 0.4;
    if (leftSide && !this.stick) {
      this.stick = tracked;
      this.pad.hidden = false;
      this.pad.style.transform = `translate(${event.clientX}px, ${event.clientY}px)`;
      this.knob.style.transform = '';
    } else if (!this.look) this.look = tracked;
    else return false;
    try {
      this.lookLayer?.setPointerCapture?.(event.pointerId);
    } catch {
      /* The pointer is already gone: its pointerup will not come, but its moves never will either. */
    }
    return true;
  }
  private move = (event: PointerEvent): void => {
    if (!this.engaged) return;
    if (
      this.stick?.id !== event.pointerId &&
      this.look?.id !== event.pointerId &&
      fingerDown(event)
    ) {
      // Never a finger holding ▲ / ▼ or pressing the pause button.
      if ((event.target as Element | null)?.closest?.('.touch-button')) return;
      // A finger that was already down when the controls appeared (or whose pointerdown was
      // missed): adopt it here, so the first gesture is never ignored.
      if (this.track(event)) event.preventDefault();
      return;
    }
    if (this.stick?.id === event.pointerId) {
      this.stick.lastX = event.clientX;
      this.stick.lastY = event.clientY;
      const dx = event.clientX - this.stick.startX,
        dy = event.clientY - this.stick.startY,
        knob = knobOffset(dx, dy);
      stickVector(dx, dy, this.input);
      this.knob.style.transform = `translate(${knob.x}px, ${knob.y}px)`;
    } else if (this.look?.id === event.pointerId) {
      // A drag is a displacement, like the mouse: never scaled by the frame time.
      lookDelta(
        event.clientX - this.look.lastX,
        event.clientY - this.look.lastY,
        this.sensitivity,
        this.invertLook,
        this.delta,
      );
      this.look.lastX = event.clientX;
      this.look.lastY = event.clientY;
      this.targetYaw += this.delta.yaw;
      this.targetPitch = Math.max(
        -PITCH_LIMIT,
        Math.min(PITCH_LIMIT, this.targetPitch + this.delta.pitch),
      );
    }
  };
  private up = (event: PointerEvent): void => {
    if (this.stick?.id === event.pointerId) this.releaseStick();
    else if (this.look?.id === event.pointerId) this.look = null;
  };
  private releaseStick(): void {
    this.stick = null;
    this.input.forward = this.input.right = 0;
    this.pad.hidden = true;
  }
  /**
   * Stop all movement (the application calls this after transitions and world changes). Fingers
   * stay followed: the thumb pad re-centres under the thumb and looking carries on from here, so a
   * finger already on the screen keeps working without being lifted. Depth buttons let go.
   */
  clear(): void {
    this.input.forward = this.input.right = 0;
    if (this.stick) {
      this.stick.startX = this.stick.lastX;
      this.stick.startY = this.stick.lastY;
      this.knob.style.transform = '';
    }
    this.releaseDepth();
    this.settleLook();
  }
  /** Pause: forget every finger and held button (nothing keeps swimming after a pause). */
  private drop(): void {
    this.releaseStick();
    this.look = null;
    this.releaseDepth();
    this.settleLook();
  }
  private releaseDepth(): void {
    this.rising = this.sinking = false;
    this.input.up = 0;
    for (const held of this.root.querySelectorAll('.is-held'))
      held.classList.remove('is-held');
  }
  /** Settle the look where it is now (the application may have just set yaw and pitch). */
  private settleLook(): void {
    this.targetYaw = this.yaw;
    this.targetPitch = this.pitch;
  }
  turn(delta: number): void {
    this.yaw += delta;
    this.targetYaw += delta;
  }
  update(dt: number): void {
    const blend = this.reducedMotion ? 1 : -Math.expm1(-22 * dt);
    this.yaw += (this.targetYaw - this.yaw) * blend;
    this.pitch += (this.targetPitch - this.pitch) * blend;
    this.input.up = depthInput(this.rising, this.sinking);
  }
  dispose(): void {
    this.abort.abort();
    this.drop();
    this.engaged = false;
    this.root.remove();
  }
}
