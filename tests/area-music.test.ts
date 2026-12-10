import { describe, expect, it } from 'vitest';
import { AreaMusic, MUSIC, musicArea } from '../src/audio/AreaMusic';

class FakeParam {
  value = 0;
  target = 0;
  setTargetAtTime(v: number): void {
    this.target = v;
  }
  cancelScheduledValues(): void {}
}
class FakeNode {
  gain = new FakeParam();
  connect<T>(n: T): T {
    return n;
  }
  disconnect(): void {}
}
class FakeSource extends FakeNode {
  buffer: unknown = null;
  loop = false;
  started = false;
  stopped = false;
  onended: (() => void) | null = null;
  start(): void {
    this.started = true;
  }
  stop(): void {
    this.stopped = true;
  }
}
function fakeContext() {
  const sources: FakeSource[] = [];
  const ctx = {
    state: 'running',
    currentTime: 0,
    destination: {},
    createGain: () => new FakeNode(),
    createBufferSource: () => {
      const s = new FakeSource();
      sources.push(s);
      return s;
    },
    decodeAudioData: (b: ArrayBuffer) =>
      Promise.resolve({ bytes: b.byteLength }),
    resume: () => Promise.resolve(),
    suspend: () => Promise.resolve(),
    close: () => Promise.resolve(),
  };
  return { ctx, sources };
}
const flush = () => new Promise((r) => setTimeout(r, 0));

describe('area music', () => {
  it('maps each place to its own loop', () => {
    expect(MUSIC.files.menu).toBe('menu.ogg');
    expect(musicArea('office', 'kelp')).toBe('office');
    expect(musicArea('aquarium', 'aquarium')).toBe('tank');
    for (const w of ['outer', 'kelp', 'cave', 'ice', 'wreck'] as const)
      expect(musicArea('aquarium', w)).toBe(w);
    expect(new Set(Object.values(MUSIC.files)).size).toBe(8);
  });
  it('loops the area track and crossfades when the area changes', async () => {
    const { ctx, sources } = fakeContext();
    const loaded: string[] = [];
    const music = new AreaMusic({
      createContext: () => ctx as unknown as AudioContext,
      load: (f) => {
        loaded.push(f);
        return Promise.resolve(new ArrayBuffer(4));
      },
    });
    music.setArea('tank');
    music.setActive(true);
    music.unlockFromGesture();
    await flush();
    expect(loaded).toEqual(['tank.ogg']);
    expect(sources).toHaveLength(1);
    expect(sources[0].loop).toBe(true);
    expect(sources[0].gain.target).toBe(0);
    music.setArea('outer');
    await flush();
    expect(sources).toHaveLength(2);
    expect(sources[0].stopped).toBe(true);
    music.discovery();
    await flush();
    music.discovery();
    expect(loaded).toContain('discovery.ogg');
    expect(sources.some((s) => !s.loop && s.started)).toBe(true);
    music.dispose();
  });
  it('stays silent while muted and never starts without a gesture', async () => {
    const { ctx, sources } = fakeContext();
    const music = new AreaMusic({
      createContext: () => ctx as unknown as AudioContext,
      load: () => Promise.resolve(new ArrayBuffer(4)),
    });
    music.setArea('ice');
    music.setActive(true);
    await flush();
    expect(sources).toHaveLength(0);
    music.configure({ audioEnabled: false, masterVolume: 0.5 });
    music.unlockFromGesture();
    await flush();
    expect(sources).toHaveLength(0);
  });
});
