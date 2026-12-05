import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CREVICE, type PassageFrame } from '../../config/passage';
import { Crevice } from './Crevice';
import { createRockGeometry } from '../RockGeometry';
import { rockCollider } from '../rockCollider';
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
export function creviceMouth(frame: PassageFrame, inward: 1 | -1): SecretMouth {
  const crevice = new Crevice(),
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

/**
 * Playtest: the crevice's boulder formation round a vertical shaft (the kelp forest's sinkhole
 * down to the shipwreck): the same rock, stacked in a jumble round its rim with a low overhang
 * across one side, leaving the shaft itself open. Solid where drawn.
 */
export function sinkholeFormation(
  x: number,
  z: number,
  radius: number,
  floor: (x: number, z: number) => number,
): SecretMouth {
  const root = new THREE.Group(),
    rock = new THREE.MeshStandardMaterial({
      color: 0x6f7f78,
      roughness: 0.96,
      vertexColors: true,
      metalness: 0,
    }),
    geometries: THREE.BufferGeometry[] = [],
    colliders: ConvexCollider[] = [],
    box = new THREE.Box3(),
    size = new THREE.Vector3(),
    centre = new THREE.Vector3();
  root.name = 'Sinkhole formation';
  // Boulders round the rim: angle, distance out from the rim, footprint, height, how far up.
  const ring = 9,
    place = (
      cx: number,
      cz: number,
      w: number,
      h: number,
      d: number,
      y0: number,
      seed: number,
    ) => {
      const g = createRockGeometry(seed, seed % 4);
      g.computeBoundingBox();
      box.copy(g.boundingBox!);
      box.getSize(size);
      box.getCenter(centre);
      const mesh = new THREE.Mesh(g, rock);
      mesh.scale.set(w / size.x, h / size.y, d / size.z);
      mesh.rotation.y = seed * 1.3;
      mesh.position.set(
        cx - centre.x * mesh.scale.x,
        y0 + h / 2 - centre.y * mesh.scale.y,
        cz - centre.z * mesh.scale.z,
      );
      mesh.updateMatrix();
      mesh.matrixAutoUpdate = false;
      colliders.push(rockCollider(g, mesh.matrix));
      geometries.push(g);
      root.add(mesh);
    };
  for (let k = 0; k < ring; k++) {
    const a = (k / ring) * Math.PI * 2 + 0.3,
      out = radius + 1.0 + (k % 3) * 0.35,
      cx = x + Math.cos(a) * out,
      cz = z + Math.sin(a) * out,
      base = floor(cx, cz) - 0.3,
      h = 1.6 + ((k * 5) % 4) * 0.45;
    place(cx, cz, 1.7, h, 1.4, base, 7301 + k);
    // A second, smaller stone stacked on every other one.
    if (k % 2 === 0) place(cx, cz, 1.2, 0.9, 1.1, base + h - 0.35, 7401 + k);
  }
  // A low overhang across one side, resting on two of the rim boulders, the shaft left open.
  const a = 0.3 + (2 / ring) * Math.PI * 2,
    ox = x + Math.cos(a) * (radius + 1.4),
    oz = z + Math.sin(a) * (radius + 1.4);
  place(ox, oz, 3.2, 0.9, 1.6, floor(ox, oz) + 2.1, 7501);
  return {
    root,
    colliders,
    dispose: () => {
      root.removeFromParent();
      geometries.forEach((g) => g.dispose());
      rock.dispose();
    },
  };
}
