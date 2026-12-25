import * as THREE from 'three';
import type { AssetLoader, AssetLease } from '../assets/AssetLoader';
import {
  TANK_ITEMS,
  tankDefinition,
  itemCollider,
  type TankItem,
  type TankKind,
} from '../catalog/catalog';
import { authoredPlantGeometry } from './AuthoredReef';
import { kelpPatchGeometry } from './kelp/KelpStalks';
import { LevelInstances } from './outer/LevelInstances';
import { naturalMaterial } from './shared/NaturalMaterials';
import { addStrata } from './shared/Strata';
import {
  coralGeometry,
  coralMaterial,
  type CoralFamily,
} from './shared/CoralLibrary';
import { plantGeometry, type PlantKind } from './shared/VegetationLibrary';

/** Pass 022: the library family each catalog coral is drawn with. */
const TANK_CORAL_FAMILY: Partial<Record<TankKind, CoralFamily>> = {
  boulder: 'massive',
  branching: 'branching',
  plate: 'plate',
  soft: 'soft',
  'sea-fan': 'fan',
  // Pass 023 (audit): the two further catalog colonies.
  'branching-tall': 'branching',
  'plate-tiered': 'plate',
};
/** Pass 023: the library plant each catalog seagrass or alga is drawn with. */
const TANK_PLANT_KIND: Partial<Record<TankKind, PlantKind>> = {
  seagrass: 'seagrass',
  caulerpa: 'caulerpa',
  halimeda: 'halimeda',
  'red-algae': 'redAlga',
};
/** The zero UVs the plant conversion expects. */
function withUv(g: THREE.BufferGeometry): THREE.BufferGeometry {
  g.setAttribute(
    'uv',
    new THREE.BufferAttribute(
      new Float32Array(g.getAttribute('position').count * 2),
      2,
    ),
  );
  return g;
}

interface Piece {
  geometry: THREE.BufferGeometry;
  far?: THREE.BufferGeometry;
  material: THREE.Material;
  preview: THREE.MeshBasicMaterial;
}
interface Template {
  pieces: Piece[];
  size: THREE.Vector3;
  min: THREE.Vector3;
}
/** Shared library lease; owns only plant conversions, preview materials and instance buffers. */
export class TankDecoration {
  readonly root = new THREE.Group();
  readonly ghost = new THREE.Group();
  private lease?: AssetLease;
  private loading?: Promise<boolean>;
  private disposed = false;
  private readonly templates = new Map<TankKind, Template>();
  private readonly ownedGeometry = new Set<THREE.BufferGeometry>();
  private readonly ownedMaterials = new Set<THREE.Material>();
  private readonly sets: LevelInstances[] = [];
  private readonly previews: THREE.InstancedMesh<
    THREE.BufferGeometry,
    THREE.MeshBasicMaterial
  >[] = [];
  private items: readonly TankItem[] = [];
  private previewKind?: TankKind;
  private readonly matrix = new THREE.Matrix4();
  private readonly local = new THREE.Matrix4();
  private readonly rotation = new THREE.Matrix4();
  private readonly scale = new THREE.Matrix4();
  private readonly eye = new THREE.Vector3(Infinity, 0, 0);
  private dirty = true;
  constructor(
    private readonly loader: AssetLoader,
    private readonly plants: THREE.MeshStandardMaterial,
  ) {
    this.root.name = 'Personal tank colonies';
    this.ghost.name = 'Tank placement preview';
    this.ghost.visible = false;
    this.root.add(this.ghost);
  }
  prepare(): Promise<boolean> {
    return (this.loading ??= (async () => {
      try {
        const lease = await this.loader.acquire('reef');
        if (this.disposed) {
          lease.release();
          return false;
        }
        this.lease = lease;
        // Pass 027E: the sea cave's code (and its creature tables) only for the arch, on demand.
        const { caveArchGeometry } = await import('./cave/CaveEnvironment');
        if (this.disposed) return false;
        // Only one ghost can be active. Every piece uses its validity colour.
        const preview = new THREE.MeshBasicMaterial({
          color: 0xa9dbcd,
          transparent: true,
          opacity: 0.32,
          depthWrite: false,
          side: THREE.DoubleSide,
        });
        this.ownedMaterials.add(preview);
        for (const d of TANK_ITEMS) {
          const pieces: Piece[] = [],
            box = new THREE.Box3();
          // v0.6 Pass 032: kelp has no library node; it is built in code, in unit height.
          // v0.6 Pass 034: so has the sea cave's limestone arch, in its own rock material.
          // Pass 022: tank corals are library colonies (no textured library nodes).
          const family = TANK_CORAL_FAMILY[d.kind],
            // Pass 023: tank seagrass and algae are library plants.
            plant = TANK_PLANT_KIND[d.kind],
            procedural =
              d.kind === 'kelp'
                ? kelpPatchGeometry()
                : d.kind === 'arch'
                  ? caveArchGeometry()
                  : family
                    ? withUv(
                        coralGeometry({ family, seed: 7300 + d.kind.length }),
                      )
                    : plant
                      ? plantGeometry(plant, 7400 + d.kind.length)
                      : undefined;
          if (procedural) this.ownedGeometry.add(procedural);
          for (const suffix of procedural ? [''] : ['', '_Tips']) {
            const node = procedural
              ? new THREE.Mesh(
                  procedural,
                  d.kind === 'arch'
                    ? this.limestone()
                    : family && family !== 'soft' && family !== 'fan'
                      ? this.coral()
                      : this.plants,
                )
              : lease.model.getObjectByName(d.node + suffix);
            if (!(node instanceof THREE.Mesh)) continue;
            let geometry = node.geometry,
              // The library's rock and stones wear the reef's own rock surface.
              material: THREE.Material = procedural
                ? Array.isArray(node.material)
                  ? node.material[0]
                  : node.material
                : this.rock();
            if (
              d.kind === 'soft' ||
              d.kind === 'sea-fan' ||
              d.kind === 'seagrass' ||
              d.kind === 'kelp' ||
              d.kind === 'caulerpa' ||
              d.kind === 'halimeda' ||
              d.kind === 'red-algae'
            ) {
              geometry = authoredPlantGeometry(geometry, {
                sway: 0.04,
                frequency: 0.6,
              });
              this.ownedGeometry.add(geometry);
              const m = this.plants.clone();
              m.onBeforeCompile = this.plants.onBeforeCompile;
              m.customProgramCacheKey = () => 'cozy-plants-authored-v3';
              this.ownedMaterials.add(m);
              material = m;
            }
            geometry.computeBoundingBox();
            box.union(geometry.boundingBox!);
            const far = procedural
              ? undefined
              : lease.model.getObjectByName(d.node + suffix + '_LOD1');
            pieces.push({
              geometry,
              far: far instanceof THREE.Mesh ? far.geometry : undefined,
              material,
              preview,
            });
          }
          if (!pieces.length) throw Error('Missing tank colony template');
          const size = box.getSize(new THREE.Vector3());
          if (
            ![size.x, size.y, size.z].every(
              (n) => Number.isFinite(n) && n > 1e-6,
            )
          )
            throw Error('Invalid tank colony dimensions');
          this.templates.set(d.kind, {
            pieces,
            size,
            min: box.min.clone(),
          });
        }
        this.rebuild(this.items);
        return true;
      } catch (error) {
        console.warn('Cozy Diver: tank catalog art unavailable.', error);
        this.dispose();
        return false;
      }
    })());
  }
  private coralSurface?: THREE.MeshStandardMaterial;
  /** Pass 022: the shared hard-coral surface (owned here). */
  private coral(): THREE.MeshStandardMaterial {
    if (!this.coralSurface) {
      this.coralSurface = coralMaterial();
      this.ownedMaterials.add(this.coralSurface);
    }
    return this.coralSurface;
  }
  private rockSurface?: THREE.MeshStandardMaterial;
  /** The tank's own reef rock, for the rocks and stones placed in it (owned here). */
  private rock(): THREE.MeshStandardMaterial {
    if (!this.rockSurface) {
      this.rockSurface = addStrata(naturalMaterial('sandstone'), 'reef');
      this.ownedMaterials.add(this.rockSurface);
    }
    return this.rockSurface;
  }
  /** v0.6 Pass 034: the arch's pale limestone (owned here). */
  private limestone(): THREE.MeshStandardMaterial {
    const m = new THREE.MeshStandardMaterial({
      name: 'Tank limestone arch',
      color: 0xc4b9a6,
      vertexColors: true,
      roughness: 0.95,
      // Pass 027B: softly shaded like the rest of the stone.
    });
    this.ownedMaterials.add(m);
    return m;
  }
  private transform(item: TankItem, out: THREE.Matrix4) {
    const t = this.templates.get(item.kind)!,
      d = tankDefinition(item.kind);
    this.local.makeTranslation(
      -t.min.x - t.size.x / 2,
      -t.min.y,
      -t.min.z - t.size.z / 2,
    );
    out
      .makeTranslation(item.position.x, item.position.y, item.position.z)
      .multiply(this.rotation.makeRotationY(item.rotation))
      .multiply(
        this.scale.makeScale(
          d.width / t.size.x,
          d.height / t.size.y,
          d.depth / t.size.z,
        ),
      )
      .multiply(this.local);
  }

  rebuild(items: readonly TankItem[]) {
    this.items = items;
    this.dirty = true;
    for (const s of this.sets) s.dispose();
    this.sets.length = 0;
    if (!this.templates.size) return;
    for (const d of TANK_ITEMS) {
      const copies = items.filter((i) => i.kind === d.kind);
      if (!copies.length) continue;
      const matrices = copies.map((i) => {
        const m = new THREE.Matrix4();
        this.transform(i, m);
        return m;
      });
      for (const p of this.templates.get(d.kind)!.pieces) {
        const set = new LevelInstances(
          `Tank ${d.kind}`,
          p.far
            ? [
                { geometry: p.geometry, until: 5 },
                { geometry: p.far, until: Infinity },
              ]
            : [{ geometry: p.geometry, until: Infinity }],
          p.material,
          matrices,
        );
        this.sets.push(set);
        this.root.add(...set.drawn);
      }
    }
  }
  showPreview(item: TankItem | null, valid: boolean) {
    this.ghost.visible = !!item && this.templates.has(item.kind);
    if (!item || !this.ghost.visible) return;
    if (this.previewKind !== item.kind) {
      for (const m of this.previews) {
        m.removeFromParent();
        m.dispose();
      }
      this.previews.length = 0;
      for (const p of this.templates.get(item.kind)!.pieces) {
        const m = new THREE.InstancedMesh(p.geometry, p.preview, 1);
        m.frustumCulled = false;
        this.previews.push(m);
        this.ghost.add(m);
      }
      this.previewKind = item.kind;
    }
    this.transform(item, this.matrix);
    for (const m of this.previews) {
      m.setMatrixAt(0, this.matrix);
      m.instanceMatrix.needsUpdate = true;
      // Pale sea-green where it can go; a clearly visible soft red where it cannot.
      m.material.opacity = valid ? 0.34 : 0.26;
      m.material.color.setHex(valid ? 0xa9dbcd : 0xe0786a);
    }
  }
  update(camera: THREE.Camera) {
    if (!this.dirty && this.eye.distanceToSquared(camera.position) < 0.25)
      return;
    this.dirty = false;
    this.eye.copy(camera.position);
    for (const s of this.sets)
      s.update(camera.position.x, camera.position.y, camera.position.z);
  }
  get colliders() {
    return this.items.map(itemCollider);
  }
  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.root.removeFromParent();
    for (const s of this.sets) s.dispose();
    for (const m of this.previews) m.dispose();
    this.ownedGeometry.forEach((g) => g.dispose());
    this.ownedMaterials.forEach((m) => m.dispose());
    this.root.clear();
    this.ghost.clear();
    this.sets.length = 0;
    this.previews.length = 0;
    this.items = [];
    this.ownedGeometry.clear();
    this.ownedMaterials.clear();
    this.templates.clear();
    this.lease?.release();
    this.lease = undefined;
  }
}
