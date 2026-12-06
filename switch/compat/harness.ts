import { probeCapabilities } from '../../src/platform/capabilities';

/** Tiny shared harness for the progressive compatibility pages. */
export interface Harness {
  log(line: string): void;
  pass(line: string): void;
  fail(line: string, error?: unknown): void;
}

export function createHarness(title: string): Harness {
  document.title = `Cozy Diver NX compat — ${title}`;
  const panel = document.createElement('pre');
  panel.id = 'log';
  document.body.append(panel);
  const write = (line: string): void => {
    // No console.* here: Brewser's docs note console output can switch a
    // canvas into text-render mode. The on-screen log is the record.
    panel.textContent += `${line}\n`;
  };
  window.addEventListener('error', (e) => write(`FAIL uncaught: ${e.message}`));
  window.addEventListener('unhandledrejection', (e) =>
    write(`FAIL unhandled rejection: ${String(e.reason)}`),
  );
  write(`${title}`);
  return {
    log: write,
    pass: (line) => write(`PASS ${line}`),
    fail: (line, error) =>
      write(
        `FAIL ${line}${error ? `: ${error instanceof Error ? error.message : String(error)}` : ''}`,
      ),
  };
}

export function reportCapabilities(h: Harness): void {
  const report = probeCapabilities(
    window as unknown as Record<string, unknown>,
    () => document.createElement('canvas'),
  );
  for (const [key, value] of Object.entries(report))
    h.log(`  ${key}: ${String(value)}`);
}
