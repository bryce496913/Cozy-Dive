import { GROUND_PROFILES } from '../ground/GroundProfile';
import { groundRelief } from '../ground/GroundRelief';
import { inLinkApproach, WRECK_LINK_FRAME } from '../../config/passage';
import * as THREE from 'three';
import { ConvexGeometry } from 'three/addons/geometries/ConvexGeometry.js';
import { WRECK } from '../../config/wreck';
import type { Vec3 } from '../../config/world';
import type { ConvexCollider } from '../../player/collision';
import { boxCollider } from '../passage/Crevice';
import { rockCollider } from '../rockCollider';

/**
 * The shipwreck's shape and spaces (pure but for building hulls): an old steel freighter settled
 * on the cavern's sand with a slight list to port and her bow a little down. Shared by its meshes,
 * its collision and the torch. Everything here is in the ship's own frame (bow towards -z, keel at
 * y 0.1, centreline x 0); `SHIP_POSE` places that frame in the cavern.
 *
 *   - the **hold**, below the main deck amidships, entered through the open cargo hatch or a rusted
 *     breach low in the starboard (+x) side;
 *   - the **deckhouse** aft, entered through its door, facing forward; the wheelhouse above it,
 *     its wings, the funnel and the boat davits are solid;
 *   - a raised **forecastle** at the bow, with the windlass and the anchors.
 */
export const SHIP = {
  bowZ: -54,
  sternZ: -11.5,
  /** Where the straight sides run (the hold lies within them). */
  foreZ: -45,
  aftZ: -18,
  half: 4.8,
  keel: 0.1,
  deck: 6.8,
  /** The deck plating's thickness, and the hull plating's. */
  plate: 0.25,
  shell: 0.22,
  /** The solid steel bulwark standing up round the deck's edge (m above the deck). */
  bulwark: 0.95,
  /** The forecastle: a deck raised over the bow, from the stem back to `aftZ`. */
  forecastle: { aftZ: -47.6, rise: 2.2 },
  /** How far the stem rakes forward (m per m of height), and the stern's undercut below the counter. */
  rake: 0.32,
  undercut: 2.6,
  hold: { foreZ: -44, aftZ: -19.2, floor: 1 },
  hatch: { foreZ: -37, aftZ: -31.8, half: 2, coaming: 0.45 },
  breach: { foreZ: -42, aftZ: -38.2, low: 1.5, high: 4.5 },
  /** Alternative exit from the machinery/crew end of the lower hold. */
  serviceBreach: { foreZ: -23.6, aftZ: -20.6, low: 1.5, high: 4.5 },
  engine: { foreZ: -29.2, aftZ: -21, floor: 1, top: 4.25 },
  crew: { foreZ: -29.2, aftZ: -20.2, floor: 4.4, top: 6.65 },
  bridge: {
    foreZ: -18,
    aftZ: -12.4,
    half: 3.6,
    top: 10.1,
    wall: 0.2,
    door: { half: 0.9, top: 9.1 },
    /**
     * Playtest ("these port holes should allow the player to swim through"): one wide window either
     * side of the door, its sill and head (m, absolute) and the piers at its ends (m), big enough
     * for the swimmer (clearance 0.65 m) to pass.
     */
    frontWindow: { low: 7.85, high: 9.45, pier: 0.27, corner: 0.45 },
    /** Playtest: the side and back windows, opened to the same size (panes per wall). */
    sidePanes: 2,
    backPanes: 3,
  },
  /** The wheelhouse on the deckhouse's roof, and its wings out to either side. */
  wheelhouse: { foreZ: -17.5, aftZ: -13.3, half: 2.75, top: 13.15 },
  upperAccess: { foreZ: -15.5, aftZ: -13.65, half: 1.05 },
  wings: { half: 4.9, foreZ: -17.3, aftZ: -16.1 },
  funnel: { z: -12.5, rx: 0.78, rz: 0.85, top: 15.7, rake: 0.14 },
  mast: { z: -48.2, top: 16.1, radius: 0.18 },
} as const;

/** How the wreck lies: settled `sink` m into the sand, listing and a little down by the head. */
export const SHIP_LIE = {
  sink: 0.45,
  list: 0.1,
  trim: -0.018,
  pivotZ: -32.5,
} as const;
/** The ship's frame in the cavern. */
export const SHIP_POSE: THREE.Matrix4 = new THREE.Matrix4()
  .makeTranslation(0, -SHIP_LIE.sink, SHIP_LIE.pivotZ)
  .multiply(
    new THREE.Matrix4().makeRotationFromEuler(
      new THREE.Euler(SHIP_LIE.trim, 0, SHIP_LIE.list, 'ZXY'),
    ),
  )
  .multiply(new THREE.Matrix4().makeTranslation(0, 0, -SHIP_LIE.pivotZ));
const SHIP_INVERSE = SHIP_POSE.clone().invert();
const scratch = new THREE.Vector3();
/** A point in the ship's frame, placed in the cavern (into `out`). */
export function fromShip(p: Readonly<Vec3>, out: Vec3): Vec3 {
  scratch.set(p.x, p.y, p.z).applyMatrix4(SHIP_POSE);
  out.x = scratch.x;
  out.y = scratch.y;
  out.z = scratch.z;
  return out;
}
/** A point in the cavern, in the ship's frame (into `out`). */
export function toShip(p: Readonly<Vec3>, out: Vec3): Vec3 {
  scratch.set(p.x, p.y, p.z).applyMatrix4(SHIP_INVERSE);
  out.x = scratch.x;
  out.y = scratch.y;
  out.z = scratch.z;
  return out;
}

const smooth = (t: number): number => {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
};

/** The hull's half-breadth at deck level (m) at z: fine at the bow, full amidships, a round stern. */
export function hullHalfWidth(z: number): number {
  const s = SHIP;
  if (z <= s.bowZ || z >= s.sternZ) return 0;
  if (z < s.foreZ) {
    const t = (z - s.bowZ) / (s.foreZ - s.bowZ);
    return s.half * Math.pow(Math.sin((t * Math.PI) / 2), 0.75);
  }
  if (z > s.aftZ) {
    // A cruiser stern: drawing in, then rounding off.
    const t = (s.sternZ - z) / (s.sternZ - s.aftZ);
    return s.half * Math.pow(Math.sin((t * Math.PI) / 2), 0.42);
  }
  return s.half;
}
/** The main deck's top. */
export const DECK_TOP = SHIP.deck + SHIP.plate;
/** A window pier's half-width, as a fraction of its pane (model and colliders share it). */
export const WINDOW_PIER = 0.12;
/** The top of the deck at z: the forecastle's over the bow, the main deck elsewhere. */
export function deckTopAt(z: number): number {
  return z < SHIP.forecastle.aftZ ? DECK_TOP + SHIP.forecastle.rise : DECK_TOP;
}
/** The top of the hull's side (the bulwark's rail) at z, with a little sheer aft. */
export function railAt(z: number): number {
  return (
    deckTopAt(z) +
    SHIP.bulwark +
    0.35 * smooth((z - SHIP.aftZ) / (SHIP.sternZ - SHIP.aftZ))
  );
}
/**
 * How far out the hull's side is (m) at (z, y): the deck-level breadth, rounded in at the bilge,
 * the stem raked forward and flared above the deck at the bow, the stern cut away below its
 * counter for the rudder and propeller.
 */
export function hullX(z: number, y: number): number {
  const s = SHIP,
    v = Math.max(0, Math.min(1, (y - s.keel) / (DECK_TOP - s.keel))),
    fine = smooth((s.foreZ - z) / (s.foreZ - s.bowZ)),
    aft = smooth((z - s.aftZ) / (s.sternZ - s.aftZ)),
    // The stem leans forward as it rises; the stern's lower body ends short of the counter.
    shifted =
      z + fine * s.rake * (y - s.keel) + aft * s.undercut * (1 - v) * (1 - v),
    breadth = hullHalfWidth(shifted),
    p = 6 - 4.4 * fine,
    section = Math.pow(1 - Math.pow(1 - v, p), 1 / p),
    flare = 1 + 0.1 * fine * Math.max(0, y - DECK_TOP);
  return breadth * section * flare;
}

/** The cavern's sandy floor (m): low ripples, sand heaped against the hull, banking up to the walls. */
export function wreckFloor(x: number, z: number): number {
  const w = WRECK.walls,
    ripple =
      0.12 * Math.sin(x * 0.9 + z * 0.35) +
      0.25 * Math.sin(x * 0.17 - z * 0.11 + 1.2) +
      0.18 * Math.sin(z * 0.23 + 0.4),
    heap =
      z > SHIP.bowZ - 2 && z < SHIP.sternZ + 2
        ? 0.7 * (1 - smooth((Math.abs(x) - SHIP.half) / 3))
        : 0,
    sides = 3 * smooth((Math.abs(x) - (w.x - 7)) / 7),
    far = 3 * smooth((w.farZ + 7 - z) / 7),
    near = 2.5 * smooth((z - (w.nearZ - 6)) / 6),
    // Playtest: the shared ground system's mounds and bumps, rising away from the hull (the
    // scour beside the ship stays level, so it still sits in its sand).
    clear = Math.max(Math.abs(x) - SHIP.half, SHIP.bowZ - z, z - SHIP.sternZ),
    rough = groundRelief(
      GROUND_PROFILES.wreck.relief,
      x,
      z,
      smooth((clear - 2) / 6),
    );
  return ripple + heap + sides + far + near + rough;
}

/** The roof's underside (m) at (x, z): rumpled rock, rising into the shaft's mouth. */
export function wreckRoof(x: number, z: number): number {
  const s = WRECK.shaft,
    d = Math.hypot(x - s.x, z - s.z),
    mouth = 1 - smooth((d - 1.6) / 3);
  return (
    WRECK.ceiling -
    0.35 * Math.abs(Math.sin(x * 0.31 + z * 0.17)) -
    0.25 * Math.sin(x * 0.9) * Math.sin(z * 0.8) +
    0.8 * mouth
  );
}

interface Room {
  readonly min: Vec3;
  readonly max: Vec3;
}
/** Connected spaces inside the ship (its frame), as the swimmer's centre may occupy them. */
export const WRECK_ROOMS: readonly Room[] = [
  {
    min: { x: -SHIP.half + SHIP.shell, y: SHIP.hold.floor, z: SHIP.hold.foreZ },
    max: { x: SHIP.half - SHIP.shell, y: SHIP.deck, z: SHIP.hold.aftZ },
  },
  {
    min: { x: -SHIP.half + 0.3, y: SHIP.engine.floor, z: SHIP.engine.foreZ },
    max: { x: SHIP.half - 0.3, y: SHIP.engine.top, z: SHIP.engine.aftZ },
  },
  {
    min: { x: -SHIP.half + 0.3, y: SHIP.crew.floor, z: SHIP.crew.foreZ },
    max: { x: SHIP.half - 0.3, y: SHIP.crew.top, z: SHIP.crew.aftZ },
  },
  {
    min: {
      x: -SHIP.bridge.half + SHIP.bridge.wall,
      y: DECK_TOP,
      z: SHIP.bridge.foreZ + SHIP.bridge.wall,
    },
    max: {
      x: SHIP.bridge.half - SHIP.bridge.wall,
      y: SHIP.bridge.top,
      z: SHIP.bridge.aftZ - SHIP.bridge.wall,
    },
  },
  {
    min: {
      x: -SHIP.wheelhouse.half + 0.2,
      y: SHIP.bridge.top + 0.25,
      z: SHIP.wheelhouse.foreZ + 0.2,
    },
    max: {
      x: SHIP.wheelhouse.half - 0.2,
      y: SHIP.wheelhouse.top,
      z: SHIP.wheelhouse.aftZ - 0.2,
    },
  },
];
const local: Vec3 = { x: 0, y: 0, z: 0 };
/**
 * How dark it is at `p` in the cavern (0 outside … 1 well inside the ship): it deepens over the
 * first metre in from a room's walls and openings, so the torch comes on as the swimmer slips in.
 */
export function wreckShade(p: Readonly<Vec3>): number {
  const q = toShip(p, local);
  let best = 0;
  for (const r of WRECK_ROOMS) {
    const inside = Math.min(
      q.x - r.min.x,
      r.max.x - q.x,
      q.y - r.min.y,
      r.max.y - q.y,
      q.z - r.min.z,
      r.max.z - q.z,
    );
    if (inside > 0) best = Math.max(best, smooth(inside / 0.9));
  }
  return best;
}

/** Crates and drums in the hold: centre, half-sizes (m). */
export const HOLD_CARGO: readonly {
  readonly at: Vec3;
  readonly half: Vec3;
  readonly drum?: boolean;
}[] = [
  { at: { x: -2.6, y: 1.55, z: -38.6 }, half: { x: 0.55, y: 0.55, z: 0.55 } },
  { at: { x: -2.6, y: 2.65, z: -38.6 }, half: { x: 0.5, y: 0.5, z: 0.5 } },
  { at: { x: -1.4, y: 1.5, z: -38.9 }, half: { x: 0.5, y: 0.5, z: 0.6 } },
  { at: { x: 2.4, y: 1.6, z: -26 }, half: { x: 0.6, y: 0.6, z: 0.6 } },
  { at: { x: 2.6, y: 2.7, z: -25.8 }, half: { x: 0.45, y: 0.45, z: 0.45 } },
  {
    at: { x: -2.7, y: 1.45, z: -27.5 },
    half: { x: 0.45, y: 0.45, z: 0.45 },
    drum: true,
  },
  {
    at: { x: -2.75, y: 1.45, z: -26.4 },
    half: { x: 0.45, y: 0.45, z: 0.45 },
    drum: true,
  },
  {
    at: { x: -1.75, y: 1.45, z: -26.9 },
    half: { x: 0.45, y: 0.45, z: 0.45 },
    drum: true,
  },
];

/** Deck gear (ship's frame): kind, centre and half-sizes, and a yaw. Each is solid. */
export const DECK_GEAR: readonly {
  readonly kind: 'winch' | 'vent' | 'bollard' | 'windlass';
  readonly at: Vec3;
  readonly yaw: number;
}[] = [
  {
    kind: 'windlass',
    at: { x: 0, y: DECK_TOP + 2.2, z: SHIP.forecastle.aftZ - 2 },
    yaw: 0,
  },
  // Playtest: forward of the cargo hatch (z -37 to -31.8); it stood over the opening.
  {
    kind: 'winch',
    at: { x: -1.2, y: DECK_TOP, z: SHIP.hatch.foreZ - 1.6 },
    yaw: 0,
  },
  { kind: 'winch', at: { x: 1.2, y: DECK_TOP, z: -27.4 }, yaw: Math.PI },
  { kind: 'vent', at: { x: -2.6, y: DECK_TOP, z: -36.5 }, yaw: 0.4 },
  { kind: 'vent', at: { x: 2.6, y: DECK_TOP, z: -25.5 }, yaw: Math.PI - 0.5 },
  {
    kind: 'vent',
    at: { x: 2.3, y: SHIP.bridge.top + 0.22, z: -17.6 },
    yaw: 2.6,
  },
  { kind: 'bollard', at: { x: -3.2, y: DECK_TOP, z: -39 }, yaw: 0 },
  { kind: 'bollard', at: { x: 3.2, y: DECK_TOP, z: -39 }, yaw: 0 },
  { kind: 'bollard', at: { x: -3.2, y: DECK_TOP, z: -23 }, yaw: 0 },
  { kind: 'bollard', at: { x: 3.2, y: DECK_TOP, z: -23 }, yaw: 0 },
];
/** Each gear piece's footprint (half-sizes, m) and height. */
export const GEAR_SIZE = {
  winch: { x: 0.7, z: 0.45, h: 0.9 },
  vent: { x: 0.28, z: 0.28, h: 1.6 },
  bollard: { x: 0.18, z: 0.45, h: 0.55 },
  windlass: { x: 1.1, z: 0.5, h: 0.8 },
} as const;
/** The cargo derrick, broken from the mast and lying across the deck: its two ends. */
export const BOOM: {
  readonly from: Vec3;
  readonly to: Vec3;
  readonly radius: number;
} = {
  // Playtest: re-anchored to the enlarged ship (the mast and hatch moved): from the foot of the
  // forecastle's break to rest on the hatch's forward coaming, not hanging over the opening.
  from: { x: -0.6, y: DECK_TOP + 0.25, z: SHIP.forecastle.aftZ + 0.3 },
  to: {
    x: 1.6,
    y: DECK_TOP + SHIP.hatch.coaming + 0.12,
    z: SHIP.hatch.foreZ - 0.25,
  },
  radius: 0.16,
};

const box = (
  x0: number,
  y0: number,
  z0: number,
  x1: number,
  y1: number,
  z1: number,
): ConvexCollider => boxCollider([x0, y0, z0], [x1, y1, z1]);
/** A convex hull of points as a collider (the ship's frame). */
function hull(points: THREE.Vector3[]): ConvexCollider {
  const g = new ConvexGeometry(points),
    c = rockCollider(g, new THREE.Matrix4());
  g.dispose();
  return c;
}
/** A solid block of the hull between z0 and z1 (bow or stern), from the keel to `top`. */
function hullBlock(z0: number, z1: number, top: number): ConvexCollider {
  const points: THREE.Vector3[] = [];
  for (let i = 0; i <= 10; i++) {
    const z = z0 + ((z1 - z0) * i) / 10;
    for (const y of [SHIP.keel, 1.5, 3.5, DECK_TOP, top]) {
      const x = hullX(z, Math.min(y, top));
      // Only where there is hull (the stem rakes forward, so the bow's lower end stops sooner).
      if (x > 0.05)
        points.push(new THREE.Vector3(x, y, z), new THREE.Vector3(-x, y, z));
    }
  }
  return hull(points);
}
/** A thin wall following the hull's side between z0 and z1, from `y0` up to the rail. */
function bulwark(z0: number, z1: number, side: number): ConvexCollider {
  const points: THREE.Vector3[] = [];
  for (const z of [z0, z1]) {
    const x = side * hullX(z, deckTopAt(z)),
      inward = -side * SHIP.shell;
    for (const y of [deckTopAt(z) - 0.1, railAt(z)])
      points.push(
        new THREE.Vector3(x, y, z),
        new THREE.Vector3(x + inward, y, z),
      );
  }
  return hull(points);
}
/** A rod between two points as a solid square beam (the derrick). */
function beam(a: Readonly<Vec3>, b: Readonly<Vec3>, r: number): ConvexCollider {
  const points: THREE.Vector3[] = [];
  for (const p of [a, b])
    for (const dx of [-r, r])
      for (const dy of [-r, r])
        for (const dz of [-r, r])
          points.push(new THREE.Vector3(p.x + dx, p.y + dy, p.z + dz));
  return hull(points);
}
/** A collider moved into the cavern by `m` (rigid): planes turned, bounds re-taken. */
export function placed(c: ConvexCollider, m: THREE.Matrix4): ConvexCollider {
  const n = new THREE.Vector3(),
    t = new THREE.Vector3().setFromMatrixPosition(m),
    rot = new THREE.Matrix3().setFromMatrix4(m),
    lo = new THREE.Vector3(Infinity, Infinity, Infinity),
    hi = new THREE.Vector3(-Infinity, -Infinity, -Infinity),
    corner = new THREE.Vector3();
  const planes = c.planes.map((p) => {
    n.set(p.x, p.y, p.z).applyMatrix3(rot);
    return { x: n.x, y: n.y, z: n.z, offset: p.offset + n.dot(t) };
  });
  for (const x of [c.min.x, c.max.x])
    for (const y of [c.min.y, c.max.y])
      for (const z of [c.min.z, c.max.z]) {
        corner.set(x, y, z).applyMatrix4(m);
        lo.min(corner);
        hi.max(corner);
      }
  return {
    planes,
    min: { x: lo.x, y: lo.y, z: lo.z },
    max: { x: hi.x, y: hi.y, z: hi.z },
  };
}

/** Everything solid about the ship, placed where she lies in the cavern. */
export function wreckColliders(): ConvexCollider[] {
  const s = SHIP,
    h = s.half,
    t = s.shell,
    top = DECK_TOP,
    hatch = s.hatch,
    br = s.breach,
    bd = s.bridge,
    fc = s.forecastle,
    out: ConvexCollider[] = [];
  // The bow, under its forecastle, and the main deck's forward end; the stern: solid.
  out.push(
    hullBlock(s.bowZ - 3, s.bowZ + 3.3, top + fc.rise),
    hullBlock(s.bowZ + 3.1, fc.aftZ, top + fc.rise),
    hullBlock(fc.aftZ - 0.05, s.foreZ + 0.05, top),
    hullBlock(s.aftZ - 0.05, s.sternZ, top),
  );
  // Bulwarks along the bow and stern, a segment at a time; amidships they top the side plating.
  for (const side of [-1, 1]) {
    for (let z = s.bowZ + 0.4; z < s.foreZ; z += 1.2)
      out.push(bulwark(z, Math.min(z + 1.3, s.foreZ + 0.1), side));
    for (let z = s.aftZ - 0.1; z < s.sternZ - 0.6; z += 1.2)
      out.push(bulwark(z, Math.min(z + 1.3, s.sternZ - 0.4), side));
  }
  // Amidships: the sides (the starboard one open at the breach), bottom and deck.
  const rail = railAt(s.foreZ);
  const service = s.serviceBreach;
  out.push(box(-h - 0.05, s.keel, s.foreZ, -h + t, rail, service.foreZ));
  out.push(box(-h - 0.05, s.keel, service.aftZ, -h + t, rail, s.aftZ));
  out.push(
    box(-h - 0.05, s.keel, service.foreZ, -h + t, service.low, service.aftZ),
  );
  out.push(
    box(-h - 0.05, service.high, service.foreZ, -h + t, rail, service.aftZ),
  );
  out.push(box(h - t, s.keel, s.foreZ, h + 0.05, rail, br.foreZ));
  out.push(box(h - t, s.keel, br.aftZ, h + 0.05, rail, s.aftZ));
  out.push(box(h - t, s.keel, br.foreZ, h + 0.05, br.low, br.aftZ));
  out.push(box(h - t, br.high, br.foreZ, h + 0.05, rail, br.aftZ));
  out.push(box(-h, s.keel, s.foreZ, h, s.hold.floor, s.aftZ));
  // The bulkheads closing the hold fore and aft (the spaces beyond are sealed).
  out.push(box(-h, s.keel, s.foreZ, h, top, s.hold.foreZ));
  out.push(box(-h, s.keel, s.hold.aftZ, h, top, s.aftZ));
  // The deck around the hatch, and the hatch's coaming.
  const c = s.hatch.coaming;
  out.push(box(-h, s.deck, s.foreZ, h, top, hatch.foreZ));
  out.push(box(-h, s.deck, hatch.aftZ, h, top, s.aftZ));
  out.push(box(-h, s.deck, hatch.foreZ, -hatch.half, top, hatch.aftZ));
  out.push(box(hatch.half, s.deck, hatch.foreZ, h, top, hatch.aftZ));
  out.push(
    box(
      -hatch.half - 0.15,
      top,
      hatch.foreZ - 0.15,
      hatch.half + 0.15,
      top + c,
      hatch.foreZ,
    ),
    box(
      -hatch.half - 0.15,
      top,
      hatch.aftZ,
      hatch.half + 0.15,
      top + c,
      hatch.aftZ + 0.15,
    ),
    box(-hatch.half - 0.15, top, hatch.foreZ, -hatch.half, top + c, hatch.aftZ),
    box(hatch.half, top, hatch.foreZ, hatch.half + 0.15, top + c, hatch.aftZ),
  );
  // The deckhouse: walls (the front open at its door) and roof.
  const w = bd.wall,
    d = bd.door;
  // Back and sides: solid below and above the window band and at the piers between panes,
  // matching the model's `windowedWall` (piers WINDOW_PIER of a pane either side of each joint).
  const band = bd.frontWindow;
  const windowed = (
    along: 'x' | 'z',
    a0: number,
    a1: number,
    f0: number,
    f1: number,
    panes: number,
  ) => {
    const piece = (p0: number, p1: number, y0: number, y1: number) =>
      out.push(
        along === 'x'
          ? box(p0, y0, f0, p1, y1, f1)
          : box(f0, y0, p0, f1, y1, p1),
      );
    piece(a0, a1, top, band.low);
    piece(a0, a1, band.high, bd.top);
    const span = (a1 - a0) / panes;
    for (let i = 0; i <= panes; i++) {
      const c = a0 + span * i;
      piece(
        Math.max(a0, c - span * WINDOW_PIER),
        Math.min(a1, c + span * WINDOW_PIER),
        band.low,
        band.high,
      );
    }
  };
  windowed('x', -bd.half, bd.half, bd.aftZ - w, bd.aftZ, bd.backPanes);
  for (const side of [-1, 1]) {
    const f0 = side > 0 ? bd.half - w : -bd.half,
      f1 = f0 + w;
    // The front corner's 45° chamfer stays solid.
    out.push(box(f0, top, bd.foreZ, f1, bd.top, bd.foreZ + band.corner));
    windowed('z', bd.foreZ + band.corner, bd.aftZ, f0, f1, bd.sidePanes);
  }
  // The front either side of the door: solid below and above its window, and at the piers.
  const fw = bd.frontWindow;
  for (const side of [-1, 1]) {
    const outer = side * bd.half,
      inner = side * d.half,
      open0 = side * (bd.half - fw.corner - fw.pier),
      open1 = side * (d.half + fw.pier),
      x = (a: number, b: number) => [Math.min(a, b), Math.max(a, b)] as const;
    const [a0, a1] = x(outer, inner),
      [p0, p1] = x(outer, open0),
      [q0, q1] = x(open1, inner);
    out.push(
      box(a0, top, bd.foreZ, a1, fw.low, bd.foreZ + w),
      box(a0, fw.high, bd.foreZ, a1, bd.top, bd.foreZ + w),
      box(p0, fw.low, bd.foreZ, p1, fw.high, bd.foreZ + w),
      box(q0, fw.low, bd.foreZ, q1, fw.high, bd.foreZ + w),
    );
  }
  out.push(box(-d.half, d.top, bd.foreZ, d.half, bd.top, bd.foreZ + w));
  const access = s.upperAccess;
  out.push(
    box(
      -bd.half - 0.1,
      bd.top,
      bd.foreZ - 0.1,
      bd.half + 0.1,
      bd.top + 0.22,
      access.foreZ,
    ),
    box(
      -bd.half - 0.1,
      bd.top,
      access.aftZ,
      bd.half + 0.1,
      bd.top + 0.22,
      bd.aftZ + 0.1,
    ),
    box(
      -bd.half - 0.1,
      bd.top,
      access.foreZ,
      -access.half,
      bd.top + 0.22,
      access.aftZ,
    ),
    box(
      access.half,
      bd.top,
      access.foreZ,
      bd.half + 0.1,
      bd.top + 0.22,
      access.aftZ,
    ),
  );
  // The wheelhouse walls on top (open through its aft doorway), wings, and funnel.
  const wh = s.wheelhouse,
    wg = s.wings,
    roof = bd.top + 0.22;
  const ww = 0.18,
    wheelDoor = 0.9;
  out.push(
    box(-wh.half, roof, wh.foreZ, wh.half, wh.top + 0.18, wh.foreZ + ww),
  );
  out.push(
    box(-wh.half, roof, wh.foreZ, -wh.half + ww, wh.top + 0.18, wh.aftZ),
  );
  out.push(box(wh.half - ww, roof, wh.foreZ, wh.half, wh.top + 0.18, wh.aftZ));
  out.push(
    box(-wh.half, roof, wh.aftZ - ww, -wheelDoor, wh.top + 0.18, wh.aftZ),
  );
  out.push(box(wheelDoor, roof, wh.aftZ - ww, wh.half, wh.top + 0.18, wh.aftZ));
  out.push(
    box(
      -wheelDoor,
      roof + 2.2,
      wh.aftZ - ww,
      wheelDoor,
      wh.top + 0.18,
      wh.aftZ,
    ),
  );
  out.push(
    box(-1.7, roof, wh.foreZ + 0.35, 1.7, roof + 0.8, wh.foreZ + 0.85),
    box(1.55, roof, wh.aftZ - 1.15, 2.15, roof + 0.55, wh.aftZ - 0.55),
  );
  const roofHole = { half: 0.9, foreZ: wh.foreZ + 1.25, aftZ: wh.foreZ + 2.75 };
  out.push(
    box(
      -wh.half - 0.25,
      wh.top,
      wh.foreZ - 0.5,
      wh.half + 0.25,
      wh.top + 0.14,
      roofHole.foreZ,
    ),
    box(
      -wh.half - 0.25,
      wh.top,
      roofHole.aftZ,
      wh.half + 0.25,
      wh.top + 0.14,
      wh.aftZ + 0.1,
    ),
    box(
      -wh.half - 0.25,
      wh.top,
      roofHole.foreZ,
      -roofHole.half,
      wh.top + 0.14,
      roofHole.aftZ,
    ),
    box(
      roofHole.half,
      wh.top,
      roofHole.foreZ,
      wh.half + 0.25,
      wh.top + 0.14,
      roofHole.aftZ,
    ),
  );
  out.push(box(-wg.half, roof, wg.foreZ, wg.half, roof + 0.12, wg.aftZ));
  const f = s.funnel,
    lean = Math.tan(f.rake) * (f.top - roof);
  out.push(
    hull(
      [-1, 1].flatMap((sx) =>
        [-1, 1].flatMap((sz) => [
          new THREE.Vector3(sx * f.rx, roof, f.z + sz * f.rz),
          new THREE.Vector3(
            sx * f.rx * 0.95,
            f.top,
            f.z + lean + sz * f.rz * 0.95,
          ),
        ]),
      ),
    ),
  );
  // The binnacle and the chart table inside the deckhouse.
  out.push(box(-0.3, top, bd.foreZ + 1.1, 0.3, top + 1.05, bd.foreZ + 1.5));
  out.push(box(1.8, top, bd.aftZ - 1.5, 3.0, top + 0.9, bd.aftZ - 0.25));
  // The foremast, the fallen derrick, and the deck gear.
  const m = s.mast;
  out.push(
    box(-m.radius, top, m.z - m.radius, m.radius, m.top, m.z + m.radius),
  );
  out.push(beam(BOOM.from, BOOM.to, BOOM.radius));
  for (const g of DECK_GEAR) {
    const size = GEAR_SIZE[g.kind],
      r = Math.max(size.x, size.z);
    out.push(
      box(
        g.at.x - r,
        g.at.y,
        g.at.z - r,
        g.at.x + r,
        g.at.y + size.h,
        g.at.z + r,
      ),
    );
  }
  // The cargo in the hold.
  for (const k of HOLD_CARGO)
    out.push(
      box(
        k.at.x - k.half.x,
        k.at.y - k.half.y,
        k.at.z - k.half.z,
        k.at.x + k.half.x,
        k.at.y + k.half.y,
        k.at.z + k.half.z,
      ),
    );
  return out.map((c) => placed(c, SHIP_POSE));
}

/** Soft limits in the cavern: the walls and the roof (but not in the shaft). */
export function easeInWreck(p: Readonly<Vec3>, dir: Vec3): Vec3 {
  const e = WRECK.ease,
    w = WRECK.walls,
    s = WRECK.shaft;
  if (inLinkApproach(WRECK_LINK_FRAME, 1, p)) return dir;
  if (dir.x * p.x > 0) dir.x *= ease(Math.abs(p.x) - (w.x - e.inset), e.band);
  if (dir.z < 0) dir.z *= ease(w.farZ + e.inset - p.z, e.band);
  if (dir.z > 0) dir.z *= ease(p.z - (w.nearZ - e.inset), e.band);
  if (dir.y > 0 && Math.hypot(p.x - s.x, p.z - s.z) > 1.2)
    dir.y *= ease(p.y - (WRECK.ceiling - e.up), e.band);
  return dir;
}
function ease(past: number, band: number): number {
  if (past <= 0) return 1;
  if (past < band) return 1 - 0.94 * smooth(past / band);
  return 0.06 * (1 - smooth((past - band) / 2));
}
