import { describe, expect, it, vi } from 'vitest';
import {
  PHONE_SHORT_SIDE,
  isPhone,
  needsRotate,
  requestLandscape,
} from '../src/ui/phoneOrientation';

describe('phones are played sideways', () => {
  it('treats a touch-only screen with a short side under 500 px as a phone', () => {
    expect(isPhone(true, 402, 874)).toBe(true);
    expect(isPhone(true, 874, 402)).toBe(true);
    expect(isPhone(true, 834, 1194)).toBe(false); // iPad Pro 11
    expect(isPhone(true, PHONE_SHORT_SIDE, 900)).toBe(false);
    expect(isPhone(false, 402, 874)).toBe(false); // a narrow desktop window
  });
  it('asks only a phone in portrait to turn', () => {
    expect(needsRotate(true, 402, 874)).toBe(true);
    expect(needsRotate(true, 874, 402)).toBe(false);
    expect(needsRotate(true, 834, 1194)).toBe(false); // tablets play either way
    expect(needsRotate(false, 402, 874)).toBe(false);
  });
});

describe('landscape lock (Android full screen)', () => {
  it('goes full screen, then locks to landscape', async () => {
    const order: string[] = [];
    const ok = await requestLandscape({
      requestFullscreen: async (o) => {
        order.push(`fullscreen:${o?.navigationUI}`);
      },
      lock: async (o) => {
        order.push(`lock:${o}`);
      },
    });
    expect(ok).toBe(true);
    expect(order).toEqual(['fullscreen:hide', 'lock:landscape']);
  });
  it('does nothing where either is missing (iPhone)', async () => {
    const fullscreen = vi.fn(async () => {});
    expect(await requestLandscape({ requestFullscreen: fullscreen })).toBe(
      false,
    );
    expect(fullscreen).not.toHaveBeenCalled();
    expect(await requestLandscape({})).toBe(false);
  });
  it('is quiet when the browser refuses', async () => {
    expect(
      await requestLandscape({
        requestFullscreen: async () => {
          throw new Error('denied');
        },
        lock: async () => {},
      }),
    ).toBe(false);
    expect(
      await requestLandscape({
        requestFullscreen: async () => {},
        lock: async () => {
          throw new Error('not supported');
        },
      }),
    ).toBe(false);
  });
});
