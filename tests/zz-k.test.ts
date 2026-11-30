import { it } from 'vitest';
import { writeFileSync } from 'node:fs';
import { KelpEnvironment } from '../src/environment/kelp/KelpEnvironment';
import { KelpStalks } from '../src/environment/kelp/KelpStalks';
import { attachKelpGrowth } from '../src/environment/EnvironmentGrowth';
it('k', () => {
  const env = new KelpEnvironment();
  const stalks = new KelpStalks([...env.boulders, ...env.wallRocks]);
  const a = attachKelpGrowth(env.root, stalks.root);
  writeFileSync(
    '/tmp/claude-0/-home-user-Cozy-Dive/e2c324fb-717c-58c5-8a94-b97cbca28e71/scratchpad/audit/k.txt',
    JSON.stringify({
      ms: Math.round(a.ms),
      ev: a.report.evaluated,
      acc: a.report.accepted,
      skip: a.report.skipped,
      cand: a.report.candidates,
      reasons: a.report.reasons,
      creasons: a.report.candidateReasons,
      narrow: a.index.narrowChecks,
    }),
  );
}, 600000);
