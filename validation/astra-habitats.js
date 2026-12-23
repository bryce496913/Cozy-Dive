// Runs only on disposable local worlds after their loaders have settled.
import { Matrix4 } from 'three';
import { safeFishPosition } from '../src/fish/FishHabitat';
import { reefObstacles } from '../src/environment/outer/OuterCreatures';
import { seabedHeight } from '../src/environment/outer/OuterTerrain';
import { wreckFloor } from '../src/environment/wreck/WreckLayout';

const dt = 1 / 30;
const xyz = (p) => [p.x, p.y, p.z];
const idle = {
  active: false,
  position: { x: 0, y: 0, z: 0 },
  velocity: { x: 0, y: 0, z: 0 },
};

function patrol(c, top) {
  const start = { ...c.position };
  c.update(dt);
  const startupStep = Math.hypot(
    c.position.x - start.x,
    c.position.y - start.y,
    c.position.z - start.z,
  );
  c.restart(0);
  for (let i = 0; i < 300; i++) c.update(dt);
  let arc = 0,
    angle = 0,
    minRadius = Infinity;
  const steps = Math.ceil(c.route.length / c.species.speed / dt);
  let peakBank = 0,
    turnStep = 0,
    maxRate = 0,
    maxStep = 0,
    low = Infinity,
    high = -Infinity,
    minGap = Infinity;
  for (let i = 1; i <= steps; i++) {
    const yaw = c.yaw,
      { x, y, z } = c.position;
    c.update(dt);
    const p = c.position,
      dy = c.yaw - yaw,
      rate = Math.abs(Math.atan2(Math.sin(dy), Math.cos(dy))) / dt;
    arc += Math.hypot(p.x - x, p.z - z);
    angle += Math.atan2(Math.sin(dy), Math.cos(dy));
    if (i % 30 === 0) {
      minRadius = Math.min(minRadius, arc / Math.abs(angle));
      arc = angle = 0;
    }
    maxRate = Math.max(rate, maxRate);
    maxStep = Math.max(maxStep, Math.hypot(p.x - x, p.y - y, p.z - z));
    if (Math.abs(c.bank) > peakBank) {
      peakBank = Math.abs(c.bank);
      turnStep = i;
    }
    if (top) {
      const floor = top(p.x, p.z, c.species.radius);
      low = Math.min(low, floor);
      high = Math.max(high, floor);
      minGap = Math.min(minGap, p.y - floor);
    }
  }
  const row = {
    species: c.species.id,
    steps,
    route: c.route.length,
    speed: c.species.speed,
    peakBankDeg: (peakBank * 180) / Math.PI,
    turnStep,
    maxStep,
    peakYawDegPerSec: (maxRate * 180) / Math.PI,
    startupStep,
    minRadius,
  };
  if (top)
    Object.assign(row, { low, high, minGap, required: c.species.clearance });
  const diver = {
    ...idle,
    active: true,
    position: { ...c.position, y: c.position.y - 1 },
  };
  let aside = 0;
  for (let i = 0; i < 300; i++) {
    c.update(dt, i < 90 ? diver : idle);
    aside = Math.max(aside, c.aside);
  }
  return { ...row, aside, recovery: c.aside };
}

export default async function baseline(world, renderer) {
  const { camera } = world,
    images = {};
  const minis = world.minis ?? world.aquarium?.anchoredLife.hidden.rare;
  const anchors = (minis?.sightings ?? []).map((s) => ({
    id: s.id,
    position: xyz(s.position),
  }));
  const result = { anchors, images };
  if (world.id === 'aquarium') {
    const candidates = new Set(
      [minis.homes.candyCrab, ...minis.crabOptions]
        .map((h) => h.plant)
        .filter(Boolean),
    );
    result.crab = {
      hidden: minis.crabHidden,
      candidates: candidates.size,
      drawn: [...candidates].filter((p) =>
        world.aquarium.plants.drawnMatrix(p, new Matrix4()),
      ).length,
    };
  }
  camera.aspect = renderer.domElement.width / renderer.domElement.height;
  camera.updateProjectionMatrix();
  function frame(name, p, offset) {
    camera.position.set(p.x + offset[0], p.y + offset[1], p.z + offset[2]);
    camera.lookAt(p.x, p.y, p.z);
    world.render(1, false, 0, false, idle);
    images[name] = renderer.domElement
      .toDataURL('image/jpeg', 0.92)
      .split(',')[1];
  }
  if (world.id === 'aquarium') {
    const home = minis.homes.candyCrab;
    const crab = minis.sightings.find((s) => s.id === 'species:candy-crab');
    if (!crab || minis.crabHidden) throw Error('Candy crab missing');
    result.crab.source = home.sourceId;
    result.crab.view = xyz(home.view);
    const p = crab.position;
    frame('candy-crab', p, [
      home.view.x - p.x,
      home.view.y - p.y,
      home.view.z - p.z,
    ]);
    const gl = renderer.getContext();
    const pixels = () => {
      const data = new Uint8Array(128 * 128 * 4);
      gl.readPixels(
        gl.drawingBufferWidth / 2 - 64,
        gl.drawingBufferHeight / 2 - 64,
        128,
        128,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        data,
      );
      return data;
    };
    const shown = pixels();
    const mesh = minis.animals.candyCrab.mesh;
    mesh.visible = false;
    world.render(1, false, 0, false, idle);
    const hidden = pixels();
    mesh.visible = true;
    let visible = 0;
    for (let i = 0; i < shown.length; i += 4) {
      if (
        Math.abs(shown[i] - hidden[i]) +
          Math.abs(shown[i + 1] - hidden[i + 1]) +
          Math.abs(shown[i + 2] - hidden[i + 2]) >
        15
      )
        visible++;
    }
    result.crab.visiblePixels = visible;
    if (visible < 50) throw Error('Occluded crab ' + visible);
    let travel = 0;
    const start = { ...p };
    for (let i = 0; i < 300; i++) {
      world.aquarium.plants.update(dt, true, false);
      minis.update(i * dt, dt, false, idle);
      travel = Math.max(
        travel,
        Math.hypot(p.x - start.x, p.y - start.y, p.z - start.z),
      );
    }
    result.crab.travel = travel;
    if (minis.grip && !(travel > 0 && travel < 0.15))
      throw Error('Invalid coral tracking');
  }
  if (world.id === 'outer') {
    if (!(await world.reef.grown)) throw Error('Garden growth failed');
    world.reveal = 1;
    const top = reefObstacles(world.reef.drawnPlacements);
    result.reefPlacements = world.reef.drawnPlacements.length;
    const school = world.schools.fish.simulation;
    let unsafe = 0,
      checks = 0;
    for (let i = 0; i < 300; i++) {
      school.advance(dt, true, idle);
      for (const f of school.fish) {
        if (!safeFishPosition(f.position, f.radius, school.habitat)) unsafe++;
        checks++;
      }
    }
    result.school = {
      size: school.fish.length,
      obstacles: school.habitat.rocks.length,
      checks,
      unsafe,
    };
    frame('school', school.fish[0].position, [0, 1.5, 4]);
    const sharks = world.creatures.cruisers;
    const visitors = world.visitors.creatures;
    const whale = visitors.cruisers.find(
      (c) => c.species.id === 'humpback-whale',
    );
    const routes = [...sharks, whale];
    result.routes = routes.map((c) => patrol(c, c === whale ? null : top));
    for (const id of [
      'blacktip-reef-shark',
      'spotted-eagle-ray',
      'humpback-whale',
    ]) {
      const i = routes.findIndex((c) => c.species.id === id),
        c = routes[i];
      const rigs = c === whale ? visitors : world.creatures;
      rigs.showGroup(rigs.groupOf[rigs.cruisers.indexOf(c)], true);
      c.restart(0);
      for (let t = 0; t < 300 + result.routes[i].turnStep; t++) c.update(dt);
      const distance = c === whale ? 10 : 4;
      const p = c.position;
      result.routes[i].turn = {
        position: xyz(p),
        floor: seabedHeight(p.x, p.z),
      };
      frame(id, p, [
        Math.sin(c.yaw) * distance,
        distance * 0.38,
        Math.cos(c.yaw) * distance,
      ]);
    }
  }
  if (world.id === 'wreck') {
    const extras = world.extras,
      r = extras.ray;
    const diver = {
      ...idle,
      active: true,
      position: { ...r.position, y: r.position.y + 1 },
    };
    const states = [];
    function sample(name, step) {
      const p = r.position;
      states.push({
        name,
        step,
        position: xyz(p),
        aboveFloor: p.y - wreckFloor(p.x, p.z),
        swimming: r.swimming,
        settle: r.settle,
      });
      frame(name, p, [0, 0.85, 1.1]);
    }
    sample('rest', 0);
    const terrain = { low: Infinity, high: -Infinity, minGap: Infinity };
    let launched = false,
      mid = false,
      landed = false;
    for (let step = 1; step <= 900; step++) {
      extras.update(dt, true, false, step === 1 ? diver : undefined);
      const floor = wreckFloor(r.position.x, r.position.z);
      terrain.low = Math.min(terrain.low, floor);
      terrain.high = Math.max(terrain.high, floor);
      terrain.minGap = Math.min(terrain.minGap, r.position.y - floor);
      if (r.swimming) launched = true;
      if (!mid && r.progress >= 0.5) {
        sample('swim', step);
        mid = true;
      }
      if (launched && !r.swimming && r.settle === 1) {
        sample('settled', step);
        landed = true;
        break;
      }
    }
    if (!landed || !mid) throw Error('Ray failed to return to rest');
    result.terrain = terrain;
    result.ray = states;
  }
  if (!anchors.length)
    throw Error('Missing miniature sightings in ' + world.id);
  return result;
}
