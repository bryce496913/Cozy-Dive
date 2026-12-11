import { createHarness } from './harness';
import { versioned } from '../../src/config/release';

/**
 * Stage 3P: the loading path under the models, one layer at a time, each with
 * a timeout, so a hang names its layer. Runs without the fetch shim's help:
 * every step calls the platform API directly.
 */
const h = createHarness('Stage 3P — Loading probe');
const BASE = import.meta.env.BASE_URL;
const GLB = `${BASE}assets/models/creatures/sea-turtle.glb`;
const STEP_TIMEOUT_MS = 15000;

function timed<T>(promise: Promise<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error(`TIMEOUT ${STEP_TIMEOUT_MS / 1000} s`)),
      STEP_TIMEOUT_MS,
    );
    promise.then(
      (v) => {
        clearTimeout(timer);
        resolve(v);
      },
      (e: unknown) => {
        clearTimeout(timer);
        reject(e instanceof Error ? e : new Error(String(e)));
      },
    );
  });
}

async function step(name: string, run: () => Promise<string>): Promise<void> {
  const begun = performance.now();
  try {
    const detail = await timed(run());
    h.pass(`${name} (${(performance.now() - begun).toFixed(0)} ms) ${detail}`);
  } catch (error) {
    h.fail(name, error);
  }
}

async function main(): Promise<void> {
  h.log(`location: ${location.href}`);
  h.log(`AbortSignal.any: ${typeof AbortSignal.any}`);
  h.log(`ReadableStream: ${typeof ReadableStream}`);
  await step('fetch GLB → arrayBuffer', async () => {
    const r = await fetch(GLB);
    return `status ${r.status}, ${(await r.arrayBuffer()).byteLength} bytes`;
  });
  await step('fetch versioned GLB URL (with ?query)', async () => {
    const r = await fetch(versioned(GLB));
    return `${versioned(GLB)} status ${r.status}, ${(await r.arrayBuffer()).byteLength} bytes`;
  });
  await step('fetch GLB → body stream reader', async () => {
    const r = await fetch(GLB);
    if (!r.body) return 'no body stream (three would skip streaming)';
    const reader = r.body.getReader();
    let total = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
    }
    return `${total} bytes streamed`;
  });
  await step('fetch(new Request(…three options…))', async () => {
    const controller = new AbortController();
    const signal =
      typeof AbortSignal.any === 'function'
        ? AbortSignal.any([controller.signal])
        : controller.signal;
    const req = new Request(GLB, {
      headers: new Headers({}),
      credentials: 'same-origin',
      cache: 'default',
      signal,
    });
    const r = await fetch(req);
    return `status ${r.status}, ${(await r.arrayBuffer()).byteLength} bytes`;
  });
  await step('fetch Draco decoder (js + wasm)', async () => {
    const js = await (
      await fetch(`${BASE}assets/draco/draco_wasm_wrapper.js`)
    ).text();
    const wasm = await (
      await fetch(`${BASE}assets/draco/draco_decoder.wasm`)
    ).arrayBuffer();
    return `js ${js.length} chars, wasm ${wasm.byteLength} bytes`;
  });
  await step('fetch Basis transcoder (js + wasm)', async () => {
    const js = await (
      await fetch(`${BASE}assets/basis/basis_transcoder.js`)
    ).text();
    const wasm = await (
      await fetch(`${BASE}assets/basis/basis_transcoder.wasm`)
    ).arrayBuffer();
    return `js ${js.length} chars, wasm ${wasm.byteLength} bytes`;
  });
  await step('WebAssembly.compile(draco wasm)', async () => {
    const wasm = await (
      await fetch(`${BASE}assets/draco/draco_decoder.wasm`)
    ).arrayBuffer();
    const module = await WebAssembly.compile(wasm);
    return `${WebAssembly.Module.exports(module).length} exports`;
  });
  await step('Blob-URL Worker round trip (as three decoders use)', () => {
    const url = URL.createObjectURL(
      new Blob(['onmessage = (e) => postMessage(e.data * 2);'], {
        type: 'application/javascript',
      }),
    );
    const worker = new Worker(url);
    return new Promise<string>((resolve, reject) => {
      worker.onmessage = (e: MessageEvent<number>) => {
        worker.terminate();
        resolve(`21 → ${e.data}`);
      };
      worker.onerror = (e) => reject(new Error(e.message || 'worker error'));
      worker.postMessage(21);
    });
  });
  await step('Worker with transferred ArrayBuffer', () => {
    const url = URL.createObjectURL(
      new Blob(['onmessage = (e) => postMessage(new Uint8Array(e.data)[3]);'], {
        type: 'application/javascript',
      }),
    );
    const worker = new Worker(url);
    return new Promise<string>((resolve, reject) => {
      worker.onmessage = (e: MessageEvent<number>) => {
        worker.terminate();
        resolve(`byte[3] = ${e.data}`);
      };
      worker.onerror = (e) => reject(new Error(e.message || 'worker error'));
      const buffer = new Uint8Array([1, 2, 3, 4]).buffer;
      worker.postMessage(buffer, [buffer]);
    });
  });
  h.log('probe finished');
}
void main();
