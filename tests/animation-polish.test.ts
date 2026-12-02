import { describe, expect, it } from 'vitest';
import {
  STYLE_TUNING,
  strokePose,
  swimStyle,
  type SwimStyle,
} from '../src/fish/SwimStyle';
import {
  CruiseRoute,
  Cruiser,
  liftRoute,
  sampleLoop,
  type Obstacles,
} from '../src/creatures/cruising';
import { CRUISE_SPECIES } from '../src/config/creatures';
import type { Vec3 } from '../src/config/world';

/** Pass 027: movement-driven swimming animation. */
const peak = (f: (phase: number) => number, steps = 72): number => {
  let m = 0;
  for (let i = 0; i < steps; i++)
    m = Math.max(m, Math.abs(f((i / steps) * Math.PI * 2)));
  return m;
};
const STYLES: SwimStyle[] = [
  'subcarangiform',
  'carangiform',
  'labriform',
  'hoverer',
];

describe('Pass 027 fish stroke', () => {
  it.each(STYLES)(
    '%s: the tail works harder with speed and with acceleration',
    (style) => {
      const tail = (ratio: number, thrust: number) =>
        peak((p) => strokePose(p, ratio, thrust, 0, style, false).tail);
      expect(tail(0, 0)).toBeLessThan(tail(0.5, 0));
      expect(tail(0.5, 0)).toBeLessThan(tail(1, 0));
      // Accelerating strokes harder than steady swimming; a glide eases off.
      expect(tail(0.8, 1)).toBeGreaterThan(tail(0.8, 0));
      expect(tail(0.8, -1)).toBeLessThan(tail(0.8, 0));
    },
  );

  it.each(STYLES)(
    '%s: hovering hands the work to the pectoral fins',
    (style) => {
      const fin = (ratio: number) =>
        peak((p) => strokePose(p, ratio, 0, 0, style, false).pectoral);
      expect(fin(0)).toBeGreaterThan(fin(1));
      // Fins fold back at speed and flare as brakes.
      expect(strokePose(0, 1, 0, 0, style, false).pectoralSpread).toBeLessThan(
        0,
      );
      expect(
        strokePose(0, 0.2, -1, 0, style, false).pectoralSpread,
      ).toBeGreaterThan(0);
    },
  );

  it('gives each locomotion family its own body wave', () => {
    const t = STYLE_TUNING;
    // Jacks and barracuda: stiff body, tail-driven; wrasses and damsels: pectoral rowers.
    expect(t.carangiform.rearAmplitude).toBeLessThan(
      t.subcarangiform.rearAmplitude,
    );
    expect(t.carangiform.tail).toBeGreaterThan(t.labriform.tail);
    expect(t.labriform.pectoralCruise).toBeGreaterThan(
      t.carangiform.pectoralCruise,
    );
    expect(swimStyle('bigeye-trevally')).toBe('carangiform');
    expect(swimStyle('blue-green-chromis')).toBe('labriform');
    expect(swimStyle('royal-gramma')).toBe('hoverer');
    expect(swimStyle('kelp-bass')).toBe('subcarangiform');
  });

  it('turns curve the tail into the turn, and reduced motion halves the stroke', () => {
    const left = strokePose(0, 1, 0, 0.05, 'subcarangiform', false).tail,
      right = strokePose(0, 1, 0, -0.05, 'subcarangiform', false).tail;
    expect(left).toBeGreaterThan(0);
    expect(right).toBeLessThan(0);
    const full = peak((p) => strokePose(p, 1, 0, 0, 'labriform', false).tail),
      calm = peak((p) => strokePose(p, 1, 0, 0, 'labriform', true).tail);
    expect(calm).toBeCloseTo(full / 2, 6);
  });
});

describe('Pass 027 large creature stroke', () => {
  const flat: Obstacles = () => 0;
  const square = (size: number, y: number): Vec3[] => [
    { x: -size, y, z: -size },
    { x: size, y, z: -size },
    { x: size, y, z: size },
    { x: -size, y, z: size },
  ];
  const shark = CRUISE_SPECIES['blacktip-reef-shark'];
  const route = () =>
    new CruiseRoute(liftRoute(sampleLoop(square(15, 4)), flat, 1, 1));
  const place = { start: 0, side: 0, up: 0, phase: 0 };

  it('strokes at its cruise pace on its route, frame-rate independent', () => {
    const slow = new Cruiser(shark, route(), place),
      fast = new Cruiser(shark, route(), place);
    for (let i = 0; i < 30 * 12; i++) slow.update(1 / 30);
    for (let i = 0; i < 120 * 12; i++) fast.update(1 / 120);
    expect(slow.pace).toBeGreaterThan(0.85);
    expect(slow.pace).toBeLessThan(1.15);
    expect(slow.pace).toBeCloseTo(fast.pace, 2);
    expect(slow.effort).toBeCloseTo(fast.effort, 1);
  });
});

describe('Pass 027 thrust follows the real swimming', () => {
  it('rises while fish speed up and falls while they slow, across the whole tank', async () => {
    const { Aquarium } = await import('../src/environment/Aquarium');
    const a = new Aquarium(),
      sim = a.fish.simulation;
    let agree = 0,
      total = 0,
      sum = 0,
      n = 0;
    try {
      for (let i = 0; i < 30 * 30; i++) {
        const before = sim.fish.map((f) => f.lastSpeed);
        sim.advance(1 / 30, true);
        sim.fish.forEach((f, k) => {
          sum += f.thrust;
          n++;
          const d = f.lastSpeed - before[k];
          if (Math.abs(d) > 0.003) {
            total++;
            if (Math.sign(d) === Math.sign(f.thrust)) agree++;
          }
          expect(Number.isFinite(f.thrust)).toBe(true);
          expect(Math.abs(f.thrust)).toBeLessThanOrEqual(1);
        });
      }
      expect(agree / total).toBeGreaterThan(0.8);
      // Over time fish neither always accelerate nor always brake.
      expect(Math.abs(sum / n)).toBeLessThan(0.1);
    } finally {
      a.dispose();
    }
  }, 120_000);
});
