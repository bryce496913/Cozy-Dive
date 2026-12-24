import { describe, expect, it } from 'vitest';
import {
  ENCOUNTERS,
  VISIT_LUCK,
  type EncounterOdds,
  type VisitLuck,
} from '../src/config/encounters';
import { discoveryHint } from '../src/collection/hints';
import { collectionEntry } from '../src/collection/registry';
import { VisitRoll, chanceOn } from '../src/creatures/visitRoll';
import { RareCruise, GullDive } from '../src/creatures/kelpEncounters';
import { CleaningEncounter, RarePass } from '../src/creatures/reefEncounters';
import { BarracudaVisit } from '../src/creatures/barracuda';
import { createPose } from '../src/environment/outer/PosedFish';
import { DolphinPod } from '../src/environment/wreck/DolphinPod';
import {
  TigerPass,
  WRECK_EXTRA_TUNING,
} from '../src/environment/wreck/WreckExtras';
import { everyone, nobody, rollOf } from './fixtures/visitRolls';

const all: [string, EncounterOdds][] = Object.values(ENCOUNTERS).flatMap((a) =>
  Object.entries(a),
);
const N = 4000;
/** The share of visits of this luck (or any) on which an animal of these odds comes. */
const share = (odds: EncounterOdds, luck?: VisitLuck) => {
  let n = 0;
  for (let i = 0; i < N; i++) if (rollOf(i, luck).first(odds) < Infinity) n++;
  return n / N;
};

describe('a visit is drawn as the swimmer enters', () => {
  it('is quiet, usual or lively, in the shares set', () => {
    const seen = { quiet: 0, usual: 0, lively: 0 };
    for (let i = 0; i < N; i++) seen[rollOf(i).luck]++;
    let sum = 0;
    for (const luck of Object.keys(VISIT_LUCK) as VisitLuck[]) {
      expect(seen[luck] / N).toBeCloseTo(VISIT_LUCK[luck].share, 1);
      sum += VISIT_LUCK[luck].share;
    }
    expect(sum).toBeCloseTo(1, 9);
  });
  it('gives every animal very little chance on a quiet visit and a much better one on a lively', () => {
    for (const [id, odds] of all) {
      const quiet = share(odds, 'quiet'),
        usual = share(odds, 'usual'),
        lively = share(odds, 'lively');
      expect(quiet, id).toBeCloseTo(chanceOn(odds.chance, 'quiet'), 1);
      expect(usual, id).toBeCloseTo(odds.chance, 1);
      expect(lively, id).toBeCloseTo(chanceOn(odds.chance, 'lively'), 1);
      expect(quiet, id).toBeGreaterThan(0);
      expect(quiet, id).toBeLessThan(0.17);
      expect(lively, id).toBeGreaterThan(usual * 1.5);
      expect(lively, id).toBeLessThan(0.95);
    }
  });
  it('brings those who come at no fixed time, sooner more often than later', () => {
    for (const [id, odds] of all) {
      const times: number[] = [];
      for (let i = 0; i < N; i++) {
        const t = rollOf(i, 'lively').first(odds);
        if (t < Infinity) times.push(t);
      }
      const [lo, hi] = odds.first;
      expect(Math.min(...times), id).toBeGreaterThanOrEqual(lo);
      expect(Math.max(...times), id).toBeLessThanOrEqual(hi);
      const early = times.filter((t) => t < lo + (hi - lo) / 4).length;
      expect(early / times.length, id).toBeCloseTo(0.5, 1);
    }
  });
  it('is not the same every time the game is opened', () => {
    const sure = { ...ENCOUNTERS.outerReef['manta-ray'], chance: 1 };
    const times = Array.from({ length: 20 }, () =>
      new VisitRoll(undefined, 'lively').first(sure),
    );
    expect(new Set(times).size).toBeGreaterThan(15);
  });
});

describe('waiting does not bring an animal that was not drawn', () => {
  const eye = { x: 0, y: 6, z: -30 },
    player = { position: eye, velocity: { x: 0, y: 0, z: 0 }, active: true },
    limits = {
      ground: () => 0,
      surface: 22,
      minX: -21,
      maxX: 21,
      minZ: -57,
      maxZ: -11,
    };
  const cases = {
    barracuda: () => {
      const v = new BarracudaVisit();
      return { v, step: () => v.update(0.1), here: () => v.present };
    },
    sunfish: () => {
      const v = new CleaningEncounter(createPose);
      return { v, step: () => v.update(0.1), here: () => v.state !== 'idle' };
    },
    'great white': () => {
      const v = new RarePass(createPose());
      return { v, step: () => v.update(0.1), here: () => v.passing };
    },
    'sea bass': () => {
      const v = new RareCruise(createPose(), limits);
      return { v, step: () => v.update(0.1, player), here: () => v.present };
    },
    gull: () => {
      const v = new GullDive(createPose(), limits);
      return { v, step: () => v.update(0.1, player), here: () => v.present };
    },
    dolphins: () => {
      const v = new DolphinPod();
      return {
        v,
        step: () => v.update(0.1, false, eye),
        here: () => v.present,
      };
    },
    'tiger shark': () => {
      const v = new TigerPass();
      return { v, step: () => v.update(0.1, eye), here: () => v.passing };
    },
  };
  for (const [name, make] of Object.entries(cases))
    it(`${name}: absent for an hour when not drawn; comes once and goes when it is`, () => {
      const { v, step, here } = make();
      v.arrive(nobody());
      for (let i = 0; i < 36000; i++) {
        step();
        if (here()) break;
      }
      expect(here()).toBe(false);
      v.arrive(everyone(5));
      let came = 0,
        was = false;
      for (let i = 0; i < 12000; i++) {
        step();
        if (here() && !was) came++;
        was = here();
      }
      expect(came).toBe(1);
      expect(here()).toBe(false);
      // Entering again while it is there starts over, away.
      v.arrive(everyone(5));
      for (let i = 0; i < 3000 && !here(); i++) step();
      expect(here()).toBe(true);
      v.arrive(nobody());
      expect(here()).toBe(false);
    });
  it('the tiger shark comes and goes out of sight, wherever the diver is', () => {
    for (const [x, z] of [
      [0, -8],
      [0, -58],
      [18, -33],
      [-18, -20],
      [0, -33],
    ]) {
      const at = { x, y: 6, z },
        t = new TigerPass(),
        away = () =>
          Math.hypot(
            t.position.x - at.x,
            t.position.y - at.y,
            t.position.z - at.z,
          );
      t.begin(at);
      expect(away()).toBeGreaterThan(WRECK_EXTRA_TUNING.patrol.hidden);
      let steps = 0;
      while (t.passing && steps++ < 4000) t.update(0.1, at);
      expect(t.passing).toBe(false);
      expect(away()).toBeGreaterThan(WRECK_EXTRA_TUNING.patrol.hidden - 0.5);
    }
  });
});

it('the album says which animals are not there on every dive', () => {
  for (const id of [
    'manta-ray',
    'tiger-shark',
    'colossal-squid',
    'killer-whale',
  ])
    expect(discoveryHint(collectionEntry(`species:${id}`)!)).toContain(
      'not there on every dive',
    );
  expect(discoveryHint(collectionEntry('species:mimic-octopus')!)).toContain(
    'be patient',
  );
});
