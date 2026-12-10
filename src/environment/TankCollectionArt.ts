import { animateWreckExtra } from './wreck/WreckExtraAnimation';
import { animateIceMini, RIBBON_WORM_COLOUR } from './ice/IceMiniAnimation';
import * as THREE from 'three';
import {
  GELATINOUS_PRESETS,
  gelatinousMaterial,
  type GelatinousOptions,
} from '../rendering/Gelatinous';
import type { AssetLoader, AssetLease } from '../assets/AssetLoader';
import type { BabyDefinition } from '../config/babies';
import { animateCaveMini } from './cave/CaveMiniAnimation';
import { animateWreckMini } from './wreck/WreckMiniAnimation';
import { animateKelpMini } from './kelp/KelpMiniAnimation';
import { creatureStroke } from './creatureStroke';
import { blenderGeometry } from '../creatures/lowPoly/blender/blenderGeometry';
import type { BlenderMesh } from '../creatures/lowPoly/blender/smallMeshes';
import { BLENDER_MORAY_MESHES } from '../fish/lowPoly/blender/fishMeshes';
import { MORAY_JAW_HINGE } from '../creatures/MorayHead';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** The collection moray's body (tube space stretched to this length, in its S-curve) and head. */
const MORAY_CARD = { length: 1.2, bend: 0.36 } as const;

/** Several Blender parts as one caller-owned geometry. */
function combineBlender(meshes: readonly BlenderMesh[]): THREE.BufferGeometry {
  const parts = meshes.map((m) => blenderGeometry(m)),
    out = mergeGeometries(parts);
  parts.forEach((g) => g.dispose());
  if (!out) throw Error('Moray head parts');
  return out;
}
import {
  addShapeMotion,
  driveShapeMotion,
  shapeMotionKind,
  type ShapeMotionKind,
} from './ShapeMotion';
import { smallAnimalSeatY } from '../creatures/babies/SmallAnimalHabitat';

/** V0.7 Pass 078: collection animals drawn with the shared gelatinous material. */
const GELATINOUS_COLLECTION: Partial<Record<string, GelatinousOptions>> = {
  'comb-jelly': GELATINOUS_PRESETS.combJelly,
  'antarctic-jellyfish': GELATINOUS_PRESETS.jellyfish,
  salp: GELATINOUS_PRESETS.salp,
  'sea-squirt': GELATINOUS_PRESETS.seaSquirt,
};

export interface CollectionArt {
  readonly model: THREE.Object3D;
  readonly near: THREE.Object3D;
  readonly far: THREE.Object3D;
  update(opacity: number, effort: number, time: number): void;
  dispose(): void;
}
/** Asset leases and locally generated art share the same ownership, scale and animation contract. */
export async function acquireCollectionArt(
  d: BabyDefinition,
  loader: Pick<AssetLoader, 'acquire' | 'evictUnused'>,
): Promise<CollectionArt> {
  let lease: AssetLease | undefined;
  const geometry: THREE.BufferGeometry[] = [];
  const sourceMaterials: THREE.Material[] = [];
  const materials: THREE.Material[] = [];
  const alpha: number[] = [];
  let disposed = false;
  const dispose = () => {
    if (disposed) return;
    disposed = true;
    materials.forEach((m) => m.dispose());
    geometry.forEach((g) => g.dispose());
    sourceMaterials.forEach((m) => m.dispose());
    lease?.release();
    if (d.asset) loader.evictUnused(d.asset);
  };
  try {
    let model: THREE.Object3D;
    // Code-assembled shapes get their own motion (a body wave, an arm ripple or a sway).
    let motionKind: ShapeMotionKind = 'none';
    if (d.asset) {
      lease = await loader.acquire(d.asset);
      model = lease.model;
      if (d.nodes) {
        model.updateMatrixWorld(true);
        const selected = d.nodes.map((name) => {
          const node = model.getObjectByName(name);
          if (!node) throw Error(`Missing collection part ${name}`);
          return node;
        });
        const near = new THREE.Group();
        near.name = 'Body';
        for (const node of selected) {
          let parent = node.parent,
            nested = false;
          while (parent) {
            if (selected.includes(parent)) {
              nested = true;
              break;
            }
            parent = parent.parent;
          }
          if (nested) continue;
          // The moray's head and jaw are built below, in their own frames on the body's end.
          if (node.name === 'MorayHead' || node.name === 'MorayJaw') continue;
          const matrix = node.matrixWorld.clone();
          node.removeFromParent();
          matrix.decompose(node.position, node.quaternion, node.scale);
          if (
            node instanceof THREE.Mesh &&
            ['MorayBody', 'MorayDorsal'].includes(node.name)
          ) {
            const own = node.geometry.clone(),
              p = own.getAttribute('position');
            for (let i = 0; i < p.count; i++) {
              const z = p.getZ(i);
              p.setXYZ(
                i,
                // An S-curve that straightens into the neck, so the head follows on smoothly.
                p.getX(i) +
                  MORAY_CARD.bend * Math.sin(z * Math.PI * 2) * (1 - z),
                p.getY(i),
                z * MORAY_CARD.length,
              );
            }
            own.computeVertexNormals();
            own.computeBoundingBox();
            own.computeBoundingSphere();
            geometry.push(own);
            node.geometry = own;
            if (node.name === 'MorayBody') {
              // The Blender head (head frame: +z to the snout, its neck at the body's end) and
              // its lower jaw on the aquarium moray's hinge, the mouth a little open. (They were
              // squeezed into the old library nodes' boxes, which flattened the jaw away.)
              const headGeometry = combineBlender([
                  BLENDER_MORAY_MESHES.morayHead,
                  BLENDER_MORAY_MESHES.morayHeadDetail,
                ]),
                jawGeometry = combineBlender([
                  BLENDER_MORAY_MESHES.morayJaw,
                  BLENDER_MORAY_MESHES.morayJawDetail,
                ]);
              geometry.push(headGeometry, jawGeometry);
              headGeometry.computeBoundingBox();
              const head = new THREE.Mesh(headGeometry, node.material),
                jaw = new THREE.Mesh(jawGeometry, node.material);
              head.name = 'MorayHead';
              jaw.name = 'MorayJaw';
              head.position.z =
                MORAY_CARD.length - headGeometry.boundingBox!.min.z;
              jaw.position.copy(MORAY_JAW_HINGE);
              jaw.rotation.x = 0.32;
              head.add(jaw);
              node.add(head);
            }
          }
          near.add(node);
          if (node.name === 'FrogFoot') {
            const right = node.clone();
            right.scale.x *= -1;
            near.add(right);
          }
        }
        near.rotation.y = Math.PI / 2;
        const far = near.clone(true);
        far.name = 'Body_LOD1';
        model = new THREE.Group();
        model.add(near, far);
      }
    } else {
      // Pass 027E: the other worlds' creature shapes load when first placed or previewed.
      const { collectionShape } = await import('./TankCollectionShapes');
      const shape = collectionShape(d.id);
      geometry.push(shape);
      if (d.motion === 'swim' || d.motion === 'crawl')
        shape.rotateY(Math.PI / 2);
      motionKind = shapeMotionKind(d.motion ?? 'still', shape);
      addShapeMotion(shape, motionKind);
      const colors: Partial<Record<BabyDefinition['id'], number>> = {
        'encrusting-sponge': 0xef8c35,
        'tube-sponge': 0xdca84d,
        'sea-squirt': 0xcbdce1,
        mysid: 0xf3efe6,
        'ice-algae': 0x746038,
        'christmas-tree-worm': 0x5299dd,
        'kelp-crab': 0x879d4c,
        // Creature remake: the reference's warm orange.
        octopus: 0xe5823a,
        // V0.8 Pass 096: the wild worm's own colour (its geometry carries none).
        'ribbon-worm': RIBBON_WORM_COLOUR,
        'colossal-squid': 0x924d43,
        'glass-sponge': 0xe2d9bd,
        'antarctic-soft-coral': 0xdfa7b5,
        'antarctic-anemone': 0xe8b9aa,
      };
      // V0.7 Pass 078: the gelatinous animals keep their clear, rim-dense jelly here too.
      const jelly = GELATINOUS_COLLECTION[d.id];
      const material = jelly
        ? gelatinousMaterial({
            ...jelly,
            name: d.id,
            vertexColors: shape.hasAttribute('color'),
            color: colors[d.id] ?? 0xffffff,
            side: THREE.DoubleSide,
          })
        : new THREE.MeshStandardMaterial({
            vertexColors: shape.hasAttribute('color'),
            color: colors[d.id] ?? 0xffffff,
            roughness: 0.6,
            opacity:
              d.id === 'sea-squirt'
                ? 0.72
                : d.id === 'sea-angel'
                  ? 0.8
                  : d.id === 'ice-algae'
                    ? 0.6
                    : 1,
            side: THREE.DoubleSide,
          });
      sourceMaterials.push(material);
      const near = new THREE.Mesh(shape, material);
      near.name = 'Body';
      const far = near.clone();
      far.name = 'Body_LOD1';
      model = new THREE.Group();
      model.add(near, far);
    }
    const near = model.getObjectByName('Body'),
      far = model.getObjectByName('Body_LOD1');
    if (!near || !far) throw Error('Collection body levels missing');
    const strokes: { mesh: THREE.Mesh; left: number; right: number }[] = [];
    model.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        const keys = o.morphTargetDictionary;
        if (keys?.Stroke_Left !== undefined && keys.Stroke_Right !== undefined)
          strokes.push({
            mesh: o,
            left: keys.Stroke_Left,
            right: keys.Stroke_Right,
          });
      }
    });
    model.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      const clone = (m: THREE.Material) => {
        const own = m.clone();
        own.transparent = true;
        own.depthWrite = false;
        own.opacity = 0;
        if (d.tint !== undefined && own instanceof THREE.MeshStandardMaterial)
          own.color.multiply(new THREE.Color(d.tint));
        materials.push(own);
        alpha.push(m.opacity);
        return own;
      };
      o.material = Array.isArray(o.material)
        ? o.material.map(clone)
        : clone(o.material);
    });
    if (d.size) {
      model.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(model),
        size = box.getSize(new THREE.Vector3()),
        centre = box.getCenter(new THREE.Vector3()),
        scale = d.size / Math.max(size.x, size.y, size.z);
      const normalized = new THREE.Group();
      normalized.add(model);
      model.position.sub(centre);
      // Pass 020: substrate animals are positioned by their navigation half-height. Centreing
      // asymmetrical shells, legs and arms made some hover while others cut into sand. Seat the
      // authored lowest point exactly at that envelope; keep pelagic/hovering animals centred.
      const seat = smallAnimalSeatY(d, box.min.y, scale);
      if (seat !== undefined) model.position.y = seat;
      normalized.scale.setScalar(scale);
      model = normalized;
    }
    const levels = [near, far];
    const jaw = model.getObjectByName('MorayJaw'),
      jawRest = jaw?.rotation.x ?? 0,
      // The frogfish gulps now and then and flicks its lure; the seahorse sways on its tail.
      frogJaw = model.getObjectByName('FrogJaw'),
      frogJawRest = frogJaw?.rotation.x ?? 0,
      lure = model.getObjectByName('FrogLure'),
      lureRest = lure?.rotation.z ?? 0,
      // The seahorse and the kelp forest's hovering seadragon (whose own fin flutter is small at
      // card size) sway gently on the spot.
      horse =
        model.getObjectByName('Seahorse') ||
        model.getObjectByName('Weedy_Seadragon')
          ? near
          : undefined,
      horseRest = near.rotation.z;
    return {
      model,
      near,
      far,
      dispose,
      update(opacity, effort, time) {
        for (let i = 0; i < materials.length; i++) {
          const m = materials[i],
            a = opacity * alpha[i],
            // Fully faded in, an opaque body draws opaque: blended without depth writes, its
            // back faces showed through (the field guide's see-through sharks and seahorse).
            blend = a < 1;
          m.opacity = a;
          if (m.transparent !== blend) {
            m.transparent = blend;
            m.depthWrite = !blend;
            m.needsUpdate = true;
          }
        }
        if (jaw) jaw.rotation.x = jawRest + 0.08 * (1 + Math.sin(time * 1.2));
        if (frogJaw)
          frogJaw.rotation.x =
            frogJawRest + 0.25 * Math.max(0, Math.sin(time * 0.8)) ** 4;
        if (lure) lure.rotation.z = lureRest + 0.25 * Math.sin(time * 3.1);
        if (horse) {
          horse.rotation.z = horseRest + 0.07 * Math.sin(time * 0.9);
          horse.position.y = 0.015 * Math.sin(time * 0.9 + 1.2);
        }
        for (const s of strokes)
          if (s.left !== undefined && s.right !== undefined)
            creatureStroke(s.mesh, s, effort, Math.sin(time * 4));
        if (d.asset === 'iceMinis')
          for (const s of strokes) animateIceMini(s.mesh, time);
        if (d.asset === 'caveMinis')
          for (const s of strokes) animateCaveMini(s.mesh, time);
        if (d.asset === 'wreckMinis')
          for (const s of strokes) animateWreckMini(s.mesh, time);
        if (d.asset === 'wreckExtras')
          for (const s of strokes) animateWreckExtra(s.mesh, time);
        if (d.asset === 'kelpMinis')
          for (const s of strokes) animateKelpMini(s.mesh, time);
        if (d.shape) {
          const pulse =
            d.motion === 'drift' ? 1 + 0.035 * Math.sin(time * 1.3) : 1;
          near.scale.set(1, pulse, 1);
          far.scale.copy(near.scale);
          for (const mesh of levels)
            if (!(mesh instanceof THREE.Mesh)) continue;
            else if (motionKind !== 'none')
              driveShapeMotion(mesh, motionKind, time);
            else if (mesh.morphTargetInfluences?.length) {
              mesh.morphTargetInfluences[0] = Math.max(0, -effort);
              mesh.morphTargetInfluences[1] = Math.max(0, effort);
            }
        }
      },
    };
  } catch (error) {
    dispose();
    throw error;
  }
}
