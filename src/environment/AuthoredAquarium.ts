import * as THREE from 'three';
import { hostAnemoneMotion } from '../creatures/Anemone';
import { ConvexGeometry } from 'three/addons/geometries/ConvexGeometry.js';
import { AssetLoader, type AssetLease } from '../assets/AssetLoader';
import type { AssetId } from '../assets/AssetRegistry';
import { FISH_SPECIES, type SpeciesId } from '../fish/FishSpecies';
import { assetColliders } from '../assets/AssetCollision';
import { AuthoredSchool } from '../benchmark/AuthoredSchool';
import type { Aquarium } from './Aquarium';
import type { ConvexCollider } from '../player/collision';
/** Authored fish libraries and the species each drives (Pass 012/013 chromis and clownfish, Pass 016 rest). */
const AUTHORED_FISH: readonly (readonly [AssetId, SpeciesId])[] = [
  ['chromis', 'blue-green-chromis'],
  ['cardinalfish', 'pajama-cardinalfish'],
  ['firefish', 'firefish-goby'],
  ['assessor', 'yellow-assessor'],
  ['gramma', 'royal-gramma'],
  ['clownfish', 'ocellaris-clownfish'],
];
/** Multiplied over the authored frogfish skin so it matches its reef-rock perch (Pass 019). */
const FROGFISH_CAMOUFLAGE = new THREE.Color(0.78, 0.82, 0.62);
/** The procedural moray skin replaces diffuse colour; authored skins carry their own pattern. */
const AUTHORED_COLOUR_OVERRIDE =
  'diffuseColor.rgb=mix(diffuseColor.rgb,skin,vMorayMask);';
/** Presentation resources follow the existing controllers; simulation and home selection stay authoritative. */
export class AuthoredAquarium {
  readonly ready: Promise<boolean>;
  state: 'loading' | 'ready' | 'fallback' = 'loading';
  /** Pass 024: shared with the outer reef's schools, so each fish library decodes once. */
  readonly loader: AssetLoader;
  private leases: AssetLease[] = [];
  private readonly attachments: THREE.Object3D[] = [];
  private readonly originals = new Map<THREE.Material, boolean>();
  private readonly ownedMaterials = new Set<THREE.Material>();
  private readonly hulls: {
    original: readonly ConvexCollider[];
    authored: readonly ConvexCollider[];
  }[] = [];
  private lid?: THREE.BufferGeometry;
  private readonly schools = new Map<SpeciesId, AuthoredSchool>();
  private readonly batches: THREE.Object3D[] = [];
  private readonly slugs: {
    mesh: THREE.Mesh;
    animal: { readonly pose: THREE.Object3D };
  }[] = [];
  private readonly headSkins: {
    mesh: THREE.Mesh;
    original: THREE.Material | THREE.Material[];
    skin: THREE.Material;
  }[] = [];
  private disposed = false;
  private enabled = false;
  constructor(
    private readonly q: Aquarium,
    renderer?: THREE.WebGLRenderer,
  ) {
    this.loader = new AssetLoader(undefined, undefined, renderer);
    this.ready = this.load();
  }
  /** The authored school for a species, when ready (benchmarks compose their own). */
  school(species: SpeciesId): AuthoredSchool | undefined {
    return this.schools.get(species);
  }
  private speciesCount(species: SpeciesId): number {
    return this.q.fish.simulation.fish.filter((f) => f.species.id === species)
      .length;
  }
  private hide(root: THREE.Object3D): void {
    root.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      for (const m of Array.isArray(o.material) ? o.material : [o.material])
        if (!this.originals.has(m)) this.originals.set(m, m.visible);
    });
  }
  private attach(
    lease: AssetLease,
    name: string,
    parent: THREE.Object3D,
  ): THREE.Object3D {
    const part = lease.model.getObjectByName(name);
    if (!part) throw Error(`Missing controller part ${name}`);
    part.removeFromParent();
    part.position.set(0, 0, 0);
    parent.add(part);
    this.attachments.push(part);
    return part;
  }
  private deform(
    root: THREE.Object3D,
    source: THREE.MeshStandardMaterial,
    attribute: string,
    values: (mesh: THREE.Mesh) => number[],
    size: number,
  ): void {
    root.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      o.geometry.setAttribute(
        attribute,
        new THREE.Float32BufferAttribute(values(o), size),
      );
      o.geometry.boundingSphere = new THREE.Sphere(
        new THREE.Vector3(0, 0, 0.4),
        2.5,
      );
      const materials = (
        Array.isArray(o.material) ? o.material : [o.material]
      ).map((original) => {
        const m = original.clone();
        // Keep the controller's vertex deformation, but let authored vertex colour and maps
        // (Pass 015 skins) replace any procedural colour override in the source shader.
        m.onBeforeCompile = (
          shader: THREE.WebGLProgramParametersWithUniforms,
          renderer: THREE.WebGLRenderer,
        ) => {
          source.onBeforeCompile(shader, renderer);
          shader.fragmentShader = shader.fragmentShader.replace(
            AUTHORED_COLOUR_OVERRIDE,
            '',
          );
        };
        m.customProgramCacheKey = () =>
          `${source.customProgramCacheKey()}-authored-colour`;
        m.side = THREE.DoubleSide;
        this.ownedMaterials.add(m);
        return m;
      });
      o.material = materials.length === 1 ? materials[0] : materials;
    });
  }
  private async load(): Promise<boolean> {
    const results = await Promise.allSettled([
      this.loader.acquire('reefProps'),
      this.loader.acquire('anchored'),
      this.loader.acquire('nudibranchs'),
      // One lightweight cloned rig per fish; each library decodes once.
      ...AUTHORED_FISH.flatMap(([asset, species]) =>
        Array.from({ length: this.speciesCount(species) }, () =>
          this.loader.acquire(asset),
        ),
      ),
    ]);
    this.leases = results.flatMap((r) =>
      r.status === 'fulfilled' ? [r.value] : [],
    );
    if (this.disposed || results.some((r) => r.status === 'rejected')) {
      this.cleanup();
      this.state = 'fallback';
      return false;
    }
    try {
      const [props, animals, slugs, ...fishLeases] = this.leases;
      const names = {
        log: 'Log',
        shipwreck: 'Shipwreck',
        arch: 'Arch',
        filter: 'Filter',
        chest: 'Chest',
        statue: 'Statue',
      };
      for (const model of this.q.ornaments.models) {
        this.hide(model.root);
        const root = this.attach(props, names[model.kind], model.root);
        if (model.kind === 'chest') {
          const lid = root.getObjectByName('ChestLid')!;
          model.hinge!.add(lid);
          this.attachments.push(lid);
          const proxy = root.getObjectByName('DYNAMIC_ChestLid');
          if (!(proxy instanceof THREE.Mesh))
            throw Error('Missing moving lid proxy');
          proxy.visible = false;
          const p = proxy.geometry.attributes.position;
          this.lid = new ConvexGeometry(
            Array.from({ length: p.count }, (_, i) =>
              new THREE.Vector3().fromBufferAttribute(p, i),
            ),
          );
        }
        const original = this.q.ornaments.surfaceGroups.find(
          (g) => g.id === model.kind,
        )!.colliders;
        this.hulls.push({ original, authored: assetColliders(root) });
      }
      const {
        anemone: a,
        moray: m,
        hidden: { seahorse: s, frogfish: f },
      } = this.q.anchoredLife;
      for (const root of [s.root, f.root, m.root, a.root]) this.hide(root);
      // Pass 019 hotfix: the sculpted procedural moray head replaces the authored ellipsoid head,
      // so it stays visible (mottled by the same skin shader as the authored body).
      this.originals.delete(m.headMaterial);
      for (const [name, parent] of [
        ['HorseBody', s.root],
        ['HorseTail', s.tail],
        ['HorseDorsal', s.dorsal],
        ['HorseLeftFin', s.leftPectoral],
        ['HorseRightFin', s.rightPectoral],
        ['FrogBody', f.body],
        ['FrogJaw', f.jaw],
        ['FrogLure', f.lure],
      ] as const) {
        const part = this.attach(animals, name, parent);
        if (name === 'HorseRightFin') part.scale.x = -1;
      }
      const foot = this.attach(animals, 'FrogFoot', f.leftFoot),
        other = foot.clone();
      f.rightFoot.add(other);
      this.attachments.push(other);
      // Pass 019: on its reef-rock perch the frogfish takes on the limestone's muted
      // olive-beige, so it blends in instead of standing out orange.
      const camouflage = new Map<THREE.Material, THREE.Material>();
      // The body already contains the jaw and lure; visit each subtree only once so
      // shared skin receives one tint and one owned material clone.
      for (const part of [f.body, f.leftFoot, f.rightFoot])
        part.traverse((o) => {
          if (
            !(o instanceof THREE.Mesh) ||
            !(o.material instanceof THREE.MeshStandardMaterial)
          )
            return;
          if (o.material === f.material || o.material.userData.coreFish) return;
          let tinted = camouflage.get(o.material);
          if (!tinted) {
            const m = o.material.clone();
            m.color.multiply(FROGFISH_CAMOUFLAGE);
            this.ownedMaterials.add(m);
            camouflage.set(o.material, m);
            tinted = m;
          }
          o.material = tinted;
        });
      for (const name of ['MorayBody', 'MorayDorsal']) {
        const part = this.attach(animals, name, m.root);
        if (name === 'MorayBody') this.skinMorayHead(part, m.skinMeshes);
        this.deform(
          part,
          m.material,
          'morayT',
          (o) =>
            Array.from(o.geometry.attributes.uv.array).filter(
              (_, i) => i % 2 === 1,
            ),
          1,
        );
      }
      const tissue = this.attach(animals, 'AnemoneTissue', a.root);
      // Pass 023: the library host anemone, with the shared tentacle motion.
      this.deform(
        tissue,
        a.material,
        'anemoneMotion',
        (o) => {
          const probe = hostAnemoneMotion(o.geometry.clone()),
            values = Array.from(probe.getAttribute('anemoneMotion').array);
          probe.dispose();
          return values;
        },
        2,
      );
      // Pass 015 nudibranchs follow the existing crawl poses; procedural instances are hidden.
      const nudis = this.q.anchoredLife.hidden.nudibranchs;
      this.hide(nudis.root);
      nudis.animals.forEach((animal, i) => {
        const source = slugs.model.getObjectByName(`Nudibranch_${i + 1}`);
        if (!(source instanceof THREE.Mesh))
          throw Error(`Missing nudibranch ${i + 1}`);
        if (!(source.material instanceof THREE.MeshStandardMaterial))
          throw Error('Nudibranch material is not PBR');
        const material = source.material.clone();
        const phase = { value: animal.phase };
        material.onBeforeCompile = (shader) => {
          shader.uniforms.nudiTime = nudis.timeUniform;
          shader.uniforms.nudiPhase = phase;
          shader.vertexShader = shader.vertexShader
            .replace(
              '#include <common>',
              '#include <common>\nuniform float nudiTime;uniform float nudiPhase;',
            )
            .replace(
              '#include <begin_vertex>',
              `#include <begin_vertex>
      float nudiFlex=pow(clamp(position.y/.25,0.,1.),2.);
      transformed.y+=sin(nudiTime*.7+position.z*19.+nudiPhase)*.003*nudiFlex;
      transformed.x+=cos(nudiTime*.55+position.z*11.+nudiPhase)*.002*nudiFlex;`,
            );
        };
        material.customProgramCacheKey = () => 'nudibranch-authored-ripple-v1';
        this.ownedMaterials.add(material);
        const mesh = new THREE.Mesh(source.geometry, material);
        mesh.name = `Authored ${animal.id}`;
        mesh.matrixAutoUpdate = false;
        mesh.matrix.copy(animal.pose.matrix);
        nudis.root.add(mesh);
        this.attachments.push(mesh);
        this.slugs.push({ mesh, animal });
      });
      // Pass 016: every species swims as an authored morph rig driven by the unchanged simulation.
      let next = 0;
      const fishTextures = new Map<string, THREE.Texture>();
      for (const [, species] of AUTHORED_FISH) {
        const count = this.speciesCount(species),
          school = new AuthoredSchool(
            this.q.fish,
            fishLeases.slice(next, next + count),
            species,
            fishTextures,
          );
        next += count;
        this.q.root.add(school.root);
        this.schools.set(species, school);
        const name = FISH_SPECIES.find((s) => s.id === species)!.name;
        const batch = this.q.fish.batches.find((b) =>
          b.visuals[0].root.name.startsWith(name),
        );
        if (batch) this.batches.push(batch.root);
      }
      this.state = 'ready';
      this.setEnabled(true);
      return true;
    } catch (error) {
      console.error(
        'Cozy Diver: authored aquarium unavailable; keeping original scenery.',
        error,
      );
      this.setEnabled(false);
      this.cleanup();
      this.state = 'fallback';
      return false;
    }
  }
  /**
   * Pass 019 hotfix: the sculpted head and jaw wear the authored body's skin maps, so the pattern
   * runs continuously from body to snout. Restored with the other originals when disabled.
   */
  private skinMorayHead(
    body: THREE.Object3D,
    skins: readonly THREE.Mesh[],
  ): void {
    let source: THREE.MeshStandardMaterial | undefined;
    body.traverse((o) => {
      if (
        !source &&
        o instanceof THREE.Mesh &&
        o.material instanceof THREE.MeshStandardMaterial &&
        o.material.map
      )
        source = o.material;
    });
    if (!source) return;
    const skin = new THREE.MeshStandardMaterial({
      map: source.map,
      normalMap: source.normalMap,
      roughnessMap: source.roughnessMap,
      roughness: source.roughness,
      metalness: 0,
      color: source.color,
      // The reticulated pattern lives in the head's vertex colours, as on the authored body.
      vertexColors: true,
    });
    this.ownedMaterials.add(skin);
    for (const mesh of skins) {
      this.headSkins.push({ mesh, original: mesh.material, skin });
    }
  }
  setEnabled(value: boolean): void {
    if ((value && this.disposed) || value === this.enabled) return;
    this.enabled = value;
    this.originals.forEach(
      (visible, m) => (m.visible = value ? false : visible),
    );
    this.attachments.forEach(
      (o) => (o.visible = value && !o.name.startsWith('DYNAMIC_')),
    );
    for (const s of this.headSkins)
      s.mesh.material = value ? s.skin : s.original;
    this.schools.forEach((school) => (school.root.visible = value));
    this.batches.forEach((batch) => (batch.visible = !value));
    for (const h of this.hulls)
      this.q.replacePresentationColliders(
        value ? h.original : h.authored,
        value ? h.authored : h.original,
      );
    this.q.ornaments.setLidCollisionGeometry(value ? this.lid : undefined);
  }
  /** `camera` enables the Pass 017 per-fish distance level; without it every fish is full detail. */
  update(camera?: THREE.Camera, miniature = false): void {
    if (!this.enabled) return;
    this.schools.forEach((school) => school.update(camera, miniature));
    for (const { mesh, animal } of this.slugs) {
      mesh.matrix.copy(animal.pose.matrix);
      mesh.matrixWorldNeedsUpdate = true;
    }
  }
  private cleanup(): void {
    for (const { mesh, original } of this.headSkins) mesh.material = original;
    this.headSkins.length = 0;
    this.attachments.forEach((o) => o.removeFromParent());
    this.attachments.length = 0;
    this.slugs.length = 0;
    this.schools.forEach((school) => school.dispose());
    this.schools.clear();
    this.ownedMaterials.forEach((m) => m.dispose());
    this.ownedMaterials.clear();
    this.lid?.dispose();
    this.lid = undefined;
    this.leases.forEach((l) => l.release());
    this.leases = [];
    this.loader.dispose();
    this.originals.clear();
    this.hulls.length = 0;
    this.batches.length = 0;
  }
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.setEnabled(false);
    this.cleanup();
  }
}
