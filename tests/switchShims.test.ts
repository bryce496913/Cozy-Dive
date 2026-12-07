import { describe, expect, it } from 'vitest';
import { FileLoader, LoadingManager } from 'three';
import { installSwitchShims, readBody } from '../src/platform/switchShims';

const requests: string[] = [];
const fakeFetch = (input: RequestInfo | URL): Promise<Response> => {
  const url = String(input);
  requests.push(url);
  if (url.includes('missing'))
    return Promise.resolve(new Response('nope', { status: 404 }));
  if (url.includes('zero')) {
    // Custom schemes can report status 0 for a good local read.
    const r = new Response('ok');
    Object.defineProperty(r, 'status', { value: 0 });
    Object.defineProperty(r, 'ok', { value: false });
    return Promise.resolve(r);
  }
  return Promise.resolve(new Response(new Uint8Array([1, 2, 3])));
};
// One patch per process, as in the game.
installSwitchShims(fakeFetch);

const load = (
  loader: FileLoader,
  url: string,
): Promise<{ data?: unknown; error?: unknown }> =>
  new Promise((resolve) =>
    loader.load(
      url,
      (data) => resolve({ data }),
      undefined,
      (error) => resolve({ error }),
    ),
  );

describe('Switch FileLoader shim', () => {
  it('is idempotent', () => {
    expect(installSwitchShims(fakeFetch)).toBe(false);
  });
  it('loads an array buffer through plain fetch, with manager bookkeeping', async () => {
    const events: string[] = [];
    const manager = new LoadingManager(
      () => events.push('load'),
      undefined,
      () => events.push('error'),
    );
    const loader = new FileLoader(manager).setResponseType('arraybuffer');
    loader.setPath('assets/');
    const { data } = await load(loader, 'a.glb');
    expect(new Uint8Array(data as ArrayBuffer)).toEqual(
      new Uint8Array([1, 2, 3]),
    );
    expect(requests).toContain('assets/a.glb');
    expect(events).toEqual(['load']);
  });
  it('reports HTTP errors through onError and the manager', async () => {
    const events: string[] = [];
    const manager = new LoadingManager(undefined, undefined, (url) =>
      events.push(`error ${url}`),
    );
    const { error } = await load(new FileLoader(manager), 'missing.bin');
    expect(String(error)).toContain('404');
    expect(events).toEqual(['error missing.bin']);
  });
  it('accepts status 0 (local custom-scheme reads)', async () => {
    const { data } = await load(new FileLoader(), 'zero.txt');
    expect(data).toBe('ok');
  });
  it('shares one request between duplicate concurrent loads', async () => {
    const before = requests.length;
    const loader = new FileLoader().setResponseType('arraybuffer');
    const [a, b] = await Promise.all([
      load(loader, 'dup.bin'),
      load(loader, 'dup.bin'),
    ]);
    expect(requests.length - before).toBe(1);
    expect(a.data).toBe(b.data);
  });
});

describe('readBody', () => {
  it('reads each response type whole', async () => {
    expect(await readBody(new Response('{"a":1}'), 'json', undefined)).toEqual({
      a: 1,
    });
    expect(await readBody(new Response('hi'), '', undefined)).toBe('hi');
    expect(
      (await readBody(new Response('xy'), 'blob', undefined)) instanceof Blob,
    ).toBe(true);
  });
});
