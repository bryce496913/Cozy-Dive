import * as THREE from 'three';
import {
  distantShape,
  plantShapeId,
  type DistantId,
} from '../environment/shared/distantShape';
import type { Bounds } from '../config/world';
import { GrowthVisibility, type SceneryBatch } from './StaticInstances';
import { SceneryTiles } from './SceneryTiles';

/** How a place's repeated props are drawn, by the name of their instanced mesh. */
export type PropPlan = Readonly<
  Record<
    string,
    {
      /**
       * The light shape for copies that are small on screen; none: only culled. `plant`: that of
       * the library plant the model is.
       */
      readonly far?: DistantId | 'plant';
      /** Its owner poses its copies afresh each frame. */
      readonly moving?: boolean;
    }
  >
>;
export interface SceneryOptions {
  readonly props: PropPlan;
  /** One-piece models to cut into tiles (by mesh name), and how large (m). */
  readonly tiles?: readonly string[];
  readonly cell?: number;
  /**
   * Every place the eye can be: what faces away from all of it is left out of the tiles. Not given
   * where the place is also looked into from outside.
   */
  readonly swim?: Bounds;
}

/**
 * Model and performance pass: draws only what can be seen of a place's props and terrain. Made once
 * the place is complete (after its animals have chosen their homes among the full models, before
 * the warm-up): each batch of props is culled copy by copy, small distant copies wear their light
 * shape, and large one-piece models are cut into tiles. What is near and in view is drawn exactly
 * as before. Owns the light shapes and the tiles.
 */
export class Scenery {
  private readonly shapes: THREE.BufferGeometry[] = [];
  private readonly visibility: GrowthVisibility;
  readonly tiles?: SceneryTiles;
  constructor(
    roots: readonly THREE.Object3D[],
    { props, tiles, cell = 20, swim }: SceneryOptions,
    batches: readonly (THREE.InstancedMesh | SceneryBatch)[] = [],
  ) {
    const found: SceneryBatch[] = [],
      large: THREE.Mesh[] = [],
      shapes = new Map<string, THREE.BufferGeometry>();
    for (const root of roots)
      root.traverse((o) => {
        if (o instanceof THREE.InstancedMesh) {
          if (!Object.hasOwn(props, o.name)) return;
          const { far, moving } = props[o.name],
            near = o.geometry as THREE.BufferGeometry;
          // Such data belongs to a copy's place in the mesh, which packing changes.
          if (
            Object.values(near.attributes).some(
              (a) => a instanceof THREE.InstancedBufferAttribute,
            )
          )
            throw Error(`${o.name} has data of its own for each copy`);
          let shape: THREE.BufferGeometry | undefined;
          if (far) {
            const key = near.uuid;
            shape = shapes.get(key);
            if (!shape) {
              shapes.set(
                key,
                (shape = distantShape(
                  far === 'plant' ? plantShapeId(near) : far,
                  near,
                )),
              );
              this.shapes.push(shape);
            }
          }
          found.push({ mesh: o, far: shape, moving });
        } else if (o instanceof THREE.Mesh && tiles?.includes(o.name))
          large.push(o);
      });
    this.visibility = new GrowthVisibility([...found, ...batches]);
    if (large.length)
      this.tiles = new SceneryTiles(large, {
        cell,
        eye:
          swim &&
          new THREE.Box3(
            new THREE.Vector3(swim.min.x, swim.min.y, swim.min.z),
            new THREE.Vector3(swim.max.x, swim.max.y, swim.max.z),
          ),
      });
  }
  /** Show one copy of every shape for the warm-up; the next `update` packs them again. */
  prime(): void {
    this.visibility.prime();
  }
  /** `unculled` draws every copy (comparisons). */
  update(camera: THREE.Camera, unculled = false): void {
    this.visibility.update(camera, unculled);
  }
  dispose(): void {
    this.visibility.dispose();
    this.tiles?.dispose();
    this.shapes.forEach((g) => g.dispose());
    this.shapes.length = 0;
  }
}
