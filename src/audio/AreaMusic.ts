import type { AudioStatus } from './AudioSystem';
import type { Settings } from '../ui/settings';
import { preferPlaybackSession } from './audioSession';
import type { ExperienceMode } from '../ui/Interface';
import type { WaterWorldId } from '../player/passage';
import { unit, volumeGain } from './AudioTuning';

/** Each place has its own backing loop; the office is the city, the waters each their own mood. */
export type MusicArea =
  | 'office'
  | 'tank'
  | 'outer'
  | 'kelp'
  | 'cave'
  | 'wreck'
  | 'ice'
  /** The main menu and both books (field guide, For your tank); never the pause menu. */
  | 'menu';

/**
 * Pass: area music. The loops are rendered offline (tools/audio) as seamless, sample-exact Ogg
 * Vorbis files, all loudness-matched to -20 LUFS so moving between areas never jumps in volume.
 * Each also ships as AAC (`.m4a`) for browsers without Vorbis (see `musicFormats`).
 */
export const MUSIC = {
  files: {
    office: 'office.ogg',
    tank: 'tank.ogg',
    outer: 'outer_reef.ogg',
    kelp: 'kelp_forest.ogg',
    cave: 'cave.ogg',
    wreck: 'shipwreck.ogg',
    ice: 'ice.ogg',
    menu: 'menu.ogg',
  } satisfies Record<MusicArea, string>,
  discovery: 'discovery.ogg',
  /** Music sits under the soundscape: a share of the master volume. */
  level: 0.6,
  /** Same-gain chime, a touch above the music it plays over. */
  discoveryLevel: 0.75,
  /** Time constant (s) of the crossfade between areas (≈ 95% after three of these). */
  crossfade: 1.2,
  /** Time constant (s) for pause/mute fades. */
  fade: 0.25,
  suspendDelay: 900,
  /** How long after asking a browser to play before saying it is holding sound back, ms. */
  blockedDelay: 1500,
} as const;

/** Which loop belongs to where the player is now. */
export function musicArea(
  mode: ExperienceMode,
  world: WaterWorldId,
): MusicArea {
  if (mode === 'office') return 'office';
  return world === 'aquarium' ? 'tank' : world;
}

export interface AreaMusicOptions {
  createContext?: () => AudioContext | undefined;
  /** Fetches a file's bytes; defaults to the bundled `assets/audio/` folder. */
  load?: (file: string) => Promise<ArrayBuffer>;
  /** Whether the browser plays Ogg Vorbis; defaults to asking an audio element. */
  playsOgg?: () => boolean;
  /** Told when sound turns out to be unavailable, or held back by the browser, or plays again. */
  onStatus?: (status: AudioStatus) => void;
}

/**
 * Beta playtest (no music in Safari): every loop also ships as AAC (`.m4a`), for browsers that
 * cannot decode Ogg Vorbis. The file to try first, and the other format to try if decoding fails.
 */
export function musicFormats(
  file: string,
  playsOgg: boolean,
): readonly [string, string] {
  const ogg = file.replace(/\.m4a$/, '.ogg'),
    aac = file.replace(/\.ogg$/, '.m4a');
  return playsOgg ? [ogg, aac] : [aac, ogg];
}
const browserPlaysOgg = (): boolean => {
  try {
    return (
      typeof document !== 'undefined' &&
      document
        .createElement('audio')
        .canPlayType('audio/ogg; codecs="vorbis"') !== ''
    );
  } catch {
    return false;
  }
};

const browserContext = (): AudioContext | undefined =>
  typeof globalThis.AudioContext === 'function'
    ? new AudioContext({ latencyHint: 'playback' })
    : undefined;
const bundled = async (file: string): Promise<ArrayBuffer> => {
  const response = await fetch(
    `${import.meta.env.BASE_URL}assets/audio/${file}`,
  );
  if (!response.ok) throw new Error(`Missing ${file}`);
  return response.arrayBuffer();
};

interface Voice {
  area: MusicArea;
  source: AudioBufferSourceNode;
  gain: GainNode;
}

/**
 * Gesture-unlocked, looping area music with crossfades, plus the discovery chime. Owns its own
 * context and nodes; failure to load or decode only leaves the music silent.
 */
export class AreaMusic {
  private context?: AudioContext;
  private master?: GainNode;
  private readonly buffers = new Map<
    string,
    AudioBuffer | 'loading' | 'failed'
  >();
  private voice?: Voice;
  private readonly fading = new Set<Voice>();
  private area?: MusicArea;
  private enabled = true;
  private volume = 0.3;
  private active = false;
  private visible = true;
  private failed = false;
  private disposed = false;
  private suspendTimer?: ReturnType<typeof setTimeout>;
  private blockedTimer?: ReturnType<typeof setTimeout>;
  private status: AudioStatus = 'ready';
  constructor(private readonly options: AreaMusicOptions = {}) {}

  private get wanted(): boolean {
    return (
      !!this.context &&
      this.active &&
      this.visible &&
      this.enabled &&
      this.volume > 0 &&
      !this.failed &&
      !this.disposed
    );
  }
  /**
   * Beta playtest (Safari): only a hidden page or muted audio suspends the context. Merely not
   * playing yet (Enter is pressed before the mouse is captured) or paused keeps it running,
   * silent: Safari will not resume a suspended context without a fresh click or tap, so the
   * first Enter used to leave the game silent until mute and unmute.
   */
  private get sleeping(): boolean {
    return !this.visible || !this.enabled || this.volume === 0;
  }
  /** Call synchronously from the same Enter/unmute gesture that unlocks the other audio. */
  unlockFromGesture(): void {
    preferPlaybackSession();
    if (this.disposed || this.failed || !this.enabled || this.volume === 0)
      return;
    if (!this.context) {
      try {
        const context = (this.options.createContext ?? browserContext)();
        if (!context) {
          this.fail();
          return;
        }
        this.context = context;
        this.master = context.createGain();
        this.master.gain.value = 0;
        this.master.connect(context.destination);
      } catch {
        this.fail();
        return;
      }
    }
    this.resume();
    this.reconcile();
  }
  configure(settings: Pick<Settings, 'audioEnabled' | 'masterVolume'>): void {
    this.enabled = settings.audioEnabled;
    this.volume = unit(settings.masterVolume);
    this.reconcile();
  }
  setActive(active: boolean): void {
    if (active === this.active) return;
    this.active = active;
    this.reconcile();
  }
  setVisible(visible: boolean): void {
    if (visible === this.visible) return;
    this.visible = visible;
    this.reconcile();
  }
  /** Crossfade to an area's loop (no-op if it is already the one playing). */
  setArea(area: MusicArea): void {
    if (area === this.area) return;
    this.area = area;
    this.reconcile();
  }
  /** The chime for meeting a creature for the first time (only while music can be heard). */
  discovery(): void {
    if (!this.wanted || !this.context || !this.master) return;
    const buffer = this.buffer(MUSIC.discovery);
    if (!buffer) return;
    try {
      const source = this.context.createBufferSource(),
        gain = this.context.createGain();
      source.buffer = buffer;
      gain.gain.value = MUSIC.discoveryLevel;
      source.connect(gain).connect(this.master);
      source.onended = () => {
        source.disconnect();
        gain.disconnect();
      };
      source.start();
    } catch {
      this.fail();
    }
  }
  private resume(): void {
    const context = this.context;
    if (!context) return;
    // A browser that holds sound back leaves the resume pending, or rejects it: either way it is
    // still not running a moment later, and waits for the next gesture.
    this.blockedTimer ??= setTimeout(() => {
      this.blockedTimer = undefined;
      if (this.wanted && this.context?.state !== 'running')
        this.report('blocked');
    }, MUSIC.blockedDelay);
    try {
      void context.resume().then(
        () => {
          if (this.context !== context || context.state !== 'running') return;
          this.clearBlocked();
          this.report('ready');
        },
        () => {},
      );
    } catch {
      /* As above. */
    }
  }
  private clearBlocked(): void {
    if (this.blockedTimer !== undefined) clearTimeout(this.blockedTimer);
    this.blockedTimer = undefined;
  }
  private report(status: AudioStatus): void {
    if (status === this.status || this.disposed) return;
    this.status = status;
    this.options.onStatus?.(status);
  }
  /** Returns the decoded buffer, starting its load (and a later reconcile) if it isn't ready. */
  private buffer(file: string): AudioBuffer | undefined {
    const known = this.buffers.get(file);
    if (known !== undefined)
      return typeof known === 'string' ? undefined : known;
    const context = this.context;
    if (!context) return undefined;
    this.buffers.set(file, 'loading');
    const load = this.options.load ?? bundled,
      [first, second] = musicFormats(
        file,
        (this.options.playsOgg ?? browserPlaysOgg)(),
      ),
      decode = (name: string) =>
        load(name).then((bytes) => context.decodeAudioData(bytes));
    void decode(first)
      .catch(() => decode(second))
      .then(
        (decoded) => {
          if (this.disposed) return;
          this.buffers.set(file, decoded);
          this.reconcile();
        },
        () => this.buffers.set(file, 'failed'),
      );
    return undefined;
  }
  private reconcile(): void {
    const context = this.context,
      master = this.master;
    if (!context || !master || this.disposed) return;
    try {
      const now = context.currentTime;
      if (this.suspendTimer !== undefined) clearTimeout(this.suspendTimer);
      this.suspendTimer = undefined;
      if (!this.wanted) {
        master.gain.setTargetAtTime(0, now, MUSIC.fade);
        if (this.sleeping)
          this.suspendTimer = setTimeout(() => {
            this.suspendTimer = undefined;
            if (!this.wanted && this.sleeping && !this.disposed)
              void context.suspend().catch(() => {});
          }, MUSIC.suspendDelay);
        return;
      }
      if (context.state === 'suspended') this.resume();
      master.gain.setTargetAtTime(
        volumeGain(this.volume) * MUSIC.level,
        now,
        MUSIC.fade,
      );
      if (!this.area || this.voice?.area === this.area) return;
      const buffer = this.buffer(MUSIC.files[this.area]);
      if (!buffer) return;
      this.release(now);
      const source = context.createBufferSource(),
        gain = context.createGain();
      source.buffer = buffer;
      source.loop = true;
      gain.gain.value = 0;
      gain.gain.setTargetAtTime(1, now, MUSIC.crossfade);
      source.connect(gain).connect(master);
      source.start();
      this.voice = { area: this.area, source, gain };
    } catch {
      this.fail();
    }
  }
  /** Fade the playing loop out and stop it once inaudible. */
  private release(now: number): void {
    const old = this.voice;
    this.voice = undefined;
    if (!old) return;
    old.gain.gain.cancelScheduledValues(now);
    old.gain.gain.setTargetAtTime(0, now, MUSIC.crossfade);
    this.fading.add(old);
    old.source.onended = () => {
      this.fading.delete(old);
      old.source.disconnect();
      old.gain.disconnect();
    };
    old.source.stop(now + MUSIC.crossfade * 6);
  }
  private fail(): void {
    this.failed = true;
    this.close();
    this.report('unavailable');
  }
  private close(): void {
    if (this.suspendTimer !== undefined) clearTimeout(this.suspendTimer);
    this.suspendTimer = undefined;
    this.clearBlocked();
    const context = this.context;
    this.context = undefined;
    this.master = undefined;
    this.voice = undefined;
    this.fading.clear();
    if (context && context.state !== 'closed') {
      try {
        void context.close().catch(() => {});
      } catch {
        /* Music failure must not affect the aquarium. */
      }
    }
  }
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.close();
  }
}
