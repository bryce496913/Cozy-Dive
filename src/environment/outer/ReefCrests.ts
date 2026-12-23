import * as THREE from 'three';
import type { Vec3 } from '../../config/world';
import { softCoral } from '../wreck/WreckGrowth';
import { placementMatrix } from './OuterReef';
import type { ReefPlacement } from './OuterReefLayout';

/**
 * Astra A11B: soft corals along the bare crests of the reef's biggest rocks. The gardens fill the
 * ledges and the foot of each head, which left the tops, the part seen first against the water,
 * as smooth stone. They stand only on rock that is drawn bare, away from the rare miniatures, and
 * like the reef's other soft corals they are not solid: no channel or clearance changes.
 */
export const REEF_CRESTS = {
  seed: 111401,
  /** Rocks at least this wide (m) have crests worth dressing. */
  width: 1.9,
  /** Tries and colonies per rock, and how far apart the colonies stand (m). */
  tries: 26,
  each: 7,
  spacing: 0.5,
  size: [0.75, 1.45],
  /** Clear of a miniature's home by this much (m): nothing new stands in its sight lines. */
  clearance: 2,
  palette: [
    [1.5, 0.72, 0.56],
    [1.45, 0.6, 0.92],
    [1.5, 1.08, 0.5],
    [1.05, 0.72, 1.35],
  ],
} as const;

export interface CrestSeat {
  readonly at: THREE.Vector3;
  readonly normal: THREE.Vector3;
}
/** Grid (m) in which growth already standing on the reef is noted. */
const CELL = 0.25;
const cell = (x: number, y: number, z: number) =>
  `${Math.round(x / CELL)},${Math.round(y / CELL)},${Math.round(z / CELL)}`;

/**
 * Seats on the rocks' bare crests, in a stable order. `rock` gives a rock template's drawn
 * geometry; `grown` is everything the gardens put on the reef.
 */
export function* crestSeats(
  placements: readonly ReefPlacement[],
  rock: (template: number) => THREE.BufferGeometry | undefined,
  grown: THREE.Object3D | undefined,
  keepClear: readonly Readonly<Vec3>[],
): Generator<void, CrestSeat[]> {
  const c = REEF_CRESTS,
    seats: CrestSeat[] = [],
    taken = new Set<string>(),
    v = new THREE.Vector3(),
    ray = new THREE.Raycaster(),
    down = new THREE.Vector3(0, -1, 0),
    material = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
  grown?.updateWorldMatrix(true, true);
  const garden: THREE.Mesh[] = [];
  grown?.traverse((o) => {
    if (o instanceof THREE.Mesh && !(o instanceof THREE.InstancedMesh))
      garden.push(o);
  });
  for (const o of garden) {
    const p = (o.geometry as THREE.BufferGeometry).getAttribute('position');
    // One vertex of each face is plenty at this grid.
    for (let i = 0; i < p.count; i += 3) {
      if (i % 3000 === 0) yield;
      v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld);
      taken.add(cell(v.x, v.y, v.z));
    }
  }
  const colonies = placements.filter(
    (p) =>
      p.family === 'branching' ||
      p.family === 'massive' ||
      p.family === 'plate' ||
      p.family === 'soft' ||
      p.family === 'fan',
  );
  let s: number = c.seed;
  const rand = () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
  for (const p of placements) {
    const geometry = p.family === 'rock' ? rock(p.template) : undefined;
    if (!geometry || Math.max(p.scale.x, p.scale.z) < c.width) continue;
    const mesh = new THREE.Mesh(geometry, material);
    mesh.matrixWorld.copy(placementMatrix(p));
    let here = 0;
    yield;
    for (let i = 0; i < c.tries && here < c.each; i++) {
      const a = rand() * Math.PI * 2,
        r = Math.sqrt(rand()) * 0.36;
      ray.set(
        v.set(
          p.position.x + Math.sin(a) * r * p.scale.x,
          p.position.y + p.scale.y + 1,
          p.position.z + Math.cos(a) * r * p.scale.z,
        ),
        down,
      );
      const hit = ray.intersectObject(mesh, false)[0];
      if (!hit?.face) continue;
      const at = hit.point,
        normal = hit.face.normal
          .clone()
          .applyNormalMatrix(
            new THREE.Matrix3().getNormalMatrix(mesh.matrixWorld),
          );
      if (
        normal.y < 0.55 ||
        // The crest, not the skirt.
        at.y < p.position.y + p.scale.y * 0.2 ||
        [1, 2].some((h) =>
          [-0.5, 0.5].some((x) =>
            [-0.5, 0.5].some((z) =>
              taken.has(
                cell(at.x + x * CELL, at.y + h * CELL, at.z + z * CELL),
              ),
            ),
          ),
        ) ||
        colonies.some(
          (o) =>
            Math.hypot(o.position.x - at.x, o.position.z - at.z) <
            0.2 + 0.3 * o.scale.x,
        ) ||
        keepClear.some(
          (k) => Math.hypot(k.x - at.x, k.y - at.y, k.z - at.z) < c.clearance,
        ) ||
        seats.some((o) => o.at.distanceTo(at) < c.spacing)
      )
        continue;
      seats.push({ at: at.clone(), normal });
      here++;
    }
  }
  material.dispose();
  return seats;
}

/** One instanced draw. Owns its geometry and material. */
export class ReefCrests {
  readonly mesh: THREE.InstancedMesh;
  constructor(seats: readonly CrestSeat[]) {
    const c = REEF_CRESTS,
      m = new THREE.Matrix4(),
      q = new THREE.Quaternion(),
      turn = new THREE.Quaternion(),
      up = new THREE.Vector3(0, 1, 0),
      n = new THREE.Vector3(),
      colour = new THREE.Color();
    this.mesh = new THREE.InstancedMesh(
      softCoral(5, 0),
      new THREE.MeshStandardMaterial({
        name: 'Reef crest soft corals',
        vertexColors: true,
        flatShading: true,
        roughness: 0.75,
      }),
      seats.length,
    );
    this.mesh.name = 'Reef crest soft corals';
    seats.forEach(({ at, normal }, i) => {
      // Growing up towards the light more than out of the rock.
      n.copy(normal).lerp(up, 0.6).normalize();
      const k = (Math.sin(at.x * 12.9 + at.z * 78.2) + 1) / 2;
      q.setFromUnitVectors(up, n).multiply(
        turn.setFromAxisAngle(up, k * Math.PI * 2),
      );
      const size = c.size[0] + (c.size[1] - c.size[0]) * k;
      this.mesh.setMatrixAt(
        i,
        m.compose(at, q, n.setScalar(size)).multiply(SUNK),
      );
      // Neighbours share a colour, so each crest reads as one community.
      const tone =
        c.palette[
          Math.abs(Math.floor(at.x / 4) + 3 * Math.floor(at.z / 4)) %
            c.palette.length
        ];
      this.mesh.setColorAt(i, colour.setRGB(tone[0], tone[1], tone[2]));
    });
    this.mesh.computeBoundingSphere();
  }
  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
    this.mesh.dispose();
  }
}
/** Its holdfast a little into the rock. */
const SUNK = new THREE.Matrix4().makeTranslation(0, -0.02, 0);
