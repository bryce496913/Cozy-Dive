import { performance } from 'node:perf_hooks';
import { IceEnvironment } from '../src/environment/ice/IceEnvironment';
import {
  IceGarden,
  featherStarGeometry,
  softCoralGeometry,
  spongeGeometry,
} from '../src/environment/ice/IceGarden';
import { IceExtras } from '../src/environment/ice/IceExtras';
import {
  anemoneColumn,
  anemoneCrown,
} from '../src/environment/kelp/KelpDressing';
import { seaStarShape } from '../src/environment/kelp/KelpShapes';
import { outerReefLayout } from '../src/environment/outer/OuterReefLayout';
import { WreckEnvironment } from '../src/environment/wreck/WreckEnvironment';
import { ShipwreckModel } from '../src/environment/wreck/ShipwreckModel';

interface Disposable {
  dispose(): void;
}

export const samples: Record<string, number> = {};
function measure<T>(
  name: string,
  make: () => T,
  dispose?: (value: T) => void,
): T {
  const started = performance.now();
  const value = make();
  samples[name] = +(performance.now() - started).toFixed(2);
  dispose?.(value);
  return value;
}

for (const [name, make] of [
  ['ice.spongeGeometry', spongeGeometry],
  ['ice.softCoralGeometry', softCoralGeometry],
  ['ice.anemoneColumn', anemoneColumn],
  ['ice.anemoneCrown', anemoneCrown],
  ['ice.seaStarShape', seaStarShape],
  ['ice.featherStarGeometry', featherStarGeometry],
] as const)
  measure(name, make, (geometry) => geometry.dispose());

const ice = measure('ice.environment', () => new IceEnvironment());
measure(
  'ice.garden',
  () => new IceGarden(ice.stones),
  (garden) => garden.dispose(),
);
measure(
  'ice.extras',
  () => new IceExtras(ice.stones),
  (extras) => extras.dispose(),
);
ice.dispose();
measure(
  'ice.environment.warm',
  () => new IceEnvironment(),
  (environment) => environment.dispose(),
);

measure('outer.layout', outerReefLayout);
measure(
  'wreck.ship',
  () =>
    new ShipwreckModel(5101, (name, milliseconds) => {
      samples[`wreck.ship.${name}`] = +milliseconds.toFixed(2);
    }),
  (ship) => ship.dispose(),
);
const batchedStarted = performance.now(),
  batchedParts: number[] = [],
  batchedShip = await ShipwreckModel.build(
    () => Promise.resolve(),
    () => true,
    5101,
    (_name, milliseconds) => batchedParts.push(milliseconds),
  );
samples['wreck.ship.batchedTotal'] = +(
  performance.now() - batchedStarted
).toFixed(2);
samples['wreck.ship.longestBatch'] = +Math.max(0, ...batchedParts).toFixed(2);
batchedShip?.dispose();
measure(
  'wreck.environment',
  () => new WreckEnvironment(),
  (environment: Disposable) => environment.dispose(),
);

if (process.env.COZY_PROFILE === '1')
  console.log(JSON.stringify(samples, null, 2));
