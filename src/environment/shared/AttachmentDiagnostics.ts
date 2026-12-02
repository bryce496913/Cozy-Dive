import * as THREE from 'three';
import type {
  AttachmentRecord,
  Occupant,
  SurfaceQuery,
} from './SurfaceAttachment';

/**
 * Pass 027C: development-only attachment diagnostics. Nothing here runs in normal play: the
 * overlay is built only with `?attach=debug`, and the audit only from validation scripts and tests.
 */

/** Whether the attachment overlay was requested (`?attach=debug`). */
export function attachmentDebugRequested(search: string): boolean {
  return new URLSearchParams(search).get('attach') === 'debug';
}

/** One audited root: its gap above (+) or depth into (-) the visible surface below it (m). */
export interface RootAudit {
  readonly name: string;
  readonly index: number;
  readonly offset: number;
}

/**
 * Audit instanced life against the visible surface along each instance's own growth axis (its
 * local up: straight down for life on the sand, into the wall for life on a cave wall or a hull).
 * `offset` is how far the root floats above the surface (+) or sits inside it (-): a ray from 2 cm
 * above the root finds the surface just below it; if there is none within `far`, a second ray
 * from `deep` above finds how deep the root is buried. `Infinity` means no surface at all.
 *
 * Pass 027C.2 corrections: hidden meshes and distance levels (`_LOD`, `(detail n)` beyond the
 * first) are not counted again as logical assets; withheld instances are skipped; and a surface
 * found above the root only counts as burial when the root is really inside it (the ray from
 * above meets that surface's outward face, and nothing else lies between it and the root along
 * the axis). An unrelated overhang above a correctly attached colony is no longer "buried". With
 * `rootOffset`, the instance's real base (its geometry's lowest point) is audited, not its model
 * origin.
 */
export function auditRoots(
  meshes: readonly THREE.InstancedMesh[],
  query: SurfaceQuery,
  far = 0.6,
  deep = 0.5,
  rootOffset = false,
): RootAudit[] {
  const out: RootAudit[] = [],
    m = new THREE.Matrix4(),
    p = new THREE.Vector3(),
    s = new THREE.Vector3(),
    q = new THREE.Quaternion(),
    axis = new THREE.Vector3(),
    down = new THREE.Vector3(),
    origin = new THREE.Vector3();
  for (const mesh of meshes) {
    if (!mesh.visible || isDistanceLevel(mesh.name)) continue;
    mesh.updateWorldMatrix(true, false);
    mesh.geometry.computeBoundingBox();
    const base = rootOffset ? mesh.geometry.boundingBox!.min.y : 0;
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, m);
      m.premultiply(mesh.matrixWorld).decompose(p, q, s);
      if (s.y === 0) continue; // withheld
      axis.set(0, 1, 0).applyQuaternion(q).normalize();
      p.addScaledVector(axis, base * s.y);
      down.copy(axis).negate();
      let offset = Infinity;
      const near = query.cast(
        origin.copy(p).addScaledVector(axis, 0.02),
        down,
        far,
      );
      if (near) offset = near.point.distanceTo(origin) - 0.02;
      const above = query.cast(
        origin.copy(p).addScaledVector(axis, deep),
        down,
        deep - 0.02,
      );
      // A surface above the root along its own axis, met on its outward face (so the root is
      // inside that solid), closer than the near hit: it is buried. An overhang's underside is
      // met from behind and does not count.
      if (above && above.facing) {
        const depth = deep - above.point.distanceTo(origin);
        if (depth > 0.02 && (!near || near.point.distanceTo(p) > 0.03))
          offset = -depth;
      }
      out.push({ name: mesh.name, index: i, offset });
    }
  }
  return out;
}

/** A distance level beyond the first (not a separate logical asset). */
export function isDistanceLevel(name: string): boolean {
  return /_LOD[1-9]/.test(name) || /\(detail [1-9]\d*\)/.test(name);
}

/** Counts from an audit: floating beyond `float`, sunk deeper than `bury`, unsupported. */
export function summariseAudit(
  audit: readonly RootAudit[],
  float = 0.03,
  bury = 0.12,
): { roots: number; floating: number; buried: number; unsupported: number } {
  return {
    roots: audit.length,
    floating: audit.filter((a) => Number.isFinite(a.offset) && a.offset > float)
      .length,
    buried: audit.filter((a) => a.offset < -bury).length,
    unsupported: audit.filter((a) => !Number.isFinite(a.offset)).length,
  };
}

/** Diagnostic colours: valid, permitted contact, invalid, support, protected clearance. */
export const DIAGNOSTIC_COLOURS = {
  valid: 0x3cd070,
  contact: 0xf0d040,
  invalid: 0xe04040,
  support: 0x4080f0,
  protected: 0xa050e0,
} as const;

/**
 * The overlay: a point at each accepted root (green, or yellow where it is seated into the
 * surface), its surface normal (blue line), and a ring for each protected clearance (purple).
 * Two draw calls for any number of placements, plus one per protected zone. Caller-owned:
 * `dispose()` releases every geometry and material.
 */
export function attachmentOverlay(
  records: readonly AttachmentRecord[],
  protectedZones: readonly Occupant[],
): THREE.Group & { dispose(): void } {
  const group = new THREE.Group() as THREE.Group & { dispose(): void };
  group.name = 'Attachment diagnostics';
  const points: number[] = [],
    colours: number[] = [],
    lines: number[] = [],
    c = new THREE.Color();
  for (const r of records) {
    points.push(r.contact.x, r.contact.y, r.contact.z);
    c.setHex(
      r.depth > 0 ? DIAGNOSTIC_COLOURS.contact : DIAGNOSTIC_COLOURS.valid,
    );
    colours.push(c.r, c.g, c.b);
    lines.push(
      r.contact.x,
      r.contact.y,
      r.contact.z,
      r.contact.x + r.normal.x * 0.15,
      r.contact.y + r.normal.y * 0.15,
      r.contact.z + r.normal.z * 0.15,
    );
  }
  const owned: (THREE.BufferGeometry | THREE.Material)[] = [];
  const pg = new THREE.BufferGeometry();
  pg.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  pg.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
  const pm = new THREE.PointsMaterial({
    size: 6,
    sizeAttenuation: false,
    vertexColors: true,
    depthTest: false,
  });
  const lg = new THREE.BufferGeometry();
  lg.setAttribute('position', new THREE.Float32BufferAttribute(lines, 3));
  const lm = new THREE.LineBasicMaterial({
    color: DIAGNOSTIC_COLOURS.support,
    depthTest: false,
  });
  const ring = new THREE.LineBasicMaterial({
    color: DIAGNOSTIC_COLOURS.protected,
    depthTest: false,
  });
  owned.push(pg, pm, lg, lm, ring);
  group.add(new THREE.Points(pg, pm), new THREE.LineSegments(lg, lm));
  for (const z of protectedZones) {
    const g = new THREE.BufferGeometry().setFromPoints(
      Array.from({ length: 33 }, (_, i) => {
        const a = (i / 32) * Math.PI * 2;
        return new THREE.Vector3(
          z.x + Math.cos(a) * z.growth,
          (z.y0 + z.y1) / 2,
          z.z + Math.sin(a) * z.growth,
        );
      }),
    );
    owned.push(g);
    group.add(new THREE.Line(g, ring));
  }
  group.renderOrder = 10;
  group.dispose = () => {
    for (const o of owned) o.dispose();
    group.clear();
  };
  return group;
}
