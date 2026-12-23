// Instrument fixed steps without draw submission. Keep the live tank's colliders,
// diver reaction, interests and dense population. Discard the page after use.
export default async function profile() {
  const a = window.audit;
  cancelAnimationFrame(a.frame);
  if (!(await a.world.prepared)) throw Error('Aquarium unavailable');
  const sim = a.world.aquarium.fish.simulation;
  if (sim.fish.length !== 61) throw Error('Dense preset missing');
  const original = sim.schooling.calculate,
    blocks = [];
  const diver = {
    position: { x: 0, y: 5, z: 8 },
    velocity: { x: 1, y: 0, z: 0 },
    active: true,
  };
  const summary = (values) => {
    const sorted = values.slice().sort();
    return {
      n: values.length,
      p50: sorted[Math.ceil(values.length * 0.5) - 1],
      p95: sorted[Math.ceil(values.length * 0.95) - 1],
      p99: sorted[Math.ceil(values.length * 0.99) - 1],
      max: sorted.at(-1),
      over1ms: values.filter((v) => v > 1).length,
    };
  };
  const n = 600,
    school = new Float64Array(n),
    total = new Float64Array(n);
  let calls = 0;
  sim.schooling.calculate = function () {
    const t = performance.now();
    original.call(this);
    school[calls++] = performance.now() - t;
  };
  try {
    for (let block = 0; block < 6; block++) {
      calls = 0;
      for (let i = 0; i < n; i++) {
        if (i % 60 === 0) await new Promise(requestAnimationFrame);
        const phase = (2 * Math.PI * i) / n;
        diver.position.x = 4 * Math.sin(phase);
        diver.velocity.x = ((4 * Math.PI) / 10) * Math.cos(phase);
        const t = performance.now();
        sim.advance(1 / 30, true, diver);
        total[i] = performance.now() - t;
      }
      if (calls !== n) throw Error('Unexpected fixed step count ' + calls);
      const peak = school.indexOf(Math.max(...school));
      blocks.push({
        block,
        school: summary(school),
        simulation: summary(total),
        peakStep: peak,
        totalAtPeak: total[peak],
      });
    }
  } finally {
    sim.schooling.calculate = original;
  }
  return { population: sim.fish.length, blocks };
}
