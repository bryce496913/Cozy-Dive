import {
  CAVE,
  CAVE_FRAME,
  ICE,
  ICE_FRAME,
  SECRET,
  SECRET_ICE_FRAME,
  SECRET_OUTER_FRAME,
  WRECK_LINK_FRAME,
  CAVE_LINK_FRAME,
  ICE_GATE_FRAME,
  GROTTO,
  GROTTO_FRAME,
  grottoToTank,
  CLEFT,
  CLEFT_FRAME,
  CREVICE,
  CREVICE_FRAME,
  KELP,
  KELP_FRAME,
  PASSAGE,
  TUNNEL_FRAME,
  cleftToTank,
  type PassageFrame,
} from '../config/passage';
import type { Vec3 } from '../config/world';
import { SINKHOLE, SINKHOLE_FRAME, WRECK, WRECK_FRAME } from '../config/wreck';

/**
 * v0.4 Pass 023: the passage between the tank's hidden crevice and the outer waters' tunnel.
 *
 * The two ends are rigid copies of each other: the tunnel begins where the channel's threshold
 * is, turned to the tunnel's heading, with at least the channel's cross-section. Crossing the
 * threshold maps the swimmer's position, velocity and look across exactly, so control never
 * stops and nothing jumps; the darkness, which peaks at the threshold on both sides, hides the
 * change of world. Pure (no allocation in the per-frame paths).
 */
export type WaterWorldId =
  'aquarium' | 'outer' | 'kelp' | 'cave' | 'ice' | 'wreck';

/** Heading (camera yaw) that looks along a horizontal direction: forward = (-sin, -cos). */
export const headingOf = (d: { x: number; z: number }): number =>
  Math.atan2(-d.x, -d.z);

/** Signed distance past a frame's threshold, along its forward direction. */
export function depthPast(frame: PassageFrame, p: Vec3): number {
  return (
    (p.x - frame.origin.x) * frame.forward.x +
    (p.z - frame.origin.z) * frame.forward.z
  );
}

/** Rotate a horizontal vector by a yaw change (positive turns left, as the camera does). */
function rotate(v: Vec3, turn: number, out: Vec3): Vec3 {
  const c = Math.cos(turn),
    s = Math.sin(turn),
    x = v.x,
    z = v.z;
  out.x = c * x + s * z;
  out.y = v.y;
  out.z = -s * x + c * z;
  return out;
}
const scratch: Vec3 = { x: 0, y: 0, z: 0 };

/** The yaw change from one frame to the other. */
export function frameTurn(from: PassageFrame, to: PassageFrame): number {
  return headingOf(to.forward) - headingOf(from.forward);
}
/** Map a point from one frame into the other (in place into `out`). */
export function mapPoint(
  p: Vec3,
  from: PassageFrame,
  to: PassageFrame,
  out: Vec3,
): Vec3 {
  scratch.x = p.x - from.origin.x;
  scratch.y = p.y - from.origin.y;
  scratch.z = p.z - from.origin.z;
  rotate(scratch, frameTurn(from, to), out);
  out.x += to.origin.x;
  out.y += to.origin.y;
  out.z += to.origin.z;
  return out;
}
/** Map a direction or velocity (rotation only). */
export function mapVector(
  v: Vec3,
  from: PassageFrame,
  to: PassageFrame,
  out: Vec3,
): Vec3 {
  return rotate(v, frameTurn(from, to), out);
}

/** The frame a world's end of the tank passage uses (the kelp forest's and cave's are their own). */
export const passageFrame = (world: WaterWorldId): PassageFrame =>
  world === 'aquarium'
    ? CREVICE_FRAME
    : world === 'kelp'
      ? KELP_FRAME
      : world === 'cave'
        ? CAVE_FRAME
        : world === 'ice'
          ? ICE_FRAME
          : world === 'wreck'
            ? WRECK_FRAME
            : TUNNEL_FRAME;

/** Whether `p` is inside the crevice channel's cross-section (for the darkness and the swap). */
export function inChannel(p: Vec3): boolean {
  return (
    p.x <= CREVICE.mouthX + 0.4 &&
    p.x >= CREVICE.endX - 0.3 &&
    Math.abs(p.y - CREVICE.centre.y) <= CREVICE.halfHeight + 0.2 &&
    Math.abs(p.z - CREVICE.centre.z) <= CREVICE.halfDepth + 0.2
  );
}

/**
 * Which world the swimmer should be in after this frame: in the tank, past the threshold inside
 * the channel (when the outer waters are ready); in the outer waters, back out of the tunnel's
 * start. Hysteresis keeps a swimmer hovering at the threshold from flickering between worlds.
 */
export function passageTarget(
  world: WaterWorldId,
  p: Vec3,
  outerReady: boolean,
): WaterWorldId {
  if (world === 'aquarium')
    return outerReady &&
      inChannel(p) &&
      depthPast(CREVICE_FRAME, p) > PASSAGE.hysteresis
      ? 'outer'
      : 'aquarium';
  return depthPast(TUNNEL_FRAME, p) < -PASSAGE.hysteresis &&
    Math.abs(p.y - TUNNEL_FRAME.origin.y) < 3
    ? 'aquarium'
    : 'outer';
}

/**
 * Darkness over the view (0..PASSAGE.darkPeak): it deepens towards the threshold and clears again
 * past it, identically on both sides, so the world change happens at its darkest.
 */
export function passageDarkness(world: WaterWorldId, p: Vec3): number {
  if (world === 'aquarium')
    return inChannel(p) ? darkness(CREVICE_FRAME, p) : 0;
  // v0.6 Pass 034: the kelp forest has two as well: its tunnel and the grotto to the sea cave.
  if (world === 'kelp')
    return Math.max(
      inKelpTunnel(p) ? darkness(KELP_FRAME, p) : 0,
      inGrotto(p) ? darkness(GROTTO_FRAME, p) : 0,
      sinkholeDarkness(p),
    );
  if (world === 'wreck')
    return Math.max(wreckShaftDarkness(p), linkDarkness(WRECK_END, p));
  if (world === 'cave')
    return Math.max(
      inCaveTunnel(p) ? darkness(CAVE_FRAME, p) : 0,
      inBackTunnel(p) ? darkness(ICE_GATE_FRAME, p) : 0,
      linkDarkness(CAVE_END, p),
    );
  if (world === 'ice')
    return Math.max(
      inIceTunnel(p) ? darkness(ICE_FRAME, p) : 0,
      linkDarkness(ICE_END, p),
    );
  // The outer waters have two: the tunnel from the tank, and the cleft to the kelp forest.
  return Math.max(
    darkness(TUNNEL_FRAME, p),
    inCleft(p) ? darkness(CLEFT_FRAME, p) : 0,
    linkDarkness(OUTER_END, p),
  );
}
function darkness(frame: PassageFrame, p: Vec3): number {
  const d = Math.abs(depthPast(frame, p)),
    t = Math.max(0, 1 - d / PASSAGE.darkReach);
  return PASSAGE.darkPeak * t * t * (3 - 2 * t);
}

/**
 * The sinkhole (kelp forest): darkening steadily from its mouth down to the threshold, where it is
 * as dark as any passage, so the change of world is hidden there.
 */
export function sinkholeDarkness(p: Vec3): number {
  if (!inSinkhole(p)) return 0;
  const mouth = 0,
    t = Math.max(0, Math.min(1, (mouth - p.y) / (mouth - SINKHOLE.threshold))),
    below = Math.max(0, SINKHOLE.threshold - p.y);
  return PASSAGE.darkPeak * Math.max(t * t * (3 - 2 * t), below > 0 ? 1 : 0);
}
/** The shaft in the wreck's roof: as dark as the threshold above, clearing towards the cavern. */
export function wreckShaftDarkness(p: Vec3): number {
  const s = WRECK.shaft;
  if (Math.hypot(p.x - s.x, p.z - s.z) > SINKHOLE.radius + 0.6) return 0;
  const t = Math.max(
    0,
    Math.min(1, (p.y - WRECK.ceiling) / (s.threshold - WRECK.ceiling)),
  );
  return PASSAGE.darkPeak * t * t * (3 - 2 * t);
}
/** Whether `p` (kelp forest) is down in the sinkhole's shaft, below its mouth. */
export function inSinkhole(p: Vec3): boolean {
  return (
    p.y < 0.5 &&
    Math.hypot(p.x - SINKHOLE.x, p.z - SINKHOLE.z) < SINKHOLE.radius + 0.4
  );
}
/**
 * Distance from the sinkhole (kelp forest; for loading and releasing the wreck): from its mouth, or
 * from its shaft for a swimmer already down it. Measured from the mouth alone, the last metre above
 * the threshold was out of reach: whoever swam down before the wreck had loaded had its loading
 * stopped, and waited in the dark for a ship that never came.
 */
export function sinkholeDistance(p: Vec3): number {
  return Math.hypot(p.x - SINKHOLE.x, Math.max(p.y, 0), p.z - SINKHOLE.z);
}

const local: Vec3 = { x: 0, y: 0, z: 0 };
/** v0.6 Pass 032: whether `p` (outer waters) is inside the cleft's channel. */
export function inCleft(p: Vec3): boolean {
  return inChannel(cleftToTank(p, local));
}
/** v0.6 Pass 046: whether `p` (sea cave) is in its back tunnel's tube, near or past its end. */
export function inBackTunnel(p: Vec3): boolean {
  const t = CAVE.backTunnel;
  return p.z < t.endZ + 6 && Math.hypot(p.x - t.x, p.y - t.y) < t.radius + 0.4;
}
/** v0.6 Pass 046: whether `p` (under the ice) is in its tunnel, from its start to the rock wall. */
export function inIceTunnel(p: Vec3): boolean {
  const t = ICE.tunnel;
  return p.z > t.wallZ - 1 && Math.hypot(p.x, p.y - t.y) < t.radius + 0.4;
}
/** v0.6 Pass 046: distance from the cave's back threshold (for loading and releasing the ice). */
export function iceGateDistance(p: Vec3): number {
  const o = ICE_GATE_FRAME.origin;
  return Math.hypot(p.x - o.x, p.y - o.y, p.z - o.z);
}
/** v0.6 Pass 032: whether `p` (kelp forest) is in its tunnel, from its start to the wall. */
export function inKelpTunnel(p: Vec3): boolean {
  const t = KELP.tunnel;
  return (
    p.z <= t.startZ &&
    p.z >= t.wallZ - 0.5 &&
    Math.abs(p.x - KELP_FRAME.origin.x) <= t.radius + 0.3 &&
    Math.abs(p.y - t.y) <= t.radius + 0.3
  );
}
/** v0.6 Pass 034: whether `p` (kelp forest) is inside the grotto's channel. */
export function inGrotto(p: Vec3): boolean {
  return inChannel(grottoToTank(p, local));
}
/** v0.6 Pass 034: whether `p` (sea cave) is in its tunnel, from its start to the cavern. */
export function inCaveTunnel(p: Vec3): boolean {
  const t = CAVE.tunnel;
  return (
    p.z <= t.startZ &&
    p.z >= t.openZ - 0.5 &&
    Math.abs(p.x - CAVE_FRAME.origin.x) <= t.radius + 0.3 &&
    Math.abs(p.y - t.y) <= t.radius + 0.3
  );
}
/** v0.6 Pass 034: distance from the grotto's mouth in the kelp forest (to load the sea cave). */
export function grottoDistance(p: Vec3): number {
  return Math.hypot(
    p.x - (GROTTO.offset.x - CREVICE.mouthX),
    p.y - (CREVICE.centre.y + GROTTO.offset.y),
    p.z - (GROTTO.offset.z - CREVICE.centre.z),
  );
}
/** Distance from the cleft's mouth in the outer waters (for loading and releasing the kelp forest). */
export function cleftDistance(p: Vec3): number {
  return Math.hypot(
    p.x - (CLEFT.offset.x - CREVICE.mouthX),
    p.y - (CREVICE.centre.y + CLEFT.offset.y),
    p.z - (CLEFT.offset.z - CREVICE.centre.z),
  );
}

/** Playtest: within a small tunnel mouth's bore (sideways and vertically from its axis). */
function inBore(frame: PassageFrame, p: Vec3, radius: number): boolean {
  return (
    Math.hypot(
      p.y - frame.origin.y,
      (p.x - frame.origin.x) * frame.forward.z -
        (p.z - frame.origin.z) * frame.forward.x,
    ) < radius
  );
}
/**
 * Playtest: the two linking tunnels (ice and outer reef; shipwreck and sea cave) cross like the
 * other tunnels: not at the mouth, but deep inside, where the channel is darkest, the same depth
 * into the crevice as the tank's own threshold. Each end has its threshold (facing in) and the
 * same point facing out; a crossing maps from one end's way in to the other end's way out, so the
 * swimmer arrives deep in the far tunnel, facing out, and swims out of the dark.
 */
export const LINK_DEPTH = CREVICE.mouthX - CREVICE_FRAME.origin.x;
interface LinkEnd {
  readonly inward: PassageFrame;
  readonly outward: PassageFrame;
}
function linkEnd(
  mouth: PassageFrame,
  inward: 1 | -1,
  depth = LINK_DEPTH,
): LinkEnd {
  const fx = mouth.forward.x * inward,
    fz = mouth.forward.z * inward,
    origin = {
      x: mouth.origin.x + fx * depth,
      y: mouth.origin.y,
      z: mouth.origin.z + fz * depth,
    };
  return {
    inward: { origin, forward: { x: fx, z: fz } },
    outward: { origin, forward: { x: -fx, z: -fz } },
  };
}
const ICE_END = linkEnd(SECRET_ICE_FRAME, 1),
  OUTER_END = linkEnd(SECRET_OUTER_FRAME, -1),
  WRECK_END = linkEnd(WRECK_LINK_FRAME, 1),
  CAVE_END = linkEnd(CAVE_LINK_FRAME, -1);
/**
 * The linking tunnels darken like the others: deepest at the swap point inside the formation and
 * clearing towards its mouth, the same on both sides, so the change of world is never seen.
 */
function linkDarkness(end: LinkEnd, p: Vec3): number {
  const d = depthPast(end.inward, p);
  return d > -PASSAGE.darkReach &&
    d < LINK_DEPTH &&
    inBore(end.inward, p, SECRET.radius + 0.5)
    ? darkness(end.inward, p)
    : 0;
}
/** Just past a linking tunnel's deep threshold, inside its bore. */
function through(end: LinkEnd, p: Vec3): boolean {
  const d = depthPast(end.inward, p);
  return (
    d > PASSAGE.hysteresis &&
    d < PASSAGE.hysteresis + 1 &&
    inBore(end.inward, p, SECRET.radius)
  );
}

/** A change of world: the target, and the frames to map position, velocity and look between. */
export interface Crossing {
  readonly target: WaterWorldId;
  readonly from: PassageFrame;
  readonly to: PassageFrame;
}
const TANK_TO_OUTER: Crossing = {
    target: 'outer',
    from: CREVICE_FRAME,
    to: TUNNEL_FRAME,
  },
  OUTER_TO_TANK: Crossing = {
    target: 'aquarium',
    from: TUNNEL_FRAME,
    to: CREVICE_FRAME,
  },
  OUTER_TO_KELP: Crossing = {
    target: 'kelp',
    from: CLEFT_FRAME,
    to: KELP_FRAME,
  },
  KELP_TO_OUTER: Crossing = {
    target: 'outer',
    from: KELP_FRAME,
    to: CLEFT_FRAME,
  },
  KELP_TO_CAVE: Crossing = {
    target: 'cave',
    from: GROTTO_FRAME,
    to: CAVE_FRAME,
  },
  CAVE_TO_KELP: Crossing = {
    target: 'kelp',
    from: CAVE_FRAME,
    to: GROTTO_FRAME,
  },
  /** v0.6 Pass 046: the sea cave's back tunnel and the waters under the ice. */
  CAVE_TO_ICE: Crossing = {
    target: 'ice',
    from: ICE_GATE_FRAME,
    to: ICE_FRAME,
  },
  ICE_TO_CAVE: Crossing = {
    target: 'cave',
    from: ICE_FRAME,
    to: ICE_GATE_FRAME,
  },
  /** The kelp forest's sinkhole and the shipwreck's cavern: down and back up the same shaft. */
  KELP_TO_WRECK: Crossing = {
    target: 'wreck',
    from: SINKHOLE_FRAME,
    to: WRECK_FRAME,
  },
  /** Playtest: the secret tunnel from under the ice to the outer reef's cliff (one way). */
  ICE_TO_OUTER: Crossing = {
    target: 'outer',
    from: ICE_END.inward,
    to: OUTER_END.outward,
  },
  /** Playtest: the secret tunnel the other way, from the outer reef's cliff to the ice. */
  OUTER_TO_ICE: Crossing = {
    target: 'ice',
    from: OUTER_END.inward,
    to: ICE_END.outward,
  },
  /** Playtest: the tunnel between the shipwreck's cavern and the sea cave (both ways). */
  WRECK_TO_CAVE: Crossing = {
    target: 'cave',
    from: WRECK_END.inward,
    to: CAVE_END.outward,
  },
  CAVE_TO_WRECK: Crossing = {
    target: 'wreck',
    from: CAVE_END.inward,
    to: WRECK_END.outward,
  },
  WRECK_TO_KELP: Crossing = {
    target: 'kelp',
    from: WRECK_FRAME,
    to: SINKHOLE_FRAME,
  };
/**
 * v0.6 Pass 032: whether to change world this frame, and how. The tank and the outer waters are
 * linked by the crevice and tunnel (as before); the outer waters and the kelp forest by the cleft
 * and the kelp tunnel. A world is entered only when it is ready; hysteresis applies both ways.
 */
export function crossing(
  world: WaterWorldId,
  p: Vec3,
  ready: {
    readonly outer: boolean;
    readonly kelp: boolean;
    /** v0.6 Pass 034: the sea cave, beyond the kelp forest's grotto. */
    readonly cave?: boolean;
    /** v0.6 Pass 046: the waters under the ice, beyond the cave's back tunnel. */
    readonly ice?: boolean;
    /** The shipwreck, down the kelp forest's sinkhole. */
    readonly wreck?: boolean;
  },
): Crossing | null {
  if (world === 'wreck') {
    if (ready.cave && through(WRECK_END, p)) return WRECK_TO_CAVE;
    return ready.kelp &&
      p.y > WRECK_FRAME.origin.y + PASSAGE.hysteresis &&
      Math.hypot(p.x - WRECK_FRAME.origin.x, p.z - WRECK_FRAME.origin.z) <
        SINKHOLE.radius + 0.4
      ? WRECK_TO_KELP
      : null;
  }
  if (world === 'ice') {
    if (ready.outer && through(ICE_END, p)) return ICE_TO_OUTER;
    return ready.cave &&
      depthPast(ICE_FRAME, p) < -PASSAGE.hysteresis &&
      Math.abs(p.y - ICE_FRAME.origin.y) < 3
      ? ICE_TO_CAVE
      : null;
  }
  if (world === 'aquarium')
    return passageTarget('aquarium', p, ready.outer) === 'outer'
      ? TANK_TO_OUTER
      : null;
  if (world === 'outer') {
    if (passageTarget('outer', p, true) === 'aquarium') return OUTER_TO_TANK;
    if (ready.ice && through(OUTER_END, p)) return OUTER_TO_ICE;
    return ready.kelp &&
      inCleft(p) &&
      depthPast(CLEFT_FRAME, p) > PASSAGE.hysteresis
      ? OUTER_TO_KELP
      : null;
  }
  if (world === 'cave') {
    if (
      ready.ice &&
      inBackTunnel(p) &&
      depthPast(ICE_GATE_FRAME, p) > PASSAGE.hysteresis
    )
      return CAVE_TO_ICE;
    if (ready.wreck && through(CAVE_END, p)) return CAVE_TO_WRECK;
    return ready.kelp &&
      depthPast(CAVE_FRAME, p) < -PASSAGE.hysteresis &&
      Math.abs(p.y - CAVE_FRAME.origin.y) < 3
      ? CAVE_TO_KELP
      : null;
  }
  if (
    ready.outer &&
    depthPast(KELP_FRAME, p) < -PASSAGE.hysteresis &&
    Math.abs(p.y - KELP_FRAME.origin.y) < 3
  )
    return KELP_TO_OUTER;
  if (
    ready.wreck &&
    inSinkhole(p) &&
    p.y < SINKHOLE_FRAME.origin.y - PASSAGE.hysteresis
  )
    return KELP_TO_WRECK;
  return ready.cave &&
    inGrotto(p) &&
    depthPast(GROTTO_FRAME, p) > PASSAGE.hysteresis
    ? KELP_TO_CAVE
    : null;
}

/**
 * Where "Return to the tank" puts the swimmer: just outside the crevice mouth, facing out towards
 * the room's right bank, level.
 */
export function returnPose(): {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
} {
  const out = { x: -CREVICE_FRAME.forward.x, z: -CREVICE_FRAME.forward.z };
  return {
    x: CREVICE.mouthX + out.x * PASSAGE.returnGap,
    y: CREVICE.centre.y,
    z: CREVICE.centre.z + out.z * PASSAGE.returnGap,
    yaw: headingOf(out),
    pitch: 0,
  };
}

/** Distance from the crevice mouth (for loading and releasing the outer waters). */
export function mouthDistance(p: Vec3): number {
  return Math.hypot(
    p.x - CREVICE.mouthX,
    p.y - CREVICE.centre.y,
    p.z - CREVICE.centre.z,
  );
}

const dist = (p: Vec3, o: Vec3) => Math.hypot(p.x - o.x, p.y - o.y, p.z - o.z);
/**
 * Playtest: how far the swimmer, in world `from`, is from a way into world `to` (Infinity when
 * there is none). With two-way links a world can be reached from several neighbours, so each is
 * loaded as the swimmer nears any of its entrances.
 */
export function entryDistance(
  from: WaterWorldId,
  to: WaterWorldId,
  p: Vec3,
): number {
  switch (`${from}>${to}`) {
    case 'aquarium>outer':
      return mouthDistance(p);
    case 'kelp>outer':
      return dist(p, KELP_FRAME.origin);
    case 'ice>outer':
      return dist(p, SECRET_ICE_FRAME.origin);
    case 'outer>kelp':
      return cleftDistance(p);
    case 'cave>kelp':
      return dist(p, CAVE_FRAME.origin);
    case 'wreck>kelp':
      // Measured in 3D: the shaft is overhead, so most of the ship is far from it.
      return dist(p, WRECK_FRAME.origin);
    case 'kelp>cave':
      return grottoDistance(p);
    case 'ice>cave':
      return dist(p, ICE_FRAME.origin);
    case 'wreck>cave':
      return dist(p, WRECK_LINK_FRAME.origin);
    case 'cave>ice':
      return iceGateDistance(p);
    case 'outer>ice':
      return dist(p, SECRET_OUTER_FRAME.origin);
    case 'kelp>wreck':
      return sinkholeDistance(p);
    case 'cave>wreck':
      return dist(p, CAVE_LINK_FRAME.origin);
    default:
      return Infinity;
  }
}

/** How near the swimmer must be to a world's entrance to load it, and how far to let it go. */
export interface Reach {
  readonly preload: number;
  readonly release: number;
}
/**
 * Mobile memory: whether world `id` is wanted while the swimmer is in `current`. Only the world
 * the swimmer is in and the worlds whose entrances are near are kept; a world further back is let
 * go and loads again, like any other, as the swimmer nears its entrance. `edge` is `preload` to
 * decide whether to start loading it, `release` to decide whether to keep it once loaded.
 */
export function worldWanted(
  id: WaterWorldId,
  current: WaterWorldId,
  p: Vec3,
  swimming: boolean,
  reach: Reach,
  edge: 'preload' | 'release',
): boolean {
  if (id === current) return true;
  return swimming && entryDistance(current, id, p) < reach[edge];
}
