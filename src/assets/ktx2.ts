import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';

/** Basis transcoder support needs only renderer capabilities (WebGL extensions). */
export type Ktx2Renderer = Parameters<KTX2Loader['detectSupport']>[0];
export interface Ktx2Lease {
  readonly loader: KTX2Loader;
  release(): void;
}
const ktx2Shared = new WeakMap<
  Ktx2Renderer,
  { loader: KTX2Loader; refs: number }
>();
/**
 * Pass 018: every asset cache on a renderer shares one KTX2Loader (one transcoder download and
 * one two-worker pool) instead of each starting its own. The last release disposes it.
 */
export function leaseKtx2(renderer: Ktx2Renderer): Ktx2Lease {
  let shared = ktx2Shared.get(renderer);
  if (!shared) {
    // Local Basis transcoder (public/assets/basis): picks ASTC / BC7 / ETC2 / BC1-3 per device.
    const loader = new KTX2Loader()
      .setTranscoderPath(`${import.meta.env.BASE_URL}assets/basis/`)
      .setWorkerLimit(2)
      .detectSupport(renderer);
    shared = { loader, refs: 0 };
    ktx2Shared.set(renderer, shared);
  }
  const entry = shared;
  entry.refs++;
  let released = false;
  return {
    loader: entry.loader,
    release() {
      if (released) return;
      released = true;
      if (--entry.refs > 0) return;
      entry.loader.dispose();
      if (ktx2Shared.get(renderer) === entry) ktx2Shared.delete(renderer);
    },
  };
}
