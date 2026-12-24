import { lightAnimalModel } from '../rendering/atmosphere/AnimalLight';
import {
  finishLargeCreature,
  finishMiniatures,
} from '../creatures/lowPoly/CreatureArt';
import { rebuildAnchoredFish } from '../fish/lowPoly/anchored';
import { CORE_FISH, CORE_FISH_IDS } from '../fish/lowPoly/designs';
import { coreFishAsset } from '../fish/lowPoly/model';
import { LARGE_CREATURE_IDS } from '../creatures/lowPoly/designs';
import { BLENDER_LARGE_CREATURES } from '../creatures/lowPoly/blenderAuthored';
import { largeCreatureAsset } from '../creatures/lowPoly/model';
import * as THREE from 'three';
import { versioned } from '../config/release';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { ASSET_REGISTRY, type AssetId } from './AssetRegistry';
import {
  disposeAsset,
  validateAsset,
  type LoadedAsset,
} from './AssetValidation';
export interface AssetLease {
  readonly model: THREE.Object3D;
  readonly animations: readonly THREE.AnimationClip[];
  release(): void;
}
export type AssetState = 'loading' | 'ready' | 'error';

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
interface Entry {
  promise: Promise<LoadedAsset>;
  refs: number;
  asset?: LoadedAsset;
  retired: boolean;
  freed: boolean;
}
/** One cache owns decoded resources; leases own only cloned hierarchy/skeleton state. */
export class AssetLoader {
  private readonly entries = new Map<AssetId, Entry>();
  private disposed = false;
  private readonly read: (url: string) => Promise<LoadedAsset>;
  /** Pass 017: shipped GLBs are Draco-compressed; the local decoder is created on first use. */
  private draco?: DRACOLoader;
  /** Pass 018: KTX2/Basis textures stay compressed on the GPU; shared per renderer. */
  private ktx2?: Ktx2Lease;
  constructor(
    read?: (url: string) => Promise<LoadedAsset>,
    private readonly status?: (id: AssetId, state: AssetState) => void,
    private readonly renderer?: Ktx2Renderer,
  ) {
    this.read = read ?? ((url) => this.readLocal(url));
  }
  private readLocal(url: string): Promise<LoadedAsset> {
    // Generated fish use the same validation, cloning, refcounts and retirement as GLBs.
    const species = CORE_FISH_IDS.find((id) =>
      url.endsWith(ASSET_REGISTRY[CORE_FISH[id].asset].path),
    );
    if (species) {
      const spec = ASSET_REGISTRY[CORE_FISH[species].asset];
      return Promise.resolve(
        coreFishAsset(species, spec.requiredNodes[0], spec.requiredNodes),
      );
    }
    const creature = LARGE_CREATURE_IDS.find(
      (id) =>
        url.endsWith(ASSET_REGISTRY[id].path) &&
        // Blender-authored low-poly models load from their GLB.
        !BLENDER_LARGE_CREATURES.has(id),
    );
    if (creature) {
      const spec = ASSET_REGISTRY[creature];
      const result = largeCreatureAsset(
        creature,
        spec.requiredNodes[0],
        spec.requiredNodes,
      );
      finishLargeCreature(result.scene, creature);
      lightAnimalModel(result.scene);
      return Promise.resolve(result);
    }
    const manager = new THREE.LoadingManager();
    manager.setURLModifier((request) => {
      if (request.startsWith('blob:') || request.startsWith('data:'))
        return request;
      const resolved = new URL(request, location.href);
      if (resolved.origin !== location.origin)
        throw Error('External runtime asset requests are forbidden');
      return resolved.href;
    });
    if (!this.draco) {
      // Local wasm decoder (public/assets/draco); two workers keep startup decoding brief
      // without competing with the main thread for every core.
      this.draco = new DRACOLoader(manager)
        .setDecoderPath(`${import.meta.env.BASE_URL}assets/draco/`)
        .setWorkerLimit(2);
    }
    const gltf = new GLTFLoader(manager).setDRACOLoader(this.draco);
    if (this.renderer) {
      this.ktx2 ??= leaseKtx2(this.renderer);
      gltf.setKTX2Loader(this.ktx2.loader);
    }
    // v0.8 Pass 060: the version on the request, so an update is never served a stale model.
    return gltf.loadAsync(versioned(url)).then((asset) => {
      try {
        const large = LARGE_CREATURE_IDS.find((id) =>
          url.endsWith(ASSET_REGISTRY[id].path),
        );
        if (large) finishLargeCreature(asset.scene, large);
        // Astra A12: every animal under water takes the water's light (the gull flies above it).
        if (
          large ||
          (['pufferfish', 'bottlenoseDolphin'] as const).some((id) =>
            url.endsWith(ASSET_REGISTRY[id].path),
          )
        )
          lightAnimalModel(asset.scene);
        if (
          (
            [
              'rareMinis',
              'reefMinis',
              'iceMinis',
              'kelpMinis',
              'wreckMinis',
              'caveMinis',
            ] as const
          ).some((id) => url.endsWith(ASSET_REGISTRY[id].path))
        )
          finishMiniatures(asset.scene);
        const model = url.endsWith(ASSET_REGISTRY.anchored.path)
          ? rebuildAnchoredFish(asset)
          : asset;
        // Astra A13: only what is used. The whole result also holds its parser, and with it the
        // file as downloaded and every buffer cut from it, for as long as the model is cached.
        const { scene, scenes, animations } = model;
        return { scene, scenes, animations };
      } catch (error) {
        disposeAsset(asset);
        throw error;
      }
    });
  }
  async acquire(id: AssetId): Promise<AssetLease> {
    if (this.disposed) throw Error('Asset cache is disposed');
    let entry = this.entries.get(id);
    if (!entry) {
      this.status?.(id, 'loading');
      const pending = this.read(
        `${import.meta.env.BASE_URL}${ASSET_REGISTRY[id].path}`,
      );
      entry = { promise: pending, refs: 0, retired: false, freed: false };
      const current = entry;
      current.promise = pending
        .then((asset) => {
          current.asset = asset;
          try {
            validateAsset(id, asset);
          } catch (error) {
            current.retired = true;
            throw error;
          }
          if (!this.disposed) this.status?.(id, 'ready');
          return asset;
        })
        .catch((error: unknown) => {
          current.retired = true;
          if (this.entries.get(id) === current) this.entries.delete(id);
          if (!this.disposed) this.status?.(id, 'error');
          console.error(
            `Cozy Diver: failed to load ${id}; keeping procedural fallback.`,
            error,
          );
          throw error;
        });
      this.entries.set(id, current);
    }
    const current = entry;
    current.refs++;
    const releaseEntry = () => {
      current.refs--;
      this.free(current);
    };
    try {
      const asset = await current.promise;
      if (this.disposed) throw Error('Asset cache disposed while loading');
      const model = clone(asset.scene);
      let released = false;
      return {
        model,
        animations: asset.animations,
        release: () => {
          if (released) return;
          released = true;
          model.removeFromParent();
          model.traverse((o) => {
            if (o instanceof THREE.SkinnedMesh) o.skeleton.dispose();
          });
          releaseEntry();
        },
      };
    } catch (error) {
      releaseEntry();
      throw error;
    }
  }
  /**
   * v0.4 Pass 025: stop caching `id`. Its decoded resources are disposed once its last lease is
   * released (now, if none is held); a later acquire decodes it afresh. For libraries used only
   * by something transient, such as the outer reef's big creatures.
   */
  evict(id: AssetId): void {
    const entry = this.entries.get(id);
    if (!entry) return;
    this.entries.delete(id);
    entry.retired = true;
    this.free(entry);
  }
  /** v0.6 Pass 046 review: how many leases are held across every asset (for lifecycle checks). */
  get leased(): number {
    let n = 0;
    for (const e of this.entries.values()) n += e.refs;
    return n;
  }
  /** Shared transient users retain one cache entry until the last lease leaves. */
  evictUnused(id: AssetId): void {
    const entry = this.entries.get(id);
    if (entry && entry.refs === 0) this.evict(id);
  }
  private free(entry: Entry): void {
    if (!entry.retired || entry.refs || !entry.asset || entry.freed) return;
    entry.freed = true;
    disposeAsset(entry.asset);
  }
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    for (const entry of this.entries.values()) {
      entry.retired = true;
      this.free(entry);
    }
    this.entries.clear();
    // Pending decodes settle first; the worker pool is released once nothing can use it.
    this.draco?.dispose();
    this.draco = undefined;
    this.ktx2?.release();
    this.ktx2 = undefined;
  }
}
