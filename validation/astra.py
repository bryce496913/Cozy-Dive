"""Capture fixed views against local Vite using Python Playwright and Chromium."""

import argparse
import base64
import json
import os
from pathlib import Path

from playwright.sync_api import sync_playwright

# Camera position, yaw and pitch. Keep the source order for comparable cache state.
VIEWS = {
    "Office": [0.25, 1.28, 1.6, -0.72, -0.12],
    "Underwater": [0, 5, 10, 0, -0.1],
    "OuterWaters": [0, 5, -36, 0, -0.2],
    "KelpForest": [0, 6, -22, 0, 0],
    "Shipwreck": [6, 12.5, -20, 0.55, -0.4],
    "SeaCave": [0, 5, -14, 0, -0.1],
    "UnderIce": [0, 6, -16, 0, 0],
}

CAPTURE = """
async ([name, [x, y, z, yaw, pitch], settled]) => {
  const app = window.audit, tank = app.world, renderer = tank.renderer;
  const start = performance.now();
  cancelAnimationFrame(app.frame);
  const libraries = {
    fish: tank.authored.loader,
    reef: tank.reefLoader,
    plants: tank.aquarium.plants.material,
    soundSpots: app.tankSoundSpots.length,
  };
  const resident = name === 'Office' || name === 'Underwater';
  let world;
  if (resident) {
    const [ok] = await Promise.all([tank.prepared, app.office.prepared]);
    if (!ok) throw Error('Aquarium startup failed');
    world = name === 'Office' ? app.office : tank;
  } else {
    const key = name + 'Scene';
    const Scene = (await import('/src/rendering/' + key + '.ts'))[key];
    world = Scene.build
      ? await Scene.build(renderer, libraries)
      : new Scene(renderer, libraries);
    world.begin?.();
    if (!await world.prepared || (world.reefPrepared && !await world.reefPrepared))
      throw Error(name + ' preparation failed');
  }
  if (settled) {
    if (!await world.reef.grown) throw Error('Garden growth failed');
    world.reveal = 1;
  }
  const readyMs = Math.round(performance.now() - start);
  const { camera } = world;
  camera.position.set(x, y, z);
  camera.rotation.set(pitch, yaw, 0, 'YXZ');
  const player = {position: camera.position, velocity: {x: 0, y: 0, z: 0}, active: false};
  const { info, domElement } = renderer;
  const reset = info.autoReset;
  const samples = [];
  const gl = renderer.getContext(), pixel = new Uint8Array(4);
  let result;
  try {
    // Count the miniature pass too. Synchronize on a single pixel after each frame.
    info.autoReset = false;
    for (let i = 0; i < 4; i++) {
      info.reset();
      const t = performance.now();
      if (world === app.office) world.render(1, 1, true, 0, false);
      else world.render(1, true, 0, false, player);
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
      samples.push(Math.round(performance.now() - t));
    }
    if (gl.isContextLost() || !info.render.triangles) throw Error('Empty frame');
    result = {
      readyMs, samples, calls: info.render.calls, triangles: info.render.triangles,
      ...info.memory, png: domElement.toDataURL().split(',')[1],
    };
  } finally {
    info.autoReset = reset;
    if (!resident) world.dispose();
  }
  if (!resident) result.afterDispose = {...info.memory};
  return result;
}
"""


# Exercise a cancellation after seating but before the deferred garden builder
# takes ownership. Then load the full reef twice in the same browser.
REEF_CYCLE = """
async () => {
  const tank = window.audit.world;
  const [ok] = await Promise.all([tank.prepared, window.audit.office.prepared]);
  if (!ok) throw Error('Aquarium startup failed');
  const { OuterReef } = await import('/src/environment/outer/OuterReef.ts');
  const loader = tank.reefLoader;
  const baseline = loader.leased;
  const visits = [];
  for (const cancel of [true, false, false]) {
    const start = performance.now();
    let frames = 0;
    const reef = new OuterReef(loader, tank.aquarium.plants.material, async () => {
      await new Promise(requestAnimationFrame);
      frames++;
      if (cancel && reef.pendingGardens) reef.dispose();
    });
    reef.begin();
    const ready = await reef.ready;
    const readyMs = Math.round(performance.now() - start);
    const grown = await reef.grown;
    const placements = reef.drawnPlacements.length;
    if (cancel && (reef.pendingGardens || reef.occupancy || !reef.disposed))
      throw Error('Cancelled placement retained resources');
    reef.dispose();
    if (ready === cancel || grown === cancel || loader.leased !== baseline)
      throw Error('Unexpected reef state or leaked library lease');
    visits.push({cancel, readyMs, frames, placements, leases: loader.leased});
  }
  if (visits[1].placements !== visits[2].placements) throw Error('Placement drift');
  return {baseline, visits};
}
"""


def instrument(route):
    response = route.fetch()
    hook = "\nwindow.audit=app;cancelAnimationFrame(app.frame)"
    route.fulfill(response=response, body=response.text() + hook)


def capture(out, reef_only):
    out.mkdir(parents=True, exist_ok=True)
    report = {}
    errors = []
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(
            executable_path=os.getenv("COZY_CHROMIUM", "/usr/bin/chromium"),
            args=["--enable-unsafe-swiftshader", "--use-angle=swiftshader"],
        )
        page = browser.new_page(viewport={"width": 480, "height": 300})
        page.route("**/src/main.ts*", instrument)
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
        page.goto(os.getenv("COZY_URL", "http://127.0.0.1:5173/"))
        page.wait_for_function("window.audit?.tankEditor", timeout=120000)
        if reef_only:
            cycles = page.evaluate(REEF_CYCLE)
            if errors:
                raise RuntimeError("\n".join(errors))
            (out / "cycles.json").write_text(json.dumps(cycles, indent=2) + "\n")
            print(cycles, flush=True)
            views = {"OuterWaters": VIEWS["OuterWaters"]}
        else:
            views = VIEWS
        for name, view in views.items():
            result = page.evaluate(CAPTURE, [name, view, reef_only])
            if errors:
                raise RuntimeError("\n".join(errors))
            (out / f"{name}.png").write_bytes(base64.b64decode(result.pop("png")))
            report[name] = result
            print(name, result, flush=True)
            (out / "measurements.json").write_text(json.dumps(report, indent=2) + "\n")
        browser.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    parser.add_argument("--reef-only", action="store_true", help="Test retirement and capture the fully revealed reef")
    args = parser.parse_args()
    capture(args.output, args.reef_only)
