import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import {
  AreaMusic,
  MUSIC,
  musicArea,
  musicFormats,
} from '../src/audio/AreaMusic';
import { preferPlaybackSession } from '../src/audio/audioSession';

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
      playsOgg: () => true,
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
  it('plays AAC where Ogg Vorbis is not supported, and tries the other format on failure', async () => {
    expect(musicFormats('tank.ogg', true)).toEqual(['tank.ogg', 'tank.m4a']);
    expect(musicFormats('tank.ogg', false)).toEqual(['tank.m4a', 'tank.ogg']);
    // A browser that claims Vorbis but cannot decode it still gets the music.
    const { ctx, sources } = fakeContext();
    const loaded: string[] = [];
    ctx.decodeAudioData = (b: ArrayBuffer) =>
      b.byteLength === 4
        ? Promise.reject(new Error('cannot decode'))
        : Promise.resolve({ bytes: b.byteLength });
    const music = new AreaMusic({
      createContext: () => ctx as unknown as AudioContext,
      load: (f) => {
        loaded.push(f);
        return Promise.resolve(new ArrayBuffer(f.endsWith('.ogg') ? 4 : 8));
      },
      playsOgg: () => true,
    });
    music.setArea('kelp');
    music.setActive(true);
    music.unlockFromGesture();
    await flush();
    await flush();
    expect(loaded).toEqual(['kelp_forest.ogg', 'kelp_forest.m4a']);
    expect(sources).toHaveLength(1);
    music.dispose();
  });
  it('asks iOS for a playback audio session, so the silent switch does not mute it', () => {
    const nav = { audioSession: { type: 'auto' } };
    preferPlaybackSession(nav);
    expect(nav.audioSession.type).toBe('playback');
    expect(() => preferPlaybackSession({})).not.toThrow();
    expect(() => preferPlaybackSession(undefined)).not.toThrow();
  });
  it('ships every track as both Ogg Vorbis and AAC', () => {
    const dir = path.join(__dirname, '../public/assets/audio');
    for (const file of [...Object.values(MUSIC.files), MUSIC.discovery])
      for (const name of musicFormats(file, true))
        expect(fs.existsSync(path.join(dir, name)), name).toBe(true);
  });
});

describe('telling the player about sound', () => {
  const status = (createContext: () => AudioContext | undefined) => {
    const told: string[] = [],
      music = new AreaMusic({
        createContext,
        load: () => Promise.resolve(new ArrayBuffer(1)),
        onStatus: (s) => told.push(s),
      });
    music.setArea('menu');
    music.setActive(true);
    return { told, music };
  };
  it('says once that sound is unavailable, with no context or a broken one', () => {
    for (const create of [
      () => undefined,
      () => {
        throw new Error('no audio');
      },
    ]) {
      const { told, music } = status(create);
      expect(told).toEqual([]);
      music.unlockFromGesture();
      music.unlockFromGesture();
      expect(told).toEqual(['unavailable']);
    }
  });
  it('says when the browser holds sound back, and when it plays again', async () => {
    vi.useFakeTimers();
    try {
      const { ctx } = fakeContext();
      ctx.state = 'suspended';
      ctx.resume = () => new Promise<void>(() => {});
      const { told, music } = status(() => ctx as unknown as AudioContext);
      music.unlockFromGesture();
      expect(told).toEqual([]);
      await vi.advanceTimersByTimeAsync(MUSIC.blockedDelay);
      expect(told).toEqual(['blocked']);
      ctx.resume = () => {
        ctx.state = 'running';
        return Promise.resolve();
      };
      music.unlockFromGesture();
      await vi.advanceTimersByTimeAsync(MUSIC.blockedDelay * 2);
      expect(told).toEqual(['blocked', 'ready']);
    } finally {
      vi.useRealTimers();
    }
  });
  it('says nothing when sound just works, or once disposed', async () => {
    vi.useFakeTimers();
    try {
      const { ctx } = fakeContext();
      const { told, music } = status(() => ctx as unknown as AudioContext);
      music.unlockFromGesture();
      await vi.advanceTimersByTimeAsync(MUSIC.blockedDelay * 2);
      ctx.state = 'suspended';
      ctx.resume = () => new Promise<void>(() => {});
      music.unlockFromGesture();
      music.dispose();
      await vi.advanceTimersByTimeAsync(MUSIC.blockedDelay * 2);
      expect(told).toEqual([]);
    } finally {
      vi.useRealTimers();
    }
  });
});
