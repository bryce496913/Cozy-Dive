import { REVISION } from 'three';
import { createHarness, reportCapabilities } from './harness';
import { missingRequirements, probeCapabilities } from './runtimeReport';

const h = createHarness('Stage 1 — Runtime boot');
h.pass('JavaScript module executed');
h.log(
  `application: Cozy Diver ${__COZY_VERSION__} (NX-001 compat), three r${REVISION}`,
);
h.log(`platform flag: ${import.meta.env.VITE_PLATFORM ?? 'browser'}`);
h.log(`userAgent (informational only): ${navigator.userAgent}`);
h.log(`Switch global present: ${'Switch' in globalThis}`);
reportCapabilities(h);
const missing = missingRequirements(
  probeCapabilities(window as unknown as Record<string, unknown>, () =>
    document.createElement('canvas'),
  ),
);
if (missing.length) h.fail(`game requirements missing: ${missing.join(', ')}`);
else h.pass('all hard requirements present');
void Promise.resolve().then(() => h.pass('promises/microtasks'));
requestAnimationFrame((t) =>
  h.pass(`requestAnimationFrame fired (t=${t.toFixed(1)})`),
);
