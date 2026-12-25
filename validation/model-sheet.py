"""Photograph every distinct model in each place, alone, with what it costs to draw and to hold.

python validation/model-sheet.py OUT [World ...]
Writes OUT/<World>.jpg (dearest first: triangles each x copies), <World>.json. World names as in astra.py.
"""

import html
import json
import os
import sys
from pathlib import Path

from astra import CAPTURE, VIEWS, instrument, sync_playwright

out = Path(sys.argv[1])
out.mkdir(exist_ok=True, parents=True)
worlds = sys.argv[2:] or list(VIEWS)
HOOK = "return (await import('/validation/astra-growth.js')).default(world, renderer);"
assert HOOK in CAPTURE
# A streamed place finishes growing its gardens after it is ready.
capture = CAPTURE.replace(
    HOOK,
    "if (world.reef?.grown) await world.reef.grown;\n"
    "return await (await import('/validation/model-sheet.js')).default(world, renderer);",
).replace("} finally {\n      world.dispose();", "} finally {\n      if (!resident) world.dispose();")

with sync_playwright() as p:
    browser = p.chromium.launch(
        executable_path=os.getenv("COZY_CHROMIUM"),
        args=["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
    )
    for name in worlds:
        page = browser.new_page(viewport={"width": 480, "height": 300})
        page.set_default_timeout(300000)
        page.route("**/src/main.ts*", instrument)
        page.goto(os.getenv("COZY_URL", "http://127.0.0.1:5173/"))
        page.wait_for_function("window.audit?.world", timeout=120000)
        found = page.evaluate(capture, [name, VIEWS[name], False, False, False, True])
        page.close()
        cells = "".join(
            f'<figure><img src="data:image/jpeg;base64,{e.pop("image")}"><figcaption><b>{html.escape(e["name"][:34])}</b><br>'
            f'{e["each"]:,} x {e["copies"]} = {e["each"] * e["copies"]:,}<br>{e["size"]} m, {e["bytes"] / 1024:,.0f} KB'
            "</figcaption></figure>"
            for e in found
        )
        sheet = browser.new_page(viewport={"width": 1920, "height": 400})
        sheet.set_content(
            "<style>body{margin:0;display:grid;grid-template-columns:repeat(10,192px);background:#111;color:#eee;"
            "font:11px sans-serif}figure{margin:0 0 4px}img{width:190px;display:block}figcaption{padding:2px 4px}</style>" + cells
        )
        sheet.screenshot(path=out / f"{name}.jpg", full_page=True, type="jpeg", quality=80)
        sheet.close()
        (out / f"{name}.json").write_text(json.dumps(found, indent=1) + "\n")
        total = sum(e["each"] * e["copies"] for e in found)
        print(f"{name}: {len(found)} models, {total:,} triangles held, {sum(e['bytes'] for e in found) / 1048576:.1f} MB", flush=True)
    browser.close()
