import { terrainSurface } from '../shared/TerrainFacets';
import * as THREE from 'three';
import { WATER_PROFILES } from '../../config/waterProfiles';
import { LIGHT_BEAMS, OUTER_BEAM_TILT } from '../../config/lightBeams';
import { beamGeometry, beamMaterial } from '../shared/LightBeam';
import { OUTER, TUNNEL_FRAME } from '../../config/passage';
import type { ConvexCollider } from '../../player/collision';
import { boxCollider } from '../passage/Crevice';
import { rockCollider } from '../rockCollider';
import { mouthArch } from '../shared/MouthArch';
import { SHELF_EDGE_Z, channelWeight, seabedHeight } from './OuterTerrain';
/** How far either side of a step its two rows sit (m). */
const EDGE_SPLIT = 0.01;
/** Playtest: metres between the outer wall's rows of vertices (the drop-off is steep). */
export const WALL_ROW = 0.5;

/**
 * v0.4 Pass 023: the outer waters, first version. A dark winding tunnel through a cliff, starting
 * where the tank's crevice channel ends, opens onto open water above a sand plain. This is the
 * placeholder Pass 024 replaces with the full reef: just enough to prove the passage, the world
 * swap, collision and memory. Built in code; owns and disposes everything it creates.
 */
export const OUTER_LAYOUT = {
  /** Tunnel samples per metre of centreline, and wall segments around it. */
  samplesPerMetre: 2.5,
  sides: 18,
  /** Collision slabs: one ring per this many metres, this many around, this thick. */
  ringSpacing: 1.5,
  ringSides: 10,
  slabThickness: 0.6,
  /** Visual walls bulge outward (never inward) by up to this much (m). */
  wallRelief: 0.4,
  /** Over this many metres from the start the tunnel is black, then lightens to the exit. */
  darkLength: 3.5,
} as const;

/** Deterministic value noise for the rock surfaces. */
function hash(a: number, b: number, c: number): number {
  const v = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453;
  return v - Math.floor(v);
}
function smoothNoise(x: number, y: number, z: number): number {
  const ix = Math.floor(x),
    iy = Math.floor(y),
    iz = Math.floor(z),
    fx = x - ix,
    fy = y - iy,
    fz = z - iz,
    s = (t: number) => t * t * (3 - 2 * t);
  let sum = 0;
  for (let dx = 0; dx <= 1; dx++)
    for (let dy = 0; dy <= 1; dy++)
      for (let dz = 0; dz <= 1; dz++) {
        const w =
          (dx ? s(fx) : 1 - s(fx)) *
          (dy ? s(fy) : 1 - s(fy)) *
          (dz ? s(fz) : 1 - s(fz));
        sum += w * hash(ix + dx, iy + dy, iz + dz);
      }
  return sum;
}

/** How far out from the tunnel mouth the cliff face reaches: past every corner of the volume. */
export const CLIFF_REACH = 82;

/**
 * The cliff face (z) at (x, y) relative to the tunnel's exit: recessed round the mouth, rougher further
 * out, bulging like the rock wall under the ice, leaning back slightly with height. Shared with the
 * mouth's sculpted arch, which grows out of it.
 */
export function cliffFace(x: number, y: number): number {
  const r = Math.hypot(x, y),
    R = OUTER.tunnelRadius + 0.15,
    rough = smoothNoise(x * 0.25, y * 0.25, 3.1),
    fine = smoothNoise(x * 1.3, y * 1.3, 7.7),
    // The mouth stays a clean round hole; the bulges grow in over the next metre or so.
    k = Math.min(1, Math.max(0, (r - R - 0.2) / 1.2)),
    bulge =
      0.6 * Math.sin(x * 0.7 + y * 0.4) * Math.sin(y * 0.9 - x * 0.3) +
      0.25 * Math.sin(x * 2.1 + y * 1.7),
    depth =
      Math.min(1.2, (r - R) * 0.6) +
      rough * 2.4 +
      fine * 0.45 +
      y * 0.05 +
      k * (0.4 + bulge);
  return OUTER.cliffZ + Math.max(0, depth);
}

/** The tunnel centreline. */
export function tunnelCurve(): THREE.CatmullRomCurve3 {
  return new THREE.CatmullRomCurve3(
    OUTER.tunnel.map((p) => new THREE.Vector3(p.x, p.y, p.z)),
    false,
    'centripetal',
  );
}
/** Curve parameter where the centreline meets the cliff face (bisection on z). */
export function cliffParameter(curve: THREE.CatmullRomCurve3): number {
  let lo = 0,
    hi = 1;
  const p = new THREE.Vector3();
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    curve.getPointAt(mid, p);
    if (p.z > OUTER.cliffZ) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}
/** Parameter of the tunnel's origin (the passage threshold). */
export function originParameter(curve: THREE.CatmullRomCurve3): number {
  let best = 0,
    bestD = Infinity;
  const p = new THREE.Vector3(),
    o = TUNNEL_FRAME.origin;
  for (let i = 0; i <= 400; i++) {
    curve.getPointAt(i / 400, p);
    const d = Math.hypot(p.x - o.x, p.y - o.y, p.z - o.z);
    if (d < bestD) {
      bestD = d;
      best = i / 400;
    }
  }
  return best;
}

export class OuterEnvironment {
  readonly root = new THREE.Group();
  readonly colliders: readonly ConvexCollider[];
  /** Pass 024: the seabed (terrain) and the rock surfaces the reef dresses. */
  readonly sand: THREE.Mesh;
  private readonly rockMeshes: readonly THREE.Mesh[];
  /** Where the tunnel opens onto the open water (for tests and the camera's first views). */
  readonly exit: THREE.Vector3;
  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly materials: THREE.Material[] = [];
  private disposed = false;

  constructor() {
    this.root.name = 'Outer waters';
    const colliders: ConvexCollider[] = [];
    const curve = tunnelCurve(),
      end = cliffParameter(curve);
    this.exit = curve.getPointAt(end);
    const rock = this.own(
      new THREE.MeshStandardMaterial({
        color: 0x7d8a80,
        vertexColors: true,
        roughness: 0.97,
        metalness: 0,
        side: THREE.DoubleSide,
      }),
    );
    this.rockMeshes = [
      this.add(this.tunnelMesh(curve, end), rock, 'Passage tunnel'),
      this.add(this.cliffMesh(), rock, 'Cliff face'),
      this.add(this.wallMesh(), rock, 'Outer wall'),
      // Playtest (as under the ice): one sculpted arch of bedded rock growing out of the cliff round
      // the tunnel's mouth, rather than a plain round hole in the face.
      this.add(
        mouthArch(
          { x: this.exit.x, y: this.exit.y, radius: OUTER.tunnelRadius },
          OUTER.cliffZ,
          -1,
          {
            face: (x, y) => cliffFace(x - this.exit.x, y - this.exit.y),
            stone: [0.3, 0.32, 0.3],
            silt: 0.25,
            reach: 2.5,
            proud: 0.8,
            seed: 86050,
          },
        ),
        rock,
        'Outer tunnel arch',
      ),
    ];
    colliders.push(...this.tunnelColliders(curve, end));
    colliders.push(...this.cliffColliders());
    this.sand = this.add(
      this.sandMesh(),
      this.own(
        new THREE.MeshStandardMaterial({
          vertexColors: true,
          roughness: 1,
        }),
      ),
      'Outer seabed',
    );
    // Beyond the glass there is no floor: the wall falls away into bottomless dark (the reef's own
    // seabed stops at the drop-off).
    this.root.add(this.motes());
    this.root.add(this.shafts());
    this.colliders = colliders;
  }
  /**
   * Pass 024: once the reef library is ready, the seabed and the tunnel and cliff wear its sand and
   * rock (the reef owns those materials; the originals are kept and restored).
   */
  dress(sand?: THREE.Material, rock?: THREE.Material): void {
    if (sand) this.sand.material = sand;
    if (rock) for (const m of this.rockMeshes) m.material = rock;
  }
  undress(): void {
    this.sand.material = this.materials[1];
    for (const m of this.rockMeshes) m.material = this.materials[0];
  }

  private own<T extends THREE.Material>(m: T): T {
    this.materials.push(m);
    return m;
  }
  private add(
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    name: string,
  ): THREE.Mesh {
    // Pass 027B: soft low-poly natural surfaces (ice keeps its facets).
    geometry = terrainSurface(geometry, material);
    this.geometries.push(geometry);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = name;
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    this.root.add(mesh);
    return mesh;
  }

  /** Inside-facing tube from just behind the origin to the cliff, darkest at its start. */
  private tunnelMesh(
    curve: THREE.CatmullRomCurve3,
    end: number,
  ): THREE.BufferGeometry {
    const L = OUTER_LAYOUT,
      length = curve.getLength() * end,
      rings = Math.ceil(length * L.samplesPerMetre),
      positions: number[] = [],
      colors: number[] = [],
      indices: number[] = [];
    const p = new THREE.Vector3(),
      t = new THREE.Vector3(),
      n = new THREE.Vector3(),
      b = new THREE.Vector3(),
      up = new THREE.Vector3(0, 1, 0);
    const start = originParameter(curve);
    for (let i = 0; i <= rings; i++) {
      const u = (i / rings) * end;
      curve.getPointAt(u, p);
      curve.getTangentAt(u, t);
      b.crossVectors(t, up).normalize();
      n.crossVectors(b, t).normalize();
      // Distance along the tunnel past the threshold (negative behind it).
      const along = (u - start) * curve.getLength();
      const light = Math.max(
          0,
          Math.min(1, (along - L.darkLength) / (length * 0.75)),
        ),
        shade = 0.03 + 0.55 * light * light;
      for (let j = 0; j <= L.sides; j++) {
        const a = (j / L.sides) * Math.PI * 2,
          ca = Math.cos(a),
          sa = Math.sin(a),
          coarse = smoothNoise(
            p.x * 0.9 + ca * 2,
            p.y * 0.9 + sa * 2,
            p.z * 0.9,
          ),
          fine = smoothNoise(p.x * 3.1 + ca * 5, p.y * 3.1 + sa * 5, p.z * 3.1),
          bump = L.wallRelief * (0.75 * coarse + 0.25 * fine),
          r = OUTER.tunnelRadius + bump;
        positions.push(
          p.x + (n.x * ca + b.x * sa) * r,
          p.y + (n.y * ca + b.y * sa) * r,
          p.z + (n.z * ca + b.z * sa) * r,
        );
        // Recesses darker than ridges; faint mineral banding along the tunnel.
        const band = 0.5 + 0.5 * Math.sin(p.z * 1.7 + coarse * 4),
          tone = shade * (0.55 + 0.6 * fine + 0.25 * band);
        colors.push(tone * 0.62, tone * 0.66, tone * 0.6);
      }
    }
    for (let i = 0; i < rings; i++)
      for (let j = 0; j < L.sides; j++) {
        const a = i * (L.sides + 1) + j,
          c = a + L.sides + 1;
        indices.push(a, c, a + 1, a + 1, c, c + 1);
      }
    // Close the dark start behind the threshold.
    curve.getPointAt(0, p);
    const cap = positions.length / 3;
    positions.push(p.x, p.y, p.z);
    colors.push(0, 0, 0);
    for (let j = 0; j < L.sides; j++) indices.push(cap, j, j + 1);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    g.setIndex(indices);
    g.computeVertexNormals();
    return g;
  }

  /** Rings of slabs around the tunnel (and a cap behind its start): the only way through. */
  private tunnelColliders(
    curve: THREE.CatmullRomCurve3,
    end: number,
  ): ConvexCollider[] {
    const L = OUTER_LAYOUT,
      R = OUTER.tunnelRadius,
      length = curve.getLength() * end,
      rings = Math.ceil(length / L.ringSpacing),
      out: ConvexCollider[] = [];
    const slab = new THREE.BoxGeometry(1, 1, 1),
      p0 = new THREE.Vector3(),
      p1 = new THREE.Vector3(),
      mid = new THREE.Vector3(),
      t = new THREE.Vector3(),
      n = new THREE.Vector3(),
      b = new THREE.Vector3(),
      radial = new THREE.Vector3(),
      tangential = new THREE.Vector3(),
      up = new THREE.Vector3(0, 1, 0),
      basis = new THREE.Matrix4(),
      scale = new THREE.Matrix4();
    const width = 2 * (R + L.slabThickness) * Math.tan(Math.PI / L.ringSides),
      overlap = 1.25;
    for (let i = 0; i < rings; i++) {
      const u0 = (i / rings) * end,
        u1 = ((i + 1) / rings) * end;
      curve.getPointAt(u0, p0);
      curve.getPointAt(u1, p1);
      mid.addVectors(p0, p1).multiplyScalar(0.5);
      t.subVectors(p1, p0);
      const segment = t.length();
      t.normalize();
      b.crossVectors(t, up).normalize();
      n.crossVectors(b, t).normalize();
      for (let j = 0; j < L.ringSides; j++) {
        const a = (j / L.ringSides) * Math.PI * 2;
        radial
          .copy(n)
          .multiplyScalar(Math.cos(a))
          .addScaledVector(b, Math.sin(a));
        tangential.crossVectors(t, radial).normalize();
        basis.makeBasis(tangential, radial, t);
        basis.setPosition(
          mid.x + radial.x * (R + L.slabThickness / 2),
          mid.y + radial.y * (R + L.slabThickness / 2),
          mid.z + radial.z * (R + L.slabThickness / 2),
        );
        scale.makeScale(
          width * overlap,
          L.slabThickness,
          segment + L.slabThickness,
        );
        out.push(rockCollider(slab, basis.clone().multiply(scale)));
      }
    }
    slab.dispose();
    // Behind the start: a solid cap.
    curve.getPointAt(0, p0);
    out.push(
      boxCollider(
        [p0.x - R - 1, p0.y - R - 1, p0.z],
        [p0.x + R + 1, p0.y + R + 1, OUTER.bounds.max.z + 1],
      ),
    );
    return out;
  }

  /** The cliff: a rough rock face across the whole width, open only at the tunnel mouth. */
  private cliffMesh(): THREE.BufferGeometry {
    const R = OUTER.tunnelRadius + 0.15,
      // Out to every corner of the ocean volume (the mouth sits near the top centre), so the face
      // hides the tunnel and covers the solid rock behind it everywhere, down to the deepest water.
      // Playtest: enough facets for bulging rock and bedding from top to bottom (as under the ice).
      // A regular grid like the wall under the ice (a ring's radial facets drew as spokes).
      g = new THREE.PlaneGeometry(CLIFF_REACH * 2, CLIFF_REACH * 2, 110, 110),
      pos = g.getAttribute('position'),
      colors: number[] = [];
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i),
        y = pos.getY(i),
        rough = smoothNoise(x * 0.25, y * 0.25, 3.1),
        fine = smoothNoise(x * 1.3, y * 1.3, 7.7);
      pos.setXYZ(i, this.exit.x + x, this.exit.y + y, cliffFace(x, y));
      // Bedded rock: bands of lighter and darker stone across the face, broken by the bulges,
      // lighter on the upper rock and darkening into the deep.
      const bed =
          0.07 * Math.sin(y * 1.7 + rough * 4) +
          0.04 * Math.sin(y * 4.3 + x * 0.2 + fine * 3),
        lit = Math.max(0, Math.min(1, (y + 30) / 40)),
        tone = (0.24 + rough * 0.2 + fine * 0.08 + bed) * (0.6 + 0.4 * lit);
      colors.push(tone * 0.86, tone * 0.92, tone * 0.88);
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    // Playtest: wound to face the open water. The ring faced into the rock, so once the reef's
    // single-sided stone dressed it the face was culled and the back wall read as empty blue.
    // The mouth is cut out (the arch's lip covers the cut).
    const index = g.getIndex()!,
      kept: number[] = [];
    for (let f = 0; f < index.count; f += 3) {
      let cx = 0,
        cy = 0;
      for (let k = 0; k < 3; k++) {
        cx += (pos.getX(index.getX(f + k)) - this.exit.x) / 3;
        cy += (pos.getY(index.getX(f + k)) - this.exit.y) / 3;
      }
      if (Math.hypot(cx, cy) > R)
        kept.push(index.getX(f), index.getX(f + 2), index.getX(f + 1));
    }
    g.setIndex(kept);
    g.computeVertexNormals();
    return g;
  }
  private cliffColliders(): ConvexCollider[] {
    const R = OUTER.tunnelRadius,
      e = this.exit,
      b = OUTER.bounds,
      z0 = OUTER.cliffZ,
      z1 = b.max.z + 1;
    // Everything behind the cliff face is rock, except the tunnel (sealed by its own slabs).
    return [
      boxCollider([b.min.x - 1, b.min.y - 1, z0], [e.x - R, b.max.y + 1, z1]),
      boxCollider([e.x + R, b.min.y - 1, z0], [b.max.x + 1, b.max.y + 1, z1]),
      boxCollider([e.x - R, e.y + R, z0], [e.x + R, b.max.y + 1, z1]),
      boxCollider([e.x - R, b.min.y - 1, z0], [e.x + R, e.y - R, z1]),
    ].map((c) => this.clipToTunnel(c));
  }
  /**
   * The cliff blocks run back through the rock; where the winding tunnel passes inside them they
   * stop short of it, so only the tunnel's own slabs bound it there.
   */
  private clipToTunnel(c: ConvexCollider): ConvexCollider {
    const depth = 1.4;
    return boxCollider(
      [c.min.x, c.min.y, c.min.z],
      [c.max.x, c.max.y, Math.min(c.max.z, OUTER.cliffZ + depth)],
    );
  }

  /**
   * The seabed as a height field over `from`..`to` (z), with sand UVs. Pass 026 splits it: the
   * reef top (sand, lighter in the gully) and the wall (rock, darkening with depth).
   */
  private terrainMesh(
    from: number,
    to: number,
    depthSegments: number,
    tone: (x: number, y: number, z: number) => number,
    widthSegments = 75,
    edge?: number,
  ): THREE.BufferGeometry {
    const b = OUTER.bounds,
      w = b.max.x - b.min.x + 60,
      d = from - to,
      g = new THREE.PlaneGeometry(
        w,
        d,
        widthSegments,
        Math.ceil(depthSegments / 2),
      );
    g.rotateX(-Math.PI / 2);
    g.translate(0, 0, from - d / 2);
    const pos = g.getAttribute('position'),
      colors: number[] = [];
    // A sharp step at z `edge`: the rows either side of it move onto it, so it is drawn upright
    // where it is rather than as a slope spread over a row.
    const rowStep = d / Math.ceil(depthSegments / 2),
      edgeRow = edge === undefined ? -1 : Math.floor((from - edge) / rowStep);
    for (let i = 0; i < pos.count && edge !== undefined; i++) {
      const row = Math.round((from - pos.getZ(i)) / rowStep);
      if (row === edgeRow) pos.setZ(i, edge + EDGE_SPLIT);
      else if (row === edgeRow + 1) pos.setZ(i, edge - EDGE_SPLIT);
    }
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i),
        z = pos.getZ(i),
        y = seabedHeight(x, z) + 0.03 * Math.sin(x * 2.2 + z * 0.9);
      pos.setY(i, y);
      const t = tone(x, y, z);
      colors.push(t, t * 0.97, t * 0.9);
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    g.computeVertexNormals();
    return g;
  }
  private sandMesh(): THREE.BufferGeometry {
    return this.terrainMesh(
      OUTER.cliffZ + 2,
      OUTER.dropOff.start - 1,
      // Playtest: about 0.6 m between vertices, fine enough for the ground system's bumps.
      Math.ceil(((OUTER.cliffZ + 3 - OUTER.dropOff.start) / 0.6) * 2),
      (x, _y, z) =>
        (0.95 + 0.06 * smoothNoise(x * 0.4, z * 0.4, 4.2)) *
        (1 - 0.12 * channelWeight(x, z)),
      Math.ceil((OUTER.bounds.max.x - OUTER.bounds.min.x + 60) / 0.6),
    );
  }
  /** The wall below the lip and the deep beyond it, fading to near-black with depth. */
  private wallMesh(): THREE.BufferGeometry {
    const lip = OUTER.dropOff.start;
    return this.terrainMesh(
      lip + 1.5,
      OUTER.bounds.min.z - 30,
      // Playtest: rows about 0.5 m apart (were 1.9 m), and one on each side of the shelf's edge.
      // The shelf runs level to just short of the glass and then falls away at once; coarse rows
      // drew that edge sloping away up to 1.9 m early, so rocks and corals set on the true edge
      // hung in open water past it.
      Math.ceil(((lip + 1.5 - (OUTER.bounds.min.z - 30)) / WALL_ROW) * 2),
      (x, y, z) => {
        const deep = Math.max(0, Math.min(1, -y / OUTER.dropOff.depth));
        return (
          (0.42 + 0.14 * smoothNoise(x * 0.3, y * 0.3, z * 0.3)) *
          (1 - 0.88 * deep * deep * (3 - 2 * deep))
        );
      },
      undefined,
      SHELF_EDGE_Z,
    );
  }

  /** Slow motes in the open water. */
  private motes(): THREE.Points {
    const count = 1600,
      data = new Float32Array(count * 3),
      b = OUTER.bounds;
    for (let i = 0; i < count; i++) {
      data[i * 3] = b.min.x + hash(i, 1, 2) * (b.max.x - b.min.x);
      // Pass 026: densest around the reef top and the lip, drifting down into the blue.
      data[i * 3 + 1] = -18 + hash(i, 3, 4) * 36;
      data[i * 3 + 2] = OUTER.cliffZ - 1 - hash(i, 5, 6) * 55;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(data, 3));
    this.geometries.push(g);
    const points = new THREE.Points(
      g,
      this.own(
        new THREE.PointsMaterial({
          color: 0xcdeedd,
          size: 0.05,
          transparent: true,
          opacity: 0.35,
          depthWrite: false,
        }),
      ),
    );
    points.name = 'Outer motes';
    return points;
  }
  /** Broad light shafts from the far surface, slanting down past the lip into the blue. */
  private shafts(): THREE.Group {
    // V0.7 Pass 064: soft layered beams that fade with depth (were flat uniform cylinders).
    const group = new THREE.Group(),
      spec = WATER_PROFILES.outer.shafts;
    if (!spec) return group;
    const g = beamGeometry({
        length: 60,
        topRadius: 1.6,
        bottomRadius: 6,
        intensity: spec.intensity,
        tint: spec.tint,
        topFade: 0.1,
      }),
      m = this.own(beamMaterial('Outer light shaft'));
    this.geometries.push(g);
    for (const [x, z] of LIGHT_BEAMS.outer.beams) {
      const beam = new THREE.Mesh(g, m);
      // Hung from the top (the old cylinders were centred 30 m lower).
      beam.position.set(x, LIGHT_BEAMS.outer.top, z);
      beam.rotation.set(OUTER_BEAM_TILT.x, 0, OUTER_BEAM_TILT.z);
      beam.renderOrder = 2;
      group.add(beam);
    }
    group.name = 'Outer light shafts';
    return group;
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.root.removeFromParent();
    this.root.clear();
    this.geometries.forEach((g) => g.dispose());
    this.materials.forEach((m) => m.dispose());
  }
}
