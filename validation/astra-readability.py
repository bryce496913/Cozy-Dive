"""Measure how well animals read against the hardest backdrop in their own world (A12). One output folder per revision."""
import base64
import hashlib
import json
import os
import sys
from pathlib import Path

from astra import CAPTURE, instrument, sync_playwright

out = Path(sys.argv[1])
args = sys.argv[2:]
# --minis for the rare miniatures only; --wide for the staged animals only.
options = {"cases": json.loads(os.getenv("CASES", "null")), "minis": "--minis" in args, "wide": "--wide" in args}
worlds = [a for a in args if not a.startswith("--")] or [
    "Underwater", "OuterWaters", "KelpForest", "Shipwreck", "SeaCave", "UnderIce",
]
out.mkdir(exist_ok=True, parents=True)
url = os.getenv("COZY_URL", "http://127.0.0.1:5173/").rstrip("/")
HOOK = """      return (await import('/validation/astra-growth.js')).default(world, renderer);
    } finally {
      world.dispose();"""
# Wait for the gardens before releasing the world, and keep the tank other worlds borrow from.
capture = CAPTURE.replace(
    HOOK,
    """      return await (await import('/validation/astra-readability.js')).default(world, renderer, name, OPTIONS);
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
        for name, c in data["cases"].items():
            print(f"{world:12} {name:26}", *(f"{k} {c.get(k)}" for k in ("area", "outline", "edge", "contrast", "lighter")), f"brighter {c.get('brighter', '-')}", c["kind"], "ok" if c["passes"] else "FAILS")
        print(f"{world}: {len(data['lights']['lit'])} animal meshes carry the water's light; without:", sorted(set(data["lights"]["unlit"])))
    browser.close()
report["errors"] = errors
(out / "readability.json").write_text(json.dumps(report, indent=2) + "\n")
print("errors:", [e[:200] for e in errors])
sys.exit(any(not c["passes"] for w in worlds for c in report[w]["cases"].values()) or bool(errors))
