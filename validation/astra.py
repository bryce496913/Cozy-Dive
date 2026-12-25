"""Capture fixed views or repeat animated journeys against local Vite with Playwright."""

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
async ([name, [x, y, z, yaw, pitch], settled, compare, habitats, growth]) => {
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
    const key = (name === 'Hold' ? 'Shipwreck' : name) + 'Scene';
    const Scene = (await import('/src/rendering/' + key + '.ts'))[key];
    world = Scene.build
      ? await Scene.build(renderer, libraries)
      : new Scene(renderer, libraries);
    world.begin?.();
    if (!await world.prepared || (world.reefPrepared && !await world.reefPrepared))
      throw Error(name + ' preparation failed');
  }
  if (growth) {
    try {
      return (await import('/validation/astra-growth.js')).default(world, renderer);
    } finally {
      world.dispose();
    }
  }
  if (habitats) {
    try {
      return await (await import('/validation/astra-habitats.js')).default(world, renderer);
    } finally {
      if (!resident) world.dispose();
    }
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
  let result, reference, fullTriangles, identical;
  const visibility = compare && world.visibility;
  try {
    // Count the miniature pass too. Synchronize on a single pixel after each frame.
    info.autoReset = false;
    // With the same paused pose and lights, compare the full attached population
    // to the compacted population. Keep the extra draw out of the sample set.
    if (visibility) {
      const update = visibility.update;
      info.reset();
      try {
        visibility.update = camera => update.call(visibility, camera, true);
        world.render(1, true, 0, false, player);
        reference = domElement.toDataURL();
        fullTriangles = info.render.triangles;
      } finally {
        visibility.update = update;
      }
      // Compare without stepping the scene again, even for paused effects.
      visibility.update(camera);
      renderer.render(world.scene, camera);
      identical = reference === domElement.toDataURL();
    }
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
      fullTriangles,
      identical,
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


def dense_population(route):
    response = route.fetch()
    source = response.text()
    marker = "this.fish = new FishSystem({"
    start = source.index(marker)
    end = source.index("});", start)
    route.fulfill(response=response, body=(
        "import { fishPopulation } from '/src/fish/FishSpecies.ts';\n"
        + source[:end] + "}, fishPopulation('dense'));" + source[end+3:]
    ))


def check_dive(page):
    """Use the action key and sample the real transition path at bounded intervals."""
    page.get_by_text("Enter the Office", exact=True).first.click(timeout=120000)
    page.wait_for_function("window.audit.controls.locked")
    page.evaluate("""() => {
        const a = window.audit;
        cancelAnimationFrame(a.frame);
        Object.assign(a.walk.position, {x: 0.2, z: 0.7});
        a.controls.yaw = -Math.PI / 2 + 0.15;
        a.controls.pitch = -0.15;
        a.controls.clear();
    }""")
    for target in ("aquarium", "office"):
        if target == "office":
            page.evaluate("""() => {
                const state = window.audit.state;
                Object.assign(state.position, {x: -3, y: 12.6, z: 4});
                state.neutralDepth = 12.6;
            }""")
        page.keyboard.press("KeyE")
        page.evaluate("""async target => {
            const a = window.audit;
            if (!a.dive) throw Error('Transition did not start');
            const step = a.dive.path.duration / 8;
            let nearGlass = false;
            for (let i = 0; i < 10 && a.dive; i++) {
                await new Promise(requestAnimationFrame);
                a.tickDive(step);
                if (a.mode === 'office' && !a.office.distant) nearGlass = true;
                if (a.office.miniature.entries.some(e => e.mesh.geometry !== e.original))
                    throw Error('Office geometry escaped the miniature draw');
            }
            if (a.dive || a.mode !== target || !nearGlass)
                throw Error('Invalid transition to ' + target);
        }""", target)
        print("Verified transition to", target, flush=True)


def capture(out, args):
    out.mkdir(parents=True, exist_ok=True)
    report = {}
    errors = []
    flags = ["--enable-precise-memory-info", "--js-flags=--expose-gc"]
    if not args.hardware:
        flags.extend(["--enable-unsafe-swiftshader", "--use-angle=swiftshader"])
    sizes = {
        "desktop": (1280, 720, 1),
        "mobile": (844, 390, 2),
        "smoke": (640, 400, 0.5),
    }
    width, height, dpr = sizes.get(args.swim, (480, 300, 1))
    if args.habitats:
        width, height = 960, 600

    def log(message):
        if message.type == "error":
            errors.append(message.text)
        elif message.text.startswith("Astra"):
            print(message.text, flush=True)

    def save(filename, value):
        (out / filename).write_text(json.dumps(value, indent=2) + "\n")
        if errors:
            raise RuntimeError("\n".join(errors))

    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(
            executable_path=os.getenv("COZY_CHROMIUM", "/usr/bin/chromium"),
            args=flags,
        )
        page = browser.new_page(
            viewport={"width": width, "height": height}, device_scale_factor=dpr
        )
        if args.hardware:
            renderer = page.evaluate("""() => {
                const gl = document.createElement('canvas').getContext('webgl2');
                const ext = gl?.getExtension('WEBGL_debug_renderer_info');
                return ext && gl.getParameter(ext.UNMASKED_RENDERER_WEBGL);
            }""")
            if not renderer or any(name in renderer.lower() for name in
                                   ("swiftshader", "llvmpipe", "software", "softpipe", "basic render", "lavapipe")):
                raise RuntimeError(f"Hardware rendering unavailable: {renderer}")
        page.route("**/src/main.ts*", instrument)
        if args.dense or args.school_profile:
            page.route("**/environment/Aquarium.ts*", dense_population)
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("console", log)
        page.goto(os.getenv("COZY_URL", "http://127.0.0.1:5173/"))
        page.wait_for_function("window.audit?.tankEditor", timeout=120000)
        if args.school_profile:
            result = page.evaluate("async () => (await import('/validation/astra-school.js')).default()")
            result.update(browser=browser.version, errors=errors)
            save("school.json", result)
            return
        if args.swim:
            page.evaluate("""async () => {
                const app = window.audit;
                const [ok] = await Promise.all([app.world.prepared, app.office.prepared]);
                if (!ok) throw Error('Aquarium startup failed');
                cancelAnimationFrame(app.frame);
            }""")
            page.get_by_text("Enter the Office", exact=True).first.click(timeout=120000)
            page.wait_for_function("window.audit.controls.locked")
            options = dict(minutes=args.minutes, dense=args.dense, frames=args.frames, rounds=args.rounds, quick=args.swim == "smoke")
            result = page.evaluate(
                "async opts => (await import('/validation/astra-swim.js')).default(opts)",
                options,
            )
            result.update(profile=args.swim, browser=browser.version, errors=errors)
            save("journey.json", result)
            return
        views = VIEWS
        if args.habitats:
            views = {k: v for k, v in VIEWS.items() if k != "Office"}
        elif args.reef_only:
            save("cycles.json", page.evaluate(REEF_CYCLE))
            views = {"OuterWaters": VIEWS["OuterWaters"]}
        elif args.spatial:
            views = {k: VIEWS[k] for k in ("Office", "Shipwreck", "UnderIce")}
            views["Hold"] = [0, 2.8, -27.5, 0, -0.05]
        for name, view in views.items():
            result = page.evaluate(CAPTURE, [name, view, args.reef_only, args.spatial, args.habitats])
            if args.habitats:
                for label, data in result.pop("images").items():
                    (out / f"{label}.jpg").write_bytes(base64.b64decode(data))
                report[name] = result
                print(name, len(result["anchors"]), "anchors", flush=True)
                save("habitats.json", report)
                continue
            (out / f"{name}.png").write_bytes(base64.b64decode(result.pop("png")))
            report[name] = result
            print(name, result, flush=True)
            save("measurements.json", report)
        if args.spatial:
            check_dive(page)
            if errors:
                raise RuntimeError("\n".join(errors))
        browser.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--reef-only", action="store_true", help="Test retirement and growth")
    mode.add_argument("--spatial", action="store_true", help="Compare full and culled draws")
    mode.add_argument("--habitats", action="store_true", help="Capture creature routes and discovery anchors")
    mode.add_argument("--school-profile", action="store_true", help="Time dense aquarium steps without drawing")
    mode.add_argument("--swim", choices=["desktop", "mobile", "smoke"])
    parser.add_argument("--dense", action="store_true", help="Profile 61 active aquarium fish only")
    parser.add_argument("--hardware", action="store_true", help="Use browser GPU defaults")
    parser.add_argument("--minutes", type=int, default=0, help="Minimum active journey duration, finishing the current round")
    parser.add_argument("--frames", type=int, default=180)
    parser.add_argument("--rounds", type=int, default=2)
    args = parser.parse_args()
    if args.minutes < 0 or (args.minutes and not args.swim):
        parser.error("Use --minutes with --swim and a nonnegative duration")
    if args.dense and not args.swim:
        parser.error("--dense requires --swim")
    if args.frames < 1 or args.rounds < 1:
        parser.error("Use positive frame and journey counts")
    capture(args.output, args)
