import { probeCapabilities } from './runtimeReport';
import { installSwitchShims } from '../../src/platform/switchShims';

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
  // As in the game's Switch build; `?shim=0` tests three's unpatched loader.
  if (new URLSearchParams(location.search).get('shim') !== '0') {
    installSwitchShims();
    write('fetch shim: on (?shim=0 to test without)');
  } else write('fetch shim: OFF');
  return {
    log: write,
    pass: (line) => write(`PASS ${line}`),
    fail: (line, error) =>
      write(`FAIL ${line}${error ? `: ${describeError(error)}` : ''}`),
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

/** Error, ErrorEvent-like ({ message, error }) or anything else, as one line. */
export function describeError(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (error && typeof error === 'object') {
    const { message, error: inner } = error as {
      message?: unknown;
      error?: unknown;
    };
    if (inner instanceof Error) return inner.message;
    if (typeof message === 'string' && message) return message;
    try {
      return JSON.stringify(error);
    } catch {
      return Object.prototype.toString.call(error);
    }
  }
  return String(error);
}
