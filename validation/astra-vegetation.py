"""Capture vegetation views and placement digests (A09). One output folder per revision."""
import base64
import hashlib
import json
import os
import sys
from pathlib import Path

from astra import CAPTURE, instrument, sync_playwright

out = Path(sys.argv[1])
worlds = sys.argv[2:] or ["KelpForest", "SeaCave", "UnderIce", "Shipwreck"]
out.mkdir(exist_ok=True, parents=True)
url = os.getenv("COZY_URL", "http://127.0.0.1:5173/").rstrip("/")
capture = CAPTURE.replace(
    "(await import('/validation/astra-growth.js')).default(world, renderer)",
    "(await import('/validation/astra-vegetation.js')).default(world, renderer, name)",
)
assert capture != CAPTURE, "astra.py growth hook changed"
report = {}
with sync_playwright() as playwright:
    browser = playwright.chromium.launch(
        executable_path=os.getenv("COZY_CHROMIUM", "/usr/bin/chromium"),
        args=["--enable-unsafe-swiftshader", "--use-angle=swiftshader"],
    )
    page = browser.new_page(viewport={"width": 800, "height": 600})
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
        data["placements"] = {
            k: hashlib.sha256(json.dumps(v).encode()).hexdigest()[:16]
            for k, v in data["placements"].items()
        }
        report[world] = data
        print(world, "changed pixels %, reduced then moving:", data["motion"])
        for name, v in data["views"].items():
            print(world, name, v["triangles"], v["calls"], v["plantTriangles"], v["plantVertices"], v["samples"])
    browser.close()
report["errors"] = errors
(out / "vegetation.json").write_text(json.dumps(report, indent=2) + "\n")
print("errors:", errors)
