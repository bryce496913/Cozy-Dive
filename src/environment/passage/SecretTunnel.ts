import type { StrataName } from '../shared/Strata';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CREVICE, type PassageFrame } from '../../config/passage';
import { Crevice } from './Crevice';
import type { ConvexCollider } from '../../player/collision';
import { rockLibraryGeometry, type RockPalette } from '../shared/RockLibrary';
import { rockMaterial } from '../shared/RockSurface';
import { mouthArch } from '../shared/MouthArch';

/** Playtest: the secret tunnel's mouth: a ring of rock round a short tube of darkness. */
const RING = { radius: 1.75, stones: 11, size: 1.25 };
const TUBE = { radius: 1.2, length: 3.2 };

export interface SecretMouth {
  readonly root: THREE.Group;
  /** Playtest: the formation's solid rock in the world (empty for the decorative ring). */
  readonly colliders: readonly ConvexCollider[];
  dispose(): void;
}

/** A convex collider moved by a rigid transform (rotation and translation, no scale). */
function movedCollider(c: ConvexCollider, m: THREE.Matrix4): ConvexCollider {
  const rot = new THREE.Matrix3().setFromMatrix4(m),
    t = new THREE.Vector3().setFromMatrixPosition(m),
    n = new THREE.Vector3(),
    lo = new THREE.Vector3(Infinity, Infinity, Infinity),
    hi = new THREE.Vector3(-Infinity, -Infinity, -Infinity),
    corner = new THREE.Vector3();
  for (const x of [c.min.x, c.max.x])
    for (const y of [c.min.y, c.max.y])
      for (const z of [c.min.z, c.max.z]) {
        corner.set(x, y, z).applyMatrix4(m);
        lo.min(corner);
        hi.max(corner);
      }
  return {
    planes: c.planes.map((p) => {
      n.set(p.x, p.y, p.z).applyMatrix3(rot);
      return { x: n.x, y: n.y, z: n.z, offset: p.offset + n.dot(t) };
    }),
    min: { x: lo.x, y: lo.y, z: lo.z },
    max: { x: hi.x, y: hi.y, z: hi.z },
  };
}

/**
 * The full aquarium tunnel entrance, aligned to a secret-passage frame. This is used where the
 * ice shortcut reaches the outer reef so that every onward tunnel there has the same grounded
 * boulder outcrop, lined channel and soft darkness as the aquarium entrance.
 */
export function creviceMouth(
  frame: PassageFrame,
  inward: 1 | -1,
  strata: StrataName = 'reef',
): SecretMouth {
  const crevice = new Crevice(strata),
    root = crevice.root,
    f = new THREE.Vector3(frame.forward.x, 0, frame.forward.z)
      .normalize()
      .multiplyScalar(inward),
    // The stock crevice opens along local +x; its channel runs in the opposite direction.
    yaw = Math.atan2(f.z, -f.x),
    localMouth = new THREE.Vector3(
      CREVICE.mouthX,
      CREVICE.centre.y,
      CREVICE.centre.z,
    ).applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
  root.name = 'Tunnel mouth';
  root.rotation.y = yaw;
  root.position.set(
    frame.origin.x - localMouth.x,
    frame.origin.y - localMouth.y,
    frame.origin.z - localMouth.z,
  );
  root.updateMatrixWorld(true);
  return {
    root,
    // Playtest: the formation is solid where it is drawn (its boulders and channel walls).
    colliders: crevice.colliders.map((c) => movedCollider(c, root.matrixWorld)),
    dispose: () => crevice.dispose(),
  };
}

/**
 * A small tunnel mouth at `frame.origin`, its dark tube running `inward` (+1: along the frame's
 * forward, the way into the tunnel; -1: against it, back into a cliff the swimmer comes out of).
 * Stones ring the mouth and roof the tube; none is laid below `floor`.
 */
export function secretMouth(
  frame: PassageFrame,
  inward: 1 | -1,
  palette: RockPalette,
  floor: (x: number, z: number) => number,
  options: {
    readonly stoneScale?: number;
    readonly roof?: boolean;
    /** Use the same continuous bedded-rock formation as the full-size world tunnels. */
    readonly arch?: boolean;
  } = {},
): SecretMouth {
  const o = new THREE.Vector3(frame.origin.x, frame.origin.y, frame.origin.z),
    f = new THREE.Vector3(frame.forward.x, 0, frame.forward.z)
      .normalize()
      .multiplyScalar(inward),
    side = new THREE.Vector3(-f.z, 0, f.x),
    up = new THREE.Vector3(0, 1, 0),
    parts: THREE.BufferGeometry[] = [],
    m = new THREE.Matrix4(),
    q = new THREE.Quaternion(),
    p = new THREE.Vector3();
  const stoneScale = options.stoneScale ?? 1,
    stone = (at: THREE.Vector3, size: number, k: number) => {
      size *= stoneScale;
      if (at.y < floor(at.x, at.z) - size * 0.3) return;
      const g = rockLibraryGeometry({
        family: (['boulder', 'layered', 'chiselled'] as const)[k % 3],
        variant: k,
        palette,
        nonIndexed: true,
      });
      g.computeBoundingBox();
      const b = g.boundingBox!,
        s = size / Math.max(1e-6, b.max.x - b.min.x);
      q.setFromEuler(new THREE.Euler(0.3 * (k % 3), k * 1.7, 0.2 * (k % 2)));
      m.compose(at, q, new THREE.Vector3(s, s * 0.8, s));
      g.applyMatrix4(m);
      for (const name of Object.keys(g.attributes))
        if (!['position', 'normal', 'color'].includes(name))
          g.deleteAttribute(name);
      parts.push(g);
    };
  if (!options.arch)
    for (let k = 0; k < RING.stones; k++) {
      const a = (k / RING.stones) * Math.PI * 2;
      p.copy(o)
        .addScaledVector(side, Math.cos(a) * RING.radius)
        .addScaledVector(up, Math.sin(a) * RING.radius);
      stone(p.clone(), RING.size * (0.85 + 0.3 * ((k * 7) % 5) * 0.2), k);
    }
  // A mound roofing the tube where the mouth is freestanding. Wall-mounted mouths can omit it:
  // the ring still fully dresses the opening without filling the route with overlapping boulders.
  if (!options.arch && options.roof !== false)
    for (let k = 0; k < 4; k++) {
      p.copy(o)
        .addScaledVector(f, 0.8 + k * 0.8)
        .addScaledVector(up, TUBE.radius + 0.3)
        .addScaledVector(side, (k % 2 ? 0.5 : -0.5) * TUBE.radius);
      stone(p.clone(), RING.size * 1.6, 20 + k);
    }
  let rocks: THREE.BufferGeometry;
  if (options.arch) {
    // Build in the arch's native z-facing frame, then turn its opening toward the room while the
    // dark tube continues in `f` behind it.
    rocks = mouthArch({ x: 0, y: 0, radius: 1.35 }, 0, -1, {
      stone:
        palette === 'cave'
          ? [0.44, 0.4, 0.31]
          : palette === 'wreck'
            ? [0.3, 0.28, 0.25]
            : [0.25, 0.27, 0.3],
      silt: palette === 'cave' ? 0.3 : 0.12,
      reach: 2.45,
      proud: 0.78,
      seed: 23604,
    });
    const outward = f.clone().negate(),
      yaw = Math.atan2(-outward.x, -outward.z);
    rocks.applyMatrix4(new THREE.Matrix4().makeRotationY(yaw));
    rocks.translate(o.x, o.y, o.z);
  } else rocks = mergeGeometries(parts)!;
  parts.forEach((g) => g.dispose());
  const rock = rockMaterial(),
    dark = new THREE.MeshBasicMaterial({
      color: 0x000000,
      side: THREE.BackSide,
      fog: false,
    }),
    tube = new THREE.CylinderGeometry(
      TUBE.radius,
      TUBE.radius * 0.7,
      TUBE.length,
      14,
      1,
      false,
    ),
    root = new THREE.Group(),
    tubeMesh = new THREE.Mesh(tube, dark);
  // The tube's axis along `f`, from the mouth inward (closed at its far end).
  tube.rotateX(-Math.PI / 2);
  tube.translate(0, 0, TUBE.length / 2);
  tubeMesh.position.copy(o);
  tubeMesh.lookAt(o.clone().add(f));
  root.add(new THREE.Mesh(rocks, rock), tubeMesh);
  root.name = 'Secret tunnel mouth';
  return {
    root,
    colliders: [],
    dispose: () => {
      root.removeFromParent();
      rocks.dispose();
      tube.dispose();
      rock.dispose();
      dark.dispose();
    },
  };
}

/** The swimmer's way into a linking tunnel: from this far out in front of its mouth (m)… */
const APPROACH_OUT = 6;
/** …to this far inside (past the deep swap), and this wide and tall either side of the bore. */
const APPROACH_IN = 3.3;
const APPROACH_HALF = 1.5;
/** Only scattered scenery is cleared: anything bigger than this (walls, terrain) is left. */
const APPROACH_SMALL = 9;

/** The box (world axes; every link faces along x or z) a swimmer passes through into a tunnel. */
export function approachBox(frame: PassageFrame, inward: 1 | -1): THREE.Box3 {
  const fx = frame.forward.x * inward,
    fz = frame.forward.z * inward,
    o = frame.origin,
    a = new THREE.Vector3(
      o.x - fx * APPROACH_OUT,
      o.y,
      o.z - fz * APPROACH_OUT,
    ),
    b = new THREE.Vector3(o.x + fx * APPROACH_IN, o.y, o.z + fz * APPROACH_IN),
    side = new THREE.Vector3(Math.abs(fz), 0, Math.abs(fx)).multiplyScalar(
      APPROACH_HALF,
    );
  return new THREE.Box3(
    a
      .clone()
      .min(b)
      .sub(side)
      .setY(o.y - 1.3),
    a
      .clone()
      .max(b)
      .add(side)
      .setY(o.y + 1.6),
  );
}

/**
 * Playtest: rocks a world scattered before its linking tunnel was cut blocked the way in. Every
 * small collider in the tunnel's approach is dropped, and every small mesh there hidden (it
 * stays owned, and disposed, by whatever built it). The tunnel's own formation is left alone.
 */
/** Hide (scale to nothing) each small instance of `o` whose bounds reach into `box`. */
function hideInstancesIn(o: THREE.InstancedMesh, box: THREE.Box3): void {
  if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
  const local = o.geometry.boundingBox!,
    m = new THREE.Matrix4(),
    world = new THREE.Box3(),
    size = new THREE.Vector3(),
    none = new THREE.Matrix4().makeScale(0, 0, 0);
  let changed = false;
  for (let i = 0; i < o.count; i++) {
    o.getMatrixAt(i, m);
    m.premultiply(o.matrixWorld);
    world.copy(local).applyMatrix4(m);
    if (world.isEmpty() || world.getSize(size).length() > APPROACH_SMALL * 1.5)
      continue;
    if (!world.intersectsBox(box)) continue;
    o.setMatrixAt(i, none);
    changed = true;
  }
  if (changed) {
    o.instanceMatrix.needsUpdate = true;
    o.computeBoundingSphere();
  }
}

export function clearApproach(
  root: THREE.Object3D,
  colliders: readonly ConvexCollider[],
  mouth: SecretMouth,
  frame: PassageFrame,
  inward: 1 | -1,
): ConvexCollider[] {
  const box = approachBox(frame, inward),
    mesh = new THREE.Box3(),
    size = new THREE.Vector3(),
    own = new Set(mouth.colliders);
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    if (o === mouth.root || !(o instanceof THREE.Mesh)) return;
    if (o instanceof THREE.SkinnedMesh) return;
    let inside = false;
    mouth.root.traverse((m) => {
      if (m === o) inside = true;
    });
    if (inside) return;
    if (o instanceof THREE.InstancedMesh) {
      // Instanced rocks lose their colliders in the approach like any other small piece, so the
      // instances there go too (one left drawn would be a rock the swimmer passes straight through).
      hideInstancesIn(o, box);
      return;
    }
    mesh.setFromObject(o);
    if (mesh.isEmpty() || mesh.getSize(size).length() > APPROACH_SMALL * 1.5)
      return;
    if (mesh.intersectsBox(box)) o.visible = false;
  });
  return colliders.filter((c) => {
    if (own.has(c)) return true;
    const big =
      Math.hypot(c.max.x - c.min.x, c.max.y - c.min.y, c.max.z - c.min.z) >
      APPROACH_SMALL * 1.5;
    return (
      big ||
      c.max.x < box.min.x ||
      c.min.x > box.max.x ||
      c.max.y < box.min.y ||
      c.min.y > box.max.y ||
      c.max.z < box.min.z ||
      c.min.z > box.max.z
    );
  });
}
