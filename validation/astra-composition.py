"""Capture each place as a whole, and each rare miniature from its viewing spot (A11B). One output folder per revision."""
import base64
import hashlib
import json
import os
import sys
from pathlib import Path

from astra import CAPTURE, instrument, sync_playwright

out = Path(sys.argv[1])
args = sys.argv[2:]
# --minis or --wide for half of the work; --quick for single timing samples. --water (with --wide) for the water itself.
options = {"poses": json.loads(os.getenv("POSES", "null")), "minis": "--minis" in args, "water": "--water" in args, "wide": "--wide" in args, "samples": 1 if "--quick" in args else 5}
worlds = [a for a in args if not a.startswith("--")] or [
    "Office", "Underwater", "OuterWaters", "KelpForest", "Shipwreck", "SeaCave", "UnderIce",
]
out.mkdir(exist_ok=True, parents=True)
url = os.getenv("COZY_URL", "http://127.0.0.1:5173/").rstrip("/")
HOOK = """      return (await import('/validation/astra-growth.js')).default(world, renderer);
    } finally {
      world.dispose();"""
# Wait for the gardens before releasing the world, and keep the tank other worlds borrow from.
capture = CAPTURE.replace(
    HOOK,
    """      return await (await import('/validation/astra-composition.js')).default(world, renderer, name, OPTIONS);
    } finally {
      if (!resident) world.dispose();""",
)
assert capture != CAPTURE, "astra.py growth hook changed"
capture = capture.replace("OPTIONS", json.dumps(options))
report = {}
with sync_playwright() as playwright:
    browser = playwright.chromium.launch(
        executable_path=os.getenv("COZY_CHROMIUM", "/usr/bin/chromium"),
        args=["--enable-unsafe-swiftshader", "--use-angle=swiftshader"],
    )
    page = browser.new_page(viewport={"width": 960, "height": 600})
    errors = []
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.route("**/src/main.ts*", instrument)
    page.goto(url)
    page.wait_for_function("window.audit?.tankEditor", timeout=120000)
    for world in worlds:
        data = page.evaluate(capture, [world, [0, 0, 0, 0, 0], False, False, False, True])
        for name, image in data.pop("images").items():
            (out / f"{world}-{name}.jpg").write_bytes(base64.b64decode(image))
        report[world] = data
        for name, v in data["views"].items():
            print(world, name, v["triangles"], v["calls"], v["samples"])
        for name, m in data["minis"].items():
            print(world, name, f"{m['distance']:.2f} m", m["pixels"], "px", m["sides"],
                  "recorded" if m["recorded"] else "NOT RECORDED", m["attachment"])
    browser.close()
report["errors"] = errors
(out / "composition.json").write_text(json.dumps(report, indent=2) + "\n")
print("errors:", [e[:200] for e in errors])
