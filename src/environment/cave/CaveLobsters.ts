import { blenderGeometry } from '../../creatures/lowPoly/blender/blenderGeometry';
import { rockLibraryGeometry } from '../shared/RockLibrary';
import { BLENDER_SMALL_MESHES_B7 } from '../../creatures/lowPoly/blender/smallMeshesB7';
import { benthicGait } from './BenthicGait';
import * as THREE from 'three';
import { organicTube, smoothed } from '../shared/organicGeometry';
import { spinyLobsterBody } from './SpinyLobster';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { SightCandidate } from '../../discovery/journal';
import { CAVE_SIGHTS } from '../../discovery/sights';
import type { PlayerPresence } from '../../fish/FishDiverReaction';

/**
 * v0.6 Pass 034/035: spiny lobsters peering out of the cave's cracks, built in code. Each has a
 * spiny reddish-brown carapace with two horns over stalked eyes, banded walking legs, a segmented
 * tail with pale spots and a tail fan, and two long, thick, banded antennae that sweep slowly.
 * When the swimmer comes close a lobster backs quickly into its crack, antennae flicking, and
 * creeps out again once they have gone. Two instanced draws for all of them (bodies, antennae).
 * v0.6 Pass 041: each lives in a den, a dark hole under a hood of rock ringed by stones, and
 * backs right into it out of sight (a third instanced draw for the dens). Owns its geometry and
 * materials.
 */
export const LOBSTER = {
  /** How far each lobster sits back into its crack (m), and how much further it retreats. */
  // v0.6 Pass 041: out, it sits at the mouth of its den; it backs into the dark, out of sight.
  inset: -0.1,
  retreat: 0.72,
  /** It retreats when the swimmer is within `wary` m; out again after they pass `easy`. */
  wary: 2.6,
  easy: 3.4,
  /** Retreat and emerge rates (fraction per second). */
  backRate: 3.5,
  outRate: 0.3,
  /** Antenna sweep: amplitude (radians) and rate (radians per second), calm and alarmed. */
  sweep: 0.22,
  rate: 0.9,
  alarmedRate: 4,
  /** Size multiplier on the authored body (about 0.45 m from horns to tail fan). */
  scale: 1.25,
} as const;

export interface LobsterSpot {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  /** Heading the lobster faces out of its crack (radians about y; 0 faces +z). */
  readonly yaw: number;
}

/** Positions, normals and a flat colour only (non-indexed), so every part merges. */
function part(
  g: THREE.BufferGeometry,
  r: number,
  gr: number,
  b: number,
): THREE.BufferGeometry {
  // V0.7 Pass 068: creased normals (smooth across gentle bends), kept through the merge.
  const out = smoothed(g);
  const n = out.getAttribute('position').count,
    c = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    c[i * 3] = r;
    c[i * 3 + 1] = gr;
    c[i * 3 + 2] = b;
  }
  out.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
  return out;
}
export function tinted(
  g: THREE.BufferGeometry,
  c: readonly [number, number, number],
): THREE.BufferGeometry {
  return part(g, c[0], c[1], c[2]);
}
export function merged(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const m = mergeGeometries(parts, false);
  parts.forEach((g) => g.dispose());
  if (!m) throw Error('Lobster could not be built');
  return m;
}
const SHELL = [0.55, 0.2, 0.1] as const,
  DARK = [0.38, 0.13, 0.07] as const,
  PALE = [0.86, 0.72, 0.5] as const,
  LEG = [0.78, 0.55, 0.28] as const;

/** A thin limb from a to b (a tapered cylinder). */
export function limb(
  a: THREE.Vector3,
  b: THREE.Vector3,
  r0: number,
  r1: number,
  color: readonly [number, number, number],
): THREE.BufferGeometry {
  const d = b.clone().sub(a),
    g = new THREE.CylinderGeometry(r1, r0, d.length(), 8, 1, false);
  g.translate(0, d.length() / 2, 0);
  g.applyQuaternion(
    new THREE.Quaternion().setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      d.normalize(),
    ),
  );
  g.translate(a.x, a.y, a.z);
  return part(g, color[0], color[1], color[2]);
}

type RGB = readonly [number, number, number];
/**
 * V0.7 Pass 078: one exoskeleton segment (podomere) from joint `a` to joint `b`, as a crustacean's
 * is: it leaves the previous segment through a narrow, darker articular membrane, swells into a
 * slightly flattened shaft, and ends in a flared, paler rim, the socket the next segment seats
 * into. Chained, the segments overlap at every joint like real articulation instead of meeting as
 * plain cylinders. Smooth, vertex-coloured, non-indexed (merges with the other parts).
 */
export function podomere(
  a: THREE.Vector3,
  b: THREE.Vector3,
  r0: number,
  r1: number,
  shell: RGB,
  rim: RGB = shell,
  membrane: RGB = [shell[0] * 0.55, shell[1] * 0.55, shell[2] * 0.55],
  sides = 8,
  bow = 0.06,
): THREE.BufferGeometry {
  const d = b.clone().sub(a),
    len = d.length(),
    dir = d.clone().normalize(),
    // A slight outward bow, so long segments are not ruler-straight.
    side = new THREE.Vector3(0, 1, 0).cross(dir),
    mid = a
      .clone()
      .lerp(b, 0.5)
      .addScaledVector(
        side.lengthSq() > 1e-8 ? side.normalize() : new THREE.Vector3(1, 0, 0),
        len * bow * 0.3,
      )
      .add(new THREE.Vector3(0, len * bow, 0)),
    radius = (u: number) => {
      const shaft = r0 + (r1 - r0) * u,
        neck = 0.7 + 0.3 * Math.min(1, u / 0.16),
        flare = 1 + 0.16 * Math.exp(-(((u - 0.9) / 0.06) ** 2));
      return shaft * neck * flare * (1 + 0.05 * Math.sin(u * Math.PI));
    };
  const g = smoothed(
      organicTube([a, mid, b], radius, 14, sides, 0.82),
      Math.PI / 2,
    ),
    pos = g.getAttribute('position'),
    col = new Float32Array(pos.count * 3),
    q = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    q.fromBufferAttribute(pos, i).sub(a);
    const u = Math.min(1, Math.max(0, q.dot(dir) / len)),
      m = Math.max(0, 1 - u / 0.14),
      r = Math.exp(-(((u - 0.92) / 0.05) ** 2)),
      speck = 0.92 + 0.08 * Math.sin(i * 12.9898);
    for (let k = 0; k < 3; k++)
      col[i * 3 + k] =
        (shell[k] * (1 - m - r) + membrane[k] * m + rim[k] * r) * speck;
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}
/** Podomeres along a chain of joints, tapering from `r0` to `r1`, alternately banded. */
export function articulated(
  joints: readonly THREE.Vector3[],
  r0: number,
  r1: number,
  shell: RGB,
  band: RGB,
  sides = 8,
): THREE.BufferGeometry[] {
  const n = joints.length - 1;
  return joints.slice(0, -1).map((j, i) =>
    podomere(
      j,
      // Each segment seats a little inside the previous one's flared rim.
      joints[i + 1].clone().lerp(j, i === n - 1 ? 0 : -0.04),
      r0 + ((r1 - r0) * i) / n,
      r0 + ((r1 - r0) * (i + 1)) / n,
      i % 2 ? band : shell,
      band,
      undefined,
      sides,
    ),
  );
}

/**
 * The two long antennae from a pivot at the head (origin), facing +z. V0.7 Pass 078: three thick,
 * spiny, articulated basal segments, then a long annulated whip (a continuous surface ringed every
 * centimetre, banded in groups), and a short pair of feelers.
 */
/** Pass B7: authored in Blender (tools/art/lowpoly/small_b7.py) in the same bounds and frame. */
export function lobsterAntennae(): THREE.BufferGeometry {
  return blenderGeometry(BLENDER_SMALL_MESHES_B7.lobsterAntennae);
}
/** The earlier code-built shape, kept for reference. */
export function lobsterAntennaeCoded(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    const base = [
      new THREE.Vector3(side * 0.02, 0, 0),
      new THREE.Vector3(side * 0.045, 0.022, 0.045),
      new THREE.Vector3(side * 0.072, 0.04, 0.095),
      new THREE.Vector3(side * 0.1, 0.05, 0.15),
    ];
    parts.push(...articulated(base, 0.017, 0.011, SHELL, PALE, 9));
    // Spines along the thick base, raked forward.
    for (let k = 0; k < 6; k++) {
      const s = Math.floor(k / 2),
        at = base[s].clone().lerp(base[s + 1], 0.35 + (k % 2) * 0.35),
        spine = new THREE.ConeGeometry(0.0035, 0.016, 5);
      spine.rotateX(0.5);
      spine.translate(at.x, at.y + 0.013 - s * 0.002, at.z);
      parts.push(part(spine, ...DARK));
    }
    // The whip: one smooth, ringed surface sweeping out and down.
    const whip = [
        base[3],
        new THREE.Vector3(side * 0.16, 0.062, 0.24),
        new THREE.Vector3(side * 0.28, 0.045, 0.42),
        new THREE.Vector3(side * 0.4, -0.01, 0.6),
      ],
      rings = 60,
      w = smoothed(
        organicTube(
          whip,
          (u) =>
            (0.0095 - 0.0072 * u) *
            (1 + 0.11 * Math.abs(Math.sin(u * Math.PI * rings))),
          rings * 3,
          6,
        ),
      ),
      wp = w.getAttribute('position'),
      wc = new Float32Array(wp.count * 3),
      q = new THREE.Vector3(),
      start = whip[0];
    for (let i = 0; i < wp.count; i++) {
      const u = Math.min(
          1,
          q.fromBufferAttribute(wp, i).distanceTo(start) / 0.62,
        ),
        c = Math.floor(u * 9) % 2 ? PALE : SHELL;
      wc.set([c[0], c[1], c[2]], i * 3);
    }
    w.setAttribute('color', new THREE.Float32BufferAttribute(wc, 3));
    parts.push(w);
    // A shorter pair of feelers between them.
    parts.push(
      ...articulated(
        [
          new THREE.Vector3(side * 0.008, -0.01, 0.01),
          new THREE.Vector3(side * 0.018, 0.0, 0.06),
          new THREE.Vector3(side * 0.03, 0.01, 0.11),
        ],
        0.0035,
        0.0018,
        LEG,
        PALE,
        6,
      ),
    );
  }
  return merged(parts);
}

/** v0.6 Pass 041: den size: the mouth's half-width and height, and its depth to the dark (m). */
export const DEN = { half: 0.32, high: 0.27, deep: 0.36, rim: 9 } as const;
/** Playtest: the boulder closing the back of each den (scale on the arch's width and height; depth m). */
export const DEN_CAP = { wide: 1.05, tall: 1.18, deep: 1.1 } as const;

/**
 * A lobster's den, facing +z with its mouth at z 0 and its floor at y 0: a lumpy hood of rock
 * arching over a dark hole that runs back `DEN.deep` m into the rock, closed by darkness, with
 * stones heaped round the mouth.
 */
/** Pass B7: authored in Blender (tools/art/lowpoly/small_b7.py) in the same bounds and frame. */
export function lobsterDen(): THREE.BufferGeometry {
  // Playtest: the authored den left gaps round the lobster. A soft library arch, fitted to the
  // den's own bounds and a little larger (so it roofs and walls the whole body), replaces it.
  const old = blenderGeometry(BLENDER_SMALL_MESHES_B7.lobsterDen);
  old.computeBoundingBox();
  const b = old.boundingBox!.clone();
  old.dispose();
  const size = b.getSize(new THREE.Vector3()).multiplyScalar(1.15),
    centre = b.getCenter(new THREE.Vector3()),
    g = rockLibraryGeometry({
      family: 'arch',
      variant: 2,
      palette: 'cave',
      nonIndexed: true,
    });
  g.computeBoundingBox();
  const a = g.boundingBox!,
    s = a.getSize(new THREE.Vector3());
  g.translate(-(a.min.x + a.max.x) / 2, -a.min.y, -(a.min.z + a.max.z) / 2);
  g.scale(size.x / s.x, size.y / s.y, size.z / s.z);
  g.translate(centre.x, b.min.y - 0.02, centre.z);
  // Playtest: the arch is open at the back, so the den's darkness (and the lobster backing into it)
  // showed through from behind. A boulder heaped against the back closes it, wider and taller than
  // the arch's passage and deep enough to swallow a fully retreated lobster.
  const cap = rockLibraryGeometry({
    family: 'boulder',
    variant: 1,
    palette: 'cave',
    nonIndexed: true,
  });
  cap.computeBoundingBox();
  const c = cap.boundingBox!,
    cs = c.getSize(new THREE.Vector3());
  cap.translate(-(c.min.x + c.max.x) / 2, -c.min.y, -(c.min.z + c.max.z) / 2);
  cap.scale(
    (size.x * DEN_CAP.wide) / cs.x,
    (size.y * DEN_CAP.tall) / cs.y,
    DEN_CAP.deep / cs.z,
  );
  cap.translate(centre.x, b.min.y - 0.02, b.min.z - DEN_CAP.deep * 0.3);
  const parts = [g, cap].map((p) => {
    for (const name of Object.keys(p.attributes))
      if (!['position', 'normal', 'color'].includes(name))
        p.deleteAttribute(name);
    return p;
  });
  const den = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  if (!den) throw Error('Lobster den could not be built');
  den.computeVertexNormals();
  return den;
}
/**
 * Playtest: the back of a den, filled with darkness (in the den's frame: mouth at z 0, floor at
 * y 0), from a little inside the mouth through the far side of the arch, so a lobster backing in
 * fades into black rather than out of the far opening.
 */
export function denDarkness(): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(DEN.half * 2.2, DEN.high * 1.3, 0.7);
  g.translate(0, (DEN.high * 1.3) / 2 - 0.02, -0.1 - 0.35);
  return g;
}
interface Lobster {
  readonly spot: LobsterSpot;
  readonly phase: number;
  /** How far out of its crack it is (1 out, 0 tucked in). */
  out: number;
  wary: boolean;
}

export class CaveLobsters {
  readonly root = new THREE.Group();
  readonly sightings: SightCandidate[] = [];
  private readonly gait: THREE.InstancedBufferAttribute;
  private readonly bodyMaterial: THREE.MeshStandardMaterial;
  private readonly bodies: THREE.InstancedMesh;
  private readonly antennae: THREE.InstancedMesh;
  private readonly dens: THREE.InstancedMesh;
  /** Playtest: darkness filling the back of each den, which the lobster backs into. */
  private readonly darkness: THREE.InstancedMesh;
  private readonly darkMaterial = new THREE.MeshBasicMaterial({
    color: 0x000000,
  });
  private readonly lobsters: Lobster[] = [];
  private readonly material = new THREE.MeshStandardMaterial({
    name: 'Spiny lobster',
    vertexColors: true,
    roughness: 0.55,
  });
  private readonly m = new THREE.Matrix4();
  private readonly head = new THREE.Matrix4().makeTranslation(0, 0.1, 0.17);
  /** Fits the long authored feelers beneath the den roof without changing the lobster body. */
  private readonly antennaFit = new THREE.Matrix4().makeScale(0.82, 0.82, 0.68);
  private readonly sway = new THREE.Matrix4();
  private readonly scratch = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly e = new THREE.Euler();
  private readonly at = new THREE.Vector3();
  private readonly size = new THREE.Vector3().setScalar(LOBSTER.scale);
  private time = 0;
  private disposed = false;

  constructor(spots: readonly LobsterSpot[]) {
    this.root.name = 'Spiny lobsters';
    this.bodyMaterial = this.material.clone();
    benthicGait(this.bodyMaterial, 0.07);
    this.gait = new THREE.InstancedBufferAttribute(
      new Float32Array(spots.length * 2),
      2,
    );
    this.bodies = new THREE.InstancedMesh(
      // v0.6 Pass 053: the rebuilt spiny lobster.
      spinyLobsterBody(),
      this.bodyMaterial,
      spots.length,
    );
    this.bodies.name = 'Lobster bodies';
    this.bodies.geometry.setAttribute('legGait', this.gait);
    this.antennae = new THREE.InstancedMesh(
      lobsterAntennae(),
      this.material,
      spots.length,
    );
    this.antennae.name = 'Lobster antennae';
    this.dens = new THREE.InstancedMesh(
      lobsterDen(),
      this.material,
      spots.length,
    );
    this.dens.name = 'Lobster dens';
    this.darkness = new THREE.InstancedMesh(
      denDarkness(),
      this.darkMaterial,
      spots.length,
    );
    this.darkness.name = 'Lobster den darkness';
    spots.forEach((spot, i) => {
      this.e.set(0, spot.yaw, 0);
      this.q.setFromEuler(this.e);
      this.at.set(spot.x, spot.y - 0.02, spot.z);
      this.m.compose(this.at, this.q, this.size.set(1, 1, 1));
      this.dens.setMatrixAt(i, this.m);
      this.darkness.setMatrixAt(i, this.m);
    });
    this.darkness.instanceMatrix.needsUpdate = true;
    this.size.setScalar(LOBSTER.scale);
    this.dens.instanceMatrix.needsUpdate = true;
    spots.forEach((spot, i) => {
      this.lobsters.push({ spot, phase: i * 1.9, out: 1, wary: false });
      this.sightings.push({
        id: CAVE_SIGHTS.lobster.id,
        label: CAVE_SIGHTS.lobster.label,
        position: { x: spot.x, y: spot.y + 0.1, z: spot.z },
        radius: 0.7,
      });
    });
    this.place();
    this.root.add(this.bodies, this.antennae, this.dens, this.darkness);
  }
  /** Pose every lobster: how far out of its crack, a slight bob, and its antennae's sweep. */
  private place(): void {
    const t = this.time;
    this.lobsters.forEach((l, i) => {
      const s = l.spot,
        back = LOBSTER.inset + LOBSTER.retreat * (1 - l.out),
        bob = 0.004 * Math.sin(t * 1.3 + l.phase);
      this.e.set(-0.08, s.yaw, 0);
      this.q.setFromEuler(this.e);
      this.at.set(
        s.x - Math.sin(s.yaw) * back,
        s.y + bob,
        s.z - Math.cos(s.yaw) * back,
      );
      this.m.compose(this.at, this.q, this.size);
      this.gait.setXY(
        i,
        t * (l.wary ? 15 : 6) + l.phase,
        l.out > 0.01 && l.out < 0.99 ? 1 : 0,
      );
      this.bodies.setMatrixAt(i, this.m);
      const rate = l.wary ? LOBSTER.alarmedRate : LOBSTER.rate,
        a = LOBSTER.sweep * Math.sin(t * rate + l.phase),
        lift = 0.12 * Math.sin(t * rate * 0.7 + l.phase * 2);
      this.e.set(lift, a, 0);
      this.sway.makeRotationFromEuler(this.e);
      this.scratch
        .multiplyMatrices(this.m, this.head)
        .multiply(this.sway)
        .multiply(this.antennaFit);
      this.antennae.setMatrixAt(i, this.scratch);
    });
    this.bodies.instanceMatrix.needsUpdate = true;
    this.gait.needsUpdate = true;
    this.antennae.instanceMatrix.needsUpdate = true;
  }
  /** Back into the crack when the swimmer comes close, out again slowly; on simulation time. */
  update(
    dt: number,
    active: boolean,
    reducedMotion: boolean,
    player: PlayerPresence,
  ): void {
    if (this.disposed || !active || !(dt > 0)) return;
    const step = Math.min(dt, 0.1);
    if (!reducedMotion) this.time += step;
    const p = player.position;
    for (const l of this.lobsters) {
      const d = Math.hypot(p.x - l.spot.x, p.y - l.spot.y, p.z - l.spot.z);
      if (player.active && d < LOBSTER.wary) l.wary = true;
      else if (!player.active || d > LOBSTER.easy) l.wary = false;
      l.out = l.wary
        ? Math.max(0, l.out - LOBSTER.backRate * step)
        : Math.min(1, l.out + LOBSTER.outRate * step);
    }
    this.place();
  }
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.root.removeFromParent();
    this.root.clear();
    this.bodies.geometry.dispose();
    this.antennae.geometry.dispose();
    this.dens.geometry.dispose();
    this.darkness.geometry.dispose();
    this.darkMaterial.dispose();
    this.darkness.dispose();
    this.bodies.dispose();
    this.antennae.dispose();
    this.dens.dispose();
    this.material.dispose();
    this.bodyMaterial.dispose();
    this.sightings.length = 0;
  }
}
