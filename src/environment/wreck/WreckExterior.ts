import * as THREE from 'three';
import {
  breachOpen,
  DARK,
  hullInset,
  RUDDER,
  RUST,
  SCREW,
  serviceBreachOpen,
  STEEL,
} from './ShipwreckModel';
import { COLOURS, type Fittings, type Point } from './WreckParts';
import {
  DECK_GEAR,
  DECK_TOP,
  deckTopAt,
  GEAR_SIZE,
  hullX,
  railAt,
  SHIP,
} from './WreckLayout';

const {
  machine,
  casting,
  brass,
  dial,
  signal,
  teak,
  rope,
  green,
  glass,
  canvas,
} = COLOURS;
/** Top of the boat deck (the deckhouse's roof). */
const ROOF = SHIP.bridge.top + 0.22;

/** A point on the drawn plating and the direction it faces. */
function onHull(
  side: number,
  y: number,
  z: number,
): { at: Point; n: THREE.Vector3 } {
  const e = 0.05,
    x = hullX(z, y) - hullInset(y, z);
  return {
    at: [side * x, y, z],
    n: new THREE.Vector3(
      side,
      -(hullX(z, y + e) - hullX(z, y - e)) / (2 * e),
      -(hullX(z + e, y) - hullX(z - e, y)) / (2 * e),
    ).normalize(),
  };
}

/** Portholes, the rubbing strake, riveted seams, hawse pipes and the anchors' own ironwork. */
export function hullFittings(f: Fittings): void {
  const turn = new THREE.Quaternion(),
    forward = new THREE.Vector3(0, 0, 1);
  const seated = (g: THREE.BufferGeometry, at: Point, n: THREE.Vector3) =>
    g
      .applyQuaternion(turn.setFromUnitVectors(forward, n))
      .translate(at[0], at[1], at[2]);
  for (const side of [-1, 1]) {
    for (const [z, y] of [
      [-51.4, 7.7],
      [-50, 7.7],
      [-48.6, 7.7],
      [-16.4, 6],
      [-15.2, 6],
      [-14, 6],
    ]) {
      const { at, n } = onHull(side, y, z);
      // A pressed rim round thick, dark glass, and the deadlight's hinge above it.
      f.add(seated(new THREE.TorusGeometry(0.21, 0.045, 4, 10), at, n), brass);
      const pane = new THREE.CircleGeometry(0.2, 10);
      pane.translate(0, 0, 0.02);
      f.add(seated(pane, at, n), glass, 0);
      const hinge = new THREE.BoxGeometry(0.16, 0.07, 0.07);
      hinge.translate(0, 0.27, 0.02);
      f.add(seated(hinge, at, n), casting);
    }
    // A half-round strake below the deck edge, bow to stern.
    const strake = DECK_TOP - 0.42,
      line: Point[] = [];
    for (let z = SHIP.bowZ - 1.6; z <= SHIP.sternZ - 0.9; z += 1.05)
      if (hullX(z, strake) > 0.4) line.push(onHull(side, strake, z).at);
    for (let i = 0; i + 1 < line.length; i++)
      f.bar(line[i], line[i + 1], 0.07, STEEL, 5);
    // Rivets along the three seams a swimmer passes, left out where the plating is torn.
    for (const seam of [3, 4, 5]) {
      const y = 0.2 + seam * 1.15 + 0.07,
        heads: Point[] = [];
      for (let z = SHIP.foreZ - 2; z < SHIP.sternZ - 3; z += 0.4)
        if ((side > 0 ? breachOpen(z, y) : serviceBreachOpen(z, y)) < -0.12)
          heads.push(onHull(side, y, z).at);
      f.rivets(heads, [side, 0.02, 0], 0.035, RUST);
    }
    // The hawse pipe's lip, and the anchor's ring, crown and palms.
    const z = SHIP.forecastle.aftZ - 2.9,
      top = DECK_TOP + SHIP.forecastle.rise,
      hawse = onHull(side, top - 0.45, z);
    f.add(
      seated(new THREE.TorusGeometry(0.2, 0.06, 5, 10), hawse.at, hawse.n),
      casting,
    );
    const x = side * (hullX(z, top - 1.2) + 0.12);
    f.ring('x', [x, top - 0.55, z], 0.12, 0.03, DARK, 8);
    f.bar([x, top - 0.85, z - 0.42], [x, top - 0.85, z + 0.42], 0.045, DARK, 6);
    f.box(
      [x - 0.12, top - 2.45, z - 0.16],
      [x + 0.12, top - 2.2, z + 0.16],
      DARK,
      0.04,
    );
    for (const s of [-1, 1])
      f.box(
        [x - 0.16, top - 2, z + s * 0.52 - 0.09],
        [x + 0.16, top - 1.66, z + s * 0.52 + 0.09],
        DARK,
        0.05,
      );
  }
}

/** Stays along the bulwarks, the hatch's stiffened coaming and its ladder, the mast's irons. */
export function deckFittings(f: Fittings): void {
  for (const side of [-1, 1])
    for (let z = SHIP.foreZ + 0.4; z < SHIP.aftZ; z += 1.7) {
      const deck = deckTopAt(z),
        x = side * (hullX(z, deck) - 0.1),
        g = new THREE.ExtrudeGeometry(
          new THREE.Shape([
            new THREE.Vector2(0, 0),
            new THREE.Vector2(-0.34, 0),
            new THREE.Vector2(-0.1, railAt(z) - deck - 0.12),
            new THREE.Vector2(0, railAt(z) - deck - 0.12),
          ]),
          { depth: 0.05, bevelEnabled: false },
        );
      g.deleteAttribute('uv');
      if (side < 0) g.rotateY(Math.PI);
      g.translate(x, deck, z);
      f.add(g, STEEL);
    }
  const h = SHIP.hatch,
    top = DECK_TOP + h.coaming,
    out = h.half + 0.15;
  // A rolled bead round the coaming's lip, brackets below it.
  for (const x of [-out, out]) {
    f.bar(
      [x, top - 0.05, h.foreZ - 0.15],
      [x, top - 0.05, h.aftZ + 0.15],
      0.045,
      RUST,
      5,
    );
    for (let z = h.foreZ + 0.4; z < h.aftZ; z += 0.9)
      f.box(
        [Math.min(x, x + Math.sign(x) * 0.12), DECK_TOP, z - 0.025],
        [Math.max(x, x + Math.sign(x) * 0.12), top - 0.1, z + 0.025],
        STEEL,
      );
  }
  for (const z of [h.foreZ - 0.15, h.aftZ + 0.15]) {
    f.bar([-out, top - 0.05, z], [out, top - 0.05, z], 0.045, RUST, 5);
    const s = z < h.foreZ ? -1 : 1;
    for (let x = -1.6; x < 1.7; x += 0.8)
      f.box(
        [x - 0.025, DECK_TOP, Math.min(z, z + s * 0.12)],
        [x + 0.025, top - 0.1, Math.max(z, z + s * 0.12)],
        STEEL,
      );
  }
  // The ladder down the hatch's port side.
  const lx = -h.half + 0.1;
  for (const z of [-32.75, -32.3])
    f.bar([lx, top + 0.05, z], [lx, SHIP.hold.floor, z], 0.03, STEEL, 5);
  for (let y = SHIP.hold.floor + 0.35; y < top; y += 0.36)
    f.bar([lx, y, -32.75], [lx, y, -32.3], 0.022, STEEL, 5);

  const m = SHIP.mast,
    foot = DECK_TOP + SHIP.forecastle.rise,
    trees = m.top - 2.4;
  f.drum('y', [0, foot + 0.09, m.z], 0.36, 0.18, STEEL, 10, 0.27);
  for (const y of [foot + 1.6, trees - 0.12, trees + 0.95])
    f.drum('y', [0, y, m.z], 0.22, 0.12, RUST, 10);
  // Step irons up its after side, and the crow's nest's hoops, floor and knees.
  for (let y = foot + 0.6, s = 1; y < trees - 0.3; y += 0.4, s = -s)
    f.bar([s * 0.06, y, m.z + 0.12], [s * 0.26, y, m.z + 0.22], 0.02, STEEL, 4);
  f.ring('y', [0, trees + 0.85, m.z], 0.55, 0.035, STEEL, 14);
  f.ring('y', [0, trees + 0.5, m.z], 0.54, 0.025, STEEL, 14);
  f.drum('y', [0, trees + 0.17, m.z], 0.5, 0.05, teak, 14);
  for (const s of [-1, 1]) {
    f.bar(
      [s * 0.12, trees - 0.7, m.z],
      [s * 0.95, trees, m.z],
      0.035,
      STEEL,
      5,
    );
    f.drum('y', [s * 1.5, trees - 0.12, m.z], 0.07, 0.2, casting, 6);
  }
}

/** The deck machinery's working parts, in the same places and turned as `DECK_GEAR` says. */
export function gearFittings(f: Fittings): void {
  for (const g of DECK_GEAR) {
    const size = GEAR_SIZE[g.kind];
    f.within([g.at.x, g.at.y, g.at.z], g.yaw, () => {
      if (g.kind === 'winch' || g.kind === 'windlass') {
        const y = size.h * 0.6,
          r = size.h * 0.32;
        // Rope still on the barrel (the windlass has its chain wheels instead).
        const turns = g.kind === 'winch' ? 5 : 2;
        for (let i = 0; i < turns; i++) {
          const x = (i - (turns - 1) / 2) * (g.kind === 'winch' ? 0.11 : 1.1);
          if (g.kind === 'winch')
            f.ring('x', [x, y, 0], r + 0.02, 0.045, rope, 12, 4);
          else {
            f.drum('x', [x, y, 0], r + 0.08, 0.24, casting, 8);
            for (const s of [-1, 1])
              f.drum('x', [x + s * 0.13, y, 0], r + 0.13, 0.05, STEEL, 10);
          }
        }
        // The spur wheel and its pinion, the warping heads, the brake and a gearbox.
        const wheel = size.x * 0.6;
        f.drum('x', [wheel, y, 0], r + 0.1, 0.08, machine, 16);
        for (let i = 0; i < 16; i++) {
          const a = (i * Math.PI) / 8;
          f.bar(
            [wheel, y + Math.cos(a) * (r + 0.08), Math.sin(a) * (r + 0.08)],
            [wheel, y + Math.cos(a) * (r + 0.15), Math.sin(a) * (r + 0.15)],
            0.035,
            machine,
            4,
          );
        }
        f.drum('x', [wheel, y - 0.18, size.z * 0.62], 0.1, 0.14, casting, 8);
        for (const s of [-1, 1]) {
          f.drum('x', [s * size.x * 1.06, y, 0], 0.13, 0.22, casting, 10, 0.13);
          f.drum(
            'x',
            [s * size.x * 1.06 + s * 0.11, y, 0],
            0.19,
            0.04,
            casting,
            10,
          );
          f.drum(
            'x',
            [s * size.x * 0.85, size.h, 0],
            0.09,
            size.x * 0.22,
            casting,
            8,
          );
        }
        f.box(
          [-size.x * 0.72, size.h * 0.35, size.z * 0.12],
          [-size.x * 0.3, size.h * 0.62, size.z * 0.58],
          machine,
          0.03,
        );
        f.bar(
          [-size.x * 0.2, size.h * 0.35, -size.z * 0.5],
          [-size.x * 0.2, size.h * 1.02, -size.z * 0.75],
          0.025,
          STEEL,
          5,
        );
        f.handwheel('x', [-size.x * 0.68, size.h * 0.95, -size.z * 0.3], 0.14);
      } else if (g.kind === 'vent') {
        // A coaming at the deck, and the collar where the cowl turns on its pipe.
        f.drum('y', [0, 0.06, 0], 0.32, 0.12, STEEL, 12, 0.27);
        f.drum('y', [0, size.h - 0.46, 0], 0.255, 0.14, STEEL, 12, 0.24);
        f.ring('z', [0, size.h - 0.17, 0.57], 0.38, 0.03, STEEL, 14);
        for (const s of [-1, 1])
          f.bar(
            [s * 0.27, size.h - 0.75, 0],
            [s * 0.27, size.h - 0.45, 0],
            0.025,
            brass,
            5,
          );
      } else
        for (const s of [-1, 1]) {
          const z = s * size.z * 0.55;
          f.drum('y', [0, size.h, z], 0.19, 0.07, casting, 12, 0.16);
          f.drum('y', [0, 0.1, z], 0.2, 0.08, casting, 12, 0.16);
        }
    });
  }
}

/** The deckhouse and boat deck outside: doorway, lifebuoys, sidelights, funnel, davits' falls. */
export function houseFittings(f: Fittings): void {
  const b = SHIP.bridge,
    d = b.door,
    front = b.foreZ;
  for (const s of [-1, 1]) {
    f.box(
      [s * d.half - 0.05, DECK_TOP, front - 0.06],
      [s * d.half + 0.05, d.top + 0.05, front],
      STEEL,
    );
    const rail = s * (d.half + 0.17);
    f.bar(
      [rail, 7.75, front - 0.1],
      [rail, 8.95, front - 0.1],
      0.022,
      brass,
      5,
    );
    for (const y of [7.75, 8.95])
      f.bar([rail, y, front - 0.1], [rail, y, front], 0.022, brass, 5);
    // The door's hinges are gone; its frame still carries their knuckles.
    for (const y of [7.6, 8.6])
      if (s < 0)
        f.drum(
          'y',
          [s * d.half - 0.03, y, front - 0.09],
          0.035,
          0.16,
          casting,
          6,
        );
  }
  f.box(
    [-d.half - 0.05, d.top, front - 0.06],
    [d.half + 0.05, d.top + 0.08, front],
    STEEL,
  );
  for (const y of [DECK_TOP + 0.18, b.top - 0.12]) {
    const heads: Point[] = [];
    for (let x = -b.half + 0.55; x < b.half - 0.5; x += 0.3)
      if (y > 9 || Math.abs(x) > d.half + 0.12) heads.push([x, y, front]);
    f.rivets(heads, [0, 0, -1], 0.03, RUST);
  }
  const wg = SHIP.wings,
    wh = SHIP.wheelhouse;
  for (const s of [-1, 1]) {
    // A lifebuoy on each wing's breastwork, red and white by quarters, and its grab line.
    const cx = s * ((wh.half + wg.half) / 2),
      cy = ROOF + 0.56,
      cz = wg.foreZ - 0.09;
    for (let q = 0; q < 8; q++)
      f.ring('z', [cx, cy, cz], 0.27, 0.075, q % 2 ? signal : canvas, 2, 6, [
        (q * Math.PI) / 4,
        ((q + 1) * Math.PI) / 4,
      ]);
    f.box(
      [cx - 0.05, cy + 0.24, cz - 0.02],
      [cx + 0.05, cy + 0.33, cz + 0.1],
      casting,
    );
    // Sidelights: a screened lantern at each wing's end, red to port, green to starboard.
    const ex = s * (wg.half - 0.2);
    f.box(
      [ex - 0.16, ROOF + 1.04, wg.foreZ - 0.02],
      [ex + 0.16, ROOF + 1.36, wg.foreZ + 0.28],
      casting,
      0.03,
    );
    f.drum(
      'z',
      [ex, ROOF + 1.19, wg.foreZ - 0.04],
      0.11,
      0.09,
      s < 0 ? signal : green,
      8,
    );
    f.box(
      [ex - 0.2, ROOF + 1.36, wg.foreZ - 0.12],
      [ex + 0.2, ROOF + 1.4, wg.foreZ + 0.3],
      STEEL,
    );
  }
  const fn = SHIP.funnel,
    lean = Math.tan(fn.rake),
    height = fn.top - ROOF;
  const hoop = (y: number, r: number, colour: Point) => {
    const g = new THREE.TorusGeometry(1, r, 4, 18);
    g.rotateX(Math.PI / 2);
    g.scale(fn.rx + 0.02, 1, fn.rz + 0.02);
    g.translate(0, y, fn.z + lean * (y - ROOF));
    f.add(g, colour);
  };
  hoop(ROOF + 0.06, 0.09, STEEL);
  hoop(ROOF + height * 0.6, 0.045, brass);
  hoop(ROOF + height * 0.76, 0.045, brass);
  // The whistle and its steam pipe up the funnel's fore side, rungs up the after side.
  const at = (y: number, z: number): number => fn.z + lean * (y - ROOF) + z;
  f.pipe(
    [
      [0.18, ROOF, at(ROOF, -fn.rz - 0.08)],
      [0.18, ROOF + 3.6, at(ROOF + 3.6, -fn.rz - 0.08)],
    ],
    0.04,
    brass,
    6,
  );
  f.drum(
    'y',
    [0.18, ROOF + 3.72, at(ROOF + 3.6, -fn.rz - 0.08)],
    0.08,
    0.26,
    brass,
    8,
    0.09,
  );
  for (let y = ROOF + 0.5; y < fn.top - 0.4; y += 0.42)
    f.bar(
      [-0.2, y, at(y, fn.rz + 0.03)],
      [0.2, y, at(y, fn.rz + 0.03)],
      0.022,
      STEEL,
      4,
    );
  for (const s of [-1, 1])
    for (const z of [-19.6, -17.6]) {
      // Davits: a socket at the foot, a stay, and the falls still hanging with their block.
      const tip: Point = [s * 3.6, ROOF + 2, z];
      f.drum('y', [s * 2.75, ROOF + 0.12, z], 0.13, 0.24, casting, 8, 0.1);
      f.bar(
        [s * 2.82, ROOF + 0.9, z],
        [s * 3.2, ROOF + 1.76, z],
        0.03,
        STEEL,
        5,
      );
      f.drum('z', [tip[0], tip[1] - 0.12, z], 0.1, 0.09, teak, 8);
      f.bar(
        [tip[0], tip[1] - 0.2, z],
        [tip[0] + s * 0.03, tip[1] - 1.05, z + 0.05],
        0.018,
        rope,
        4,
      );
      f.drum(
        'z',
        [tip[0] + s * 0.03, tip[1] - 1.14, z + 0.05],
        0.09,
        0.08,
        teak,
        8,
      );
    }
}

/** The rudder's straps and heel, and the screw's boss cap and shaft tube. */
export function sternFittings(f: Fittings): void {
  const lead = RUDDER.z - RUDDER.chord / 2;
  for (const y of [0.75, 1.9, 3.05]) {
    f.box(
      [-0.11, y - 0.08, lead - 0.03],
      [0.11, y + 0.08, lead + 0.75],
      casting,
    );
    f.drum('y', [0, y, lead], 0.1, 0.24, casting, 8);
  }
  f.box(
    [-0.1, 0.4, lead + 0.05],
    [0.1, 0.52, RUDDER.z + RUDDER.chord / 2 + 0.02],
    STEEL,
  );
  f.drum('z', [0, SCREW.y, SCREW.z + 0.42], 0.3, 0.26, brass, 10, 0.08);
  f.drum('z', [0, SCREW.y, SCREW.z - 0.5], 0.46, 0.5, casting, 10, 0.38);
}

/** Inside the deckhouse and the wheelhouse: what the ship was steered and worked by. */
export function bridgeFittings(f: Fittings): void {
  const b = SHIP.bridge,
    top = DECK_TOP,
    helm = b.foreZ + 1.2;
  // The binnacle's plinth, brass hood and correcting spheres; the wheel's hub and hand grips.
  f.box([-0.38, top, helm - 0.06], [0.38, top + 0.14, helm + 0.46], teak, 0.03);
  f.box(
    [-0.35, top + 0.98, helm - 0.04],
    [0.35, top + 1.08, helm + 0.44],
    teak,
    0.03,
  );
  f.drum('y', [0, top + 1.16, helm + 0.2], 0.21, 0.16, brass, 10, 0.19);
  f.drum('y', [0, top + 1.31, helm + 0.2], 0.19, 0.14, brass, 10, 0.07);
  for (const s of [-1, 1]) {
    const ball = new THREE.IcosahedronGeometry(0.085, 1);
    ball.translate(s * 0.36, top + 1.13, helm + 0.2);
    f.add(ball, casting);
    f.bar(
      [s * 0.2, top + 1.1, helm + 0.2],
      [s * 0.36, top + 1.1, helm + 0.2],
      0.02,
      brass,
      4,
    );
  }
  const wheel = helm - 0.08;
  f.drum('z', [0, top + 1.35, wheel], 0.09, 0.14, brass, 10);
  f.ring('z', [0, top + 1.35, wheel], 0.25, 0.022, teak, 14);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    f.bar(
      [Math.cos(a) * 0.47, top + 1.35 + Math.sin(a) * 0.47, wheel],
      [Math.cos(a) * 0.6, top + 1.35 + Math.sin(a) * 0.6, wheel],
      0.03,
      teak,
      6,
    );
  }
  // The engine-order telegraph.
  const telegraph = (x: number, y: number, z: number) => {
    f.drum('y', [x, y + 0.04, z], 0.2, 0.08, brass, 10, 0.16);
    f.drum('y', [x, y + 0.5, z], 0.075, 0.9, brass, 8, 0.055);
    f.drum('x', [x, y + 1.08, z], 0.21, 0.16, brass, 12);
    for (const s of [-1, 1]) {
      f.drum('x', [x + s * 0.085, y + 1.08, z], 0.17, 0.012, dial, 12);
      f.bar(
        [x + s * 0.12, y + 1.08, z],
        [x + s * 0.12, y + 1.4, z + s * 0.16],
        0.02,
        brass,
        5,
      );
      f.drum('y', [x + s * 0.12, y + 1.42, z + s * 0.17], 0.032, 0.09, teak, 6);
    }
  };
  telegraph(0.85, top, helm + 0.15);
  // The chart table: drawers in its front, a chart under brass rules on top.
  const cz = b.aftZ - 1.5;
  f.box(
    [1.74, top + 0.88, cz - 0.05],
    [3.05, top + 0.94, b.aftZ - 0.22],
    teak,
    0.015,
  );
  for (let i = 0; i < 4; i++) {
    const y = top + 0.12 + i * 0.185;
    f.box([1.87, y, cz - 0.035], [2.93, y + 0.16, cz], teak, 0.012);
    for (const x of [2.1, 2.7])
      f.box(
        [x - 0.07, y + 0.06, cz - 0.06],
        [x + 0.07, y + 0.095, cz - 0.03],
        brass,
      );
  }
  f.within([2.36, top + 0.945, cz + 0.6], 0.16, () => {
    f.box([-0.42, 0, -0.32], [0.42, 0.012, 0.32], dial, 0, 0);
    f.box([-0.3, 0.012, -0.06], [0.3, 0.03, -0.01], brass, 0, 0);
    f.bar([0.12, 0.02, 0.08], [0.26, 0.02, 0.2], 0.012, brass, 4);
    f.bar([0.12, 0.02, 0.08], [0.28, 0.02, 0.12], 0.012, brass, 4);
  });
  // A caged lamp over it, on its conduit.
  f.bar(
    [2.4, b.top - 0.05, b.aftZ - 0.3],
    [2.4, b.top - 0.05, cz + 0.5],
    0.025,
    STEEL,
    5,
  );
  f.drum('y', [2.4, b.top - 0.14, cz + 0.5], 0.1, 0.18, casting, 8, 0.06);
  f.drum('y', [2.4, b.top - 0.29, cz + 0.5], 0.07, 0.14, dial, 8);
  for (const y of [0.25, 0.34])
    f.ring('y', [2.4, b.top - y, cz + 0.5], 0.1, 0.012, brass, 8, 3);

  // The wheelhouse: the console's doors, dials and levers, and the captain's seat.
  const wh = SHIP.wheelhouse,
    face = wh.foreZ + 0.85,
    deck = ROOF;
  f.box(
    [-1.76, deck + 0.78, face - 0.55],
    [1.76, deck + 0.84, face + 0.06],
    teak,
    0.015,
  );
  for (const x of [-1.27, -0.42, 0.42, 1.27]) {
    f.box(
      [x - 0.38, deck + 0.1, face],
      [x + 0.38, deck + 0.7, face + 0.03],
      machine,
      0.01,
    );
    f.box(
      [x - 0.05, deck + 0.56, face + 0.03],
      [x + 0.05, deck + 0.59, face + 0.06],
      brass,
    );
  }
  f.gauge('z', [0, deck + 0.99, wh.foreZ + 0.65], 1, 0.13, 0.4);
  for (const s of [-1, 1]) {
    f.box(
      [s * 0.95 - 0.5, deck + 0.84, face - 0.42],
      [s * 0.95 + 0.5, deck + 1.16, face - 0.24],
      machine,
      0.03,
    );
    for (const [i, dx] of [-0.3, 0, 0.3].entries())
      f.gauge(
        'z',
        [s * 0.95 + dx, deck + 1, face - 0.24],
        1,
        0.105,
        i * 1.1 - s,
      );
    for (let i = 0; i < 3; i++) {
      const x = s * (0.6 + i * 0.22),
        push = (i === 1 ? -1 : 1) * 0.07;
      f.box(
        [x - 0.03, deck + 0.84, face - 0.14],
        [x + 0.03, deck + 0.87, face + 0.02],
        brass,
      );
      f.bar(
        [x, deck + 0.86, face - 0.06],
        [x, deck + 1.02, face - 0.06 + push],
        0.014,
        STEEL,
        4,
      );
      f.drum(
        'y',
        [x, deck + 1.04, face - 0.06 + push * 1.15],
        0.028,
        0.05,
        i ? teak : signal,
        6,
      );
    }
  }
  telegraph(-1.35, deck, wh.foreZ + 1.45);
  const sx = 1.85,
    sz = wh.aftZ - 0.85;
  f.box(
    [sx - 0.32, deck + 0.55, sz - 0.32],
    [sx + 0.32, deck + 0.67, sz + 0.3],
    canvas,
    0.04,
  );
  f.box(
    [sx - 0.31, deck + 0.68, sz + 0.2],
    [sx + 0.31, deck + 1.3, sz + 0.32],
    canvas,
    0.04,
  );
  for (const s of [-1, 1]) {
    f.bar(
      [sx + s * 0.34, deck + 0.5, sz - 0.1],
      [sx + s * 0.34, deck + 0.88, sz - 0.1],
      0.025,
      STEEL,
      5,
    );
    f.box(
      [sx + s * 0.34 - 0.04, deck + 0.86, sz - 0.28],
      [sx + s * 0.34 + 0.04, deck + 0.91, sz + 0.24],
      teak,
      0.012,
    );
  }
}
