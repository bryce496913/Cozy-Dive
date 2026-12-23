import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { authoredPlantGeometry } from '../src/environment/AuthoredReef';
import {
  KELP_PUSH,
  KELP_REACH,
  KelpStalks,
  STALKS,
  stalkTemplate,
} from '../src/environment/kelp/KelpStalks';
import { KELP_FRAME } from '../src/config/passage';
import {
  PLANT_VERTEX_GLSL,
  plantFlowAt,
} from '../src/environment/PlantAnimation';
import { REEF_HABITAT } from '../src/environment/ReefHabitat';
import { currentReach } from '../src/environment/shared/LargeLife';
import {
  CURRENT,
  CURRENT_GLSL,
  CURRENT_PEAK,
  currentAt,
  currentStrength,
} from '../src/environment/shared/UnderwaterCurrent';
import { plantGeometry } from '../src/environment/shared/VegetationLibrary';
import {
  GrowthVisibility,
  StaticInstances,
} from '../src/rendering/StaticInstances';

const at = () => ({ x: 0, y: 0, z: 0 });
const triangles = (g: THREE.BufferGeometry) =>
  (g.index?.count ?? g.getAttribute('position').count) / 3;

describe('A09 the shared current', () => {
  it('stays within its peak, sets downstream on the whole, and changes gradually', () => {
    let down = 0,
      n = 0,
      weakest = Infinity,
      strongest = 0;
    const a = at(),
      b = at(),
      hx = Math.cos(CURRENT.heading),
      hz = -Math.sin(CURRENT.heading);
    for (let t = 0; t < 1200; t += 0.7)
      for (const [x, z] of [
        [0, 0],
        [14, -30],
        [-9, 6],
      ]) {
        currentAt(t, x, z, a);
        currentAt(t + 1 / 30, x, z, b);
        expect(Math.hypot(a.x, a.z)).toBeLessThanOrEqual(CURRENT_PEAK + 1e-9);
        expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeLessThan(0.012);
        down += a.x * hx + a.z * hz;
        n++;
        const s = currentStrength(t, x, z);
        weakest = Math.min(weakest, s);
        strongest = Math.max(strongest, s);
      }
    expect(down / n).toBeGreaterThan(0.2);
    // Never slack, never a surge: it swells between about a third and its full strength.
    expect(weakest).toBeGreaterThan(0.3);
    expect(strongest).toBeLessThanOrEqual(1);
    expect(strongest - weakest).toBeGreaterThan(0.4);
  });
  it('reaches neighbours a moment apart, so a field never moves in step', () => {
    // Correlation of the flow at two places over ten minutes: near ones alike, far ones not.
    const correlate = (d: number) => {
      const xs: number[] = [],
        ys: number[] = [];
      for (let t = 0; t < 600; t += 0.5) {
        xs.push(currentAt(t, 0, 0, at()).x);
        ys.push(currentAt(t, d, 0, at()).x);
      }
      const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length,
        mx = mean(xs),
        my = mean(ys);
      let xy = 0,
        xx = 0,
        yy = 0;
      xs.forEach((x, i) => {
        xy += (x - mx) * (ys[i] - my);
        xx += (x - mx) ** 2;
        yy += (ys[i] - my) ** 2;
      });
      return xy / Math.sqrt(xx * yy);
    };
    expect(correlate(1)).toBeGreaterThan(0.95);
    expect(correlate(18)).toBeLessThan(0.3);
  });
  it('gives the shaders the numbers the CPU uses', () => {
    // Run the GLSL body as JavaScript: the two must be one current.
    const body = CURRENT_GLSL.slice(
        CURRENT_GLSL.indexOf('{') + 1,
        CURRENT_GLSL.lastIndexOf('}'),
      ),
      constants = /vec2\((-?[\d.]+), (-?[\d.]+)\)/.exec(body)!,
      js = body
        .replace(/const vec2 heading[^;]*;/, '')
        .replace(
          'float along = dot(at, heading), across',
          'let along = ax * hx + az * hz, across',
        )
        .replaceAll('at.y', 'az')
        .replaceAll('at.x', 'ax')
        .replaceAll('heading.x', 'hx')
        .replaceAll('heading.y', 'hz')
        .replaceAll('float ', 'let ')
        .replace(
          /return .*;/,
          'return [down * hx - side * hz, down * hz + side * hx];',
        ),
      shader = new Function('time', 'ax', 'az', 'hx', 'hz', 'sin', js) as (
        ...args: unknown[]
      ) => [number, number];
    for (const [t, x, z] of [
      [0, 0, 0],
      [37.2, 5, -21],
      [912.4, -14, 3.3],
    ]) {
      const cpu = currentAt(t, x, z, at()),
        gpu = shader(t, x, z, +constants[1], +constants[2], Math.sin);
      expect(gpu[0]).toBeCloseTo(cpu.x, 3);
      expect(gpu[1]).toBeCloseTo(cpu.z, 3);
    }
    expect(PLANT_VERTEX_GLSL).toContain(CURRENT_GLSL);
  });
});

describe('A09 plants answer it in their own ways', () => {
  it('holds every base still; grass bends all the way up, calcified algae only at the tips', () => {
    const middle = (kind: 'Grass' | 'Halimeda') => {
      const motion = REEF_HABITAT.plantMotion[kind],
        g = authoredPlantGeometry(
          plantGeometry(kind === 'Grass' ? 'seagrass' : 'halimeda', 5),
          motion,
        ),
        p = g.getAttribute('position'),
        m = g.getAttribute('plantMotion');
      let mid = 0;
      for (let i = 0; i < p.count; i++) {
        expect(m.getX(i)).toBeLessThanOrEqual(motion.sway + 1e-6);
        if (p.getY(i) <= 0) expect(m.getX(i)).toBe(0);
        if (p.getY(i) > 0.4 && p.getY(i) < 0.6)
          mid = Math.max(mid, m.getX(i) / motion.sway);
      }
      g.dispose();
      return mid;
    };
    expect(middle('Halimeda')).toBeLessThan(middle('Grass') * 0.65);
  });
  it('keeps the plant flow inside the clearance the placements were checked with', () => {
    for (let t = 0; t < 2000; t += 0.41)
      expect(plantFlowAt(t, 1, 0.7, 0.65, 4, -7)).toBeLessThan(1.5);
  });
});

describe('A09 kelp at two distances', () => {
  it.each(STALKS.heights.map((h, i) => [h, i]))(
    'draws the %f m plant from the same stems with far fewer facets',
    (height, i) => {
      const near = stalkTemplate(height, 101 + i * 37, STALKS.stipes[i]),
        far = stalkTemplate(height, 101 + i * 37, STALKS.stipes[i], 0);
      near.computeBoundingBox();
      far.computeBoundingBox();
      const a = near.boundingBox!,
        b = far.boundingBox!;
      for (const axis of ['x', 'y', 'z'] as const) {
        expect(Math.abs(a.min[axis] - b.min[axis])).toBeLessThan(0.2);
        expect(Math.abs(a.max[axis] - b.max[axis])).toBeLessThan(0.2);
      }
      expect(triangles(far)).toBeLessThan(triangles(near) * 0.4);
      // Shared vertices: well under one per triangle corner.
      expect(near.getAttribute('position').count).toBeLessThan(
        triangles(near) * 1.2,
      );
      near.dispose();
      far.dispose();
    },
  );
  it('draws every plant once, near or distant, and restores the near one on return', () => {
    const kelp = new KelpStalks(),
      camera = new THREE.PerspectiveCamera(64, 1.6, 0.08, 120),
      total = kelp.placements.length;
    kelp.prepareVisibility();
    const count = (distant: boolean) =>
      kelp.root.children
        .filter(
          (o): o is THREE.InstancedMesh =>
            o instanceof THREE.InstancedMesh &&
            o.visible &&
            / distant$/.test(o.name) === distant,
        )
        .reduce((n, m) => n + m.count, 0);
    const look = (x: number, y: number, z: number) => {
      camera.position.set(x, y, z);
      kelp.cull(camera);
      return [count(false), count(true)];
    };
    const o = KELP_FRAME.origin,
      [near, far] = look(o.x, 6, o.z - 14);
    expect(near).toBeGreaterThan(0);
    expect(far).toBeGreaterThan(near);
    expect(near + far).toBeLessThan(total);
    look(o.x, 6, o.z + 60);
    // The same plants again; any inside the dead band may keep the shape they had.
    const back = look(o.x, 6, o.z - 14);
    expect(back[0]).toBeGreaterThan(0);
    expect(back[0] + back[1]).toBe(near + far);
    kelp.dispose();
    expect(kelp.root.children).toHaveLength(0);
  });
  it('switches by distance with a dead band, inside which the flutter is already still', () => {
    const [back, out] = STALKS.detail;
    expect(out).toBeGreaterThan(back);
    expect(STALKS.flutterFade[1]).toBeLessThanOrEqual(back);
    expect(KELP_PUSH.radius).toBeLessThan(back);
    const mesh = new THREE.InstancedMesh(
        new THREE.BoxGeometry(1, 1, 1),
        new THREE.MeshBasicMaterial(),
        1,
      ),
      far = new THREE.BoxGeometry(1, 1, 1);
    mesh.setMatrixAt(0, new THREE.Matrix4());
    new THREE.Group().add(mesh);
    const batch = new StaticInstances(mesh, new THREE.Vector3(), 0, far, [
        back,
        out,
      ]),
      frustum = new THREE.Frustum(),
      isNear = (distance: number) => {
        batch.update(frustum, new THREE.Vector3(distance + 0.5, 0, 0), 1, true);
        return mesh.visible;
      };
    expect(isNear(back - 0.1)).toBe(true);
    expect(isNear((back + out) / 2)).toBe(true);
    expect(isNear(out + 0.1)).toBe(false);
    expect(isNear((back + out) / 2)).toBe(false);
    expect(isNear(back - 0.1)).toBe(true);
    batch.dispose();
  });
  it('keeps every plant it may carry into view: the bend never passes its culling margin', () => {
    let peak = 0;
    for (let t = 0; t < 2000; t += 0.37) {
      const c = currentAt(t, 6, -30, at());
      peak = Math.max(
        peak,
        Math.hypot(c.x, c.z) * (1 - STALKS.own) + Math.SQRT2 * STALKS.own,
      );
    }
    expect(peak * (STALKS.sway + STALKS.stream)).toBeLessThanOrEqual(
      KELP_REACH,
    );
  });
});

it('A09 keeps moving wreck algae drawn while its tips are still in view', () => {
  const reach = currentReach({ amount: 0.5, lag: 1, ripple: 0.3, rate: 1 }),
    camera = new THREE.PerspectiveCamera(60, 1, 0.1, 50),
    make = (moving: boolean) => {
      const mesh = new THREE.InstancedMesh(
        new THREE.BoxGeometry(0.1, 0.1, 0.1),
        new THREE.MeshBasicMaterial(),
        1,
      );
      // Just outside the left edge at 5 m.
      mesh.setMatrixAt(0, new THREE.Matrix4().makeTranslation(-3.3, 0, -5));
      if (moving) mesh.userData.currentReach = reach;
      new THREE.Group().add(mesh);
      const visibility = new GrowthVisibility([mesh]);
      visibility.update(camera);
      return mesh.visible;
    };
  expect(make(false)).toBe(false);
  expect(make(true)).toBe(true);
});
