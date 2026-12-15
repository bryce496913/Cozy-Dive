import { describe, expect, it } from 'vitest';
import { MainThreadWorker } from '../src/platform/mainThreadWorker';

const reply = (worker: MainThreadWorker, data: unknown): Promise<unknown> =>
  new Promise((resolve) => {
    worker.onmessage = (e) => resolve(e.data);
    worker.postMessage(data);
  });

describe('MainThreadWorker (Switch: Blob-URL workers never answer in Brewser)', () => {
  it('runs a script that assigns bare onmessage and calls bare postMessage', async () => {
    const worker = new MainThreadWorker(
      Promise.resolve('onmessage = (e) => postMessage(e.data * 2);'),
    );
    expect(await reply(worker, 21)).toBe(42);
  });

  it('supports self.addEventListener / self.postMessage (KTX2Loader style)', async () => {
    const worker = new MainThreadWorker(
      Promise.resolve(
        "self.addEventListener('message', (e) => self.postMessage(new Uint8Array(e.data)[3]));",
      ),
    );
    const buffer = new Uint8Array([1, 2, 3, 4]).buffer;
    expect(await reply(worker, buffer)).toBe(4);
  });

  it('keeps worker globals out of the page', async () => {
    const worker = new MainThreadWorker(
      Promise.resolve(
        'var leaked = 1; onmessage = () => postMessage(typeof leaked);',
      ),
    );
    expect(await reply(worker, 0)).toBe('number');
    expect('leaked' in globalThis).toBe(false);
  });

  it('reports script errors through onerror and stops after terminate', async () => {
    const worker = new MainThreadWorker(
      Promise.resolve('throw new Error("boom");'),
    );
    const message = await new Promise((resolve) => {
      worker.onerror = (e) => resolve(e.message);
    });
    expect(message).toBe('boom');
    const quiet = new MainThreadWorker(
      Promise.resolve('onmessage = () => postMessage(1);'),
    );
    let got = false;
    quiet.onmessage = () => {
      got = true;
    };
    quiet.terminate();
    quiet.postMessage(0);
    await new Promise((r) => setTimeout(r, 20));
    expect(got).toBe(false);
  });
});

describe('MainThreadWorker self', () => {
  it('resolves page globals through self (DRACOLoader uses self[typeName])', async () => {
    const worker = new MainThreadWorker(
      Promise.resolve(
        'onmessage = (e) => postMessage(self[e.data].BYTES_PER_ELEMENT);',
      ),
    );
    expect(await reply(worker, 'Float32Array')).toBe(4);
  });
});

describe('MainThreadWorker messages', () => {
  it('copies each message like a real Worker (shared config objects stay separate)', async () => {
    const source = Promise.resolve(
      'onmessage = (e) => { e.data.tag = Math.random(); postMessage(e.data.tag); };',
    );
    const config = { tag: 0 };
    const a = new MainThreadWorker(source);
    const b = new MainThreadWorker(source);
    const [ta, tb] = await Promise.all([reply(a, config), reply(b, config)]);
    expect(ta).not.toBe(tb);
    expect(config.tag).toBe(0);
  });

  it('moves transferred buffers instead of copying them', async () => {
    const worker = new MainThreadWorker(
      Promise.resolve('onmessage = (e) => postMessage(e.data.byteLength);'),
    );
    const buffer = new ArrayBuffer(8);
    const got = new Promise((resolve) => {
      worker.onmessage = (e) => resolve(e.data);
    });
    worker.postMessage(buffer, [buffer]);
    expect(buffer.byteLength).toBe(0);
    expect(await got).toBe(8);
  });
});
