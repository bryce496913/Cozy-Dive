"""Compare attached wreck growth using the same cameras and synchronous WebGL reads."""
import base64
import hashlib
import json
import os
import sys
from pathlib import Path

from astra import CAPTURE, VIEWS, instrument, sync_playwright

out = Path(sys.argv[1])
out.mkdir(exist_ok=True, parents=True)
url = os.getenv("COZY_URL", "http://127.0.0.1:5173/").rstrip("/")
with sync_playwright() as playwright:
    browser = playwright.chromium.launch(
        executable_path=os.getenv("COZY_CHROMIUM", "/usr/bin/chromium"),
        args=["--enable-unsafe-swiftshader", "--use-angle=swiftshader"],
    )
    page = browser.new_page(viewport={"width": 800, "height": 600})
    page.route("**/src/main.ts*", instrument)
    page.goto(url)
    page.wait_for_function("window.audit?.tankEditor", timeout=120000)
    data = page.evaluate(
        CAPTURE, ["Shipwreck", VIEWS["Shipwreck"], False, False, False, True]
    )
    for name, image in data.pop("images").items():
        (out / f"{name}.jpg").write_bytes(base64.b64decode(image))
    for template in data["templates"]:
        matrices = json.dumps(template.pop("placements")).encode()
        template["matrixDigest"] = hashlib.sha256(matrices).hexdigest()
    (out / "growth.json").write_text(json.dumps(data, indent=2))
    print(data)
    page.goto(url + "/validation/growth-sheet.js")
    for name, export in [("templates", "default"), ("families", "families")]:
        sheet = page.evaluate(
            "async key => (await import('/validation/growth-sheet.js'))[key]()", export
        )
        (out / f"{name}.png").write_bytes(base64.b64decode(sheet))
    browser.close()
