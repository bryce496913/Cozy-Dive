"""Watch every animal living in each place, photograph it at home, and record what it costs.

python validation/astra-creatures.py OUT [World ...] [--seconds N]
python validation/astra-creatures.py OUT --gather
python validation/astra-creatures.py OUT --compare docs/astra/creature-baseline/creatures.json

The first form writes OUT/<World>.json and OUT/<World>.jpg.
--gather writes them together as OUT/creatures.json, the file --compare reads.
--compare lists what is worse in OUT's <World>.json files than in the baseline.
"""

import argparse
import html
import json
import os
import sys
from pathlib import Path

parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
parser.add_argument("out", type=Path)
parser.add_argument("worlds", nargs="*")
parser.add_argument("--seconds", type=int, default=60, help="seconds of the place's own time")
parser.add_argument("--compare", type=Path)
parser.add_argument("--gather", action="store_true")
args = parser.parse_args()
WORLDS = ["Underwater", "OuterWaters", "KelpForest", "Shipwreck", "SeaCave", "UnderIce"]

if args.gather:
    gathered = {w: json.loads((args.out / f"{w}.json").read_text()) for w in WORLDS}
    (args.out / "creatures.json").write_text(json.dumps(gathered, separators=(",", ":")) + "\n")
    sys.exit()

if args.compare:
    before = json.loads(args.compare.read_text())
    worse = []
    for world in WORLDS:
        if not (args.out / f"{world}.json").exists():
            worse.append(f"{world}: not captured")
            continue
        old, new = before[world], json.loads((args.out / f"{world}.json").read_text())
        for kind, a in old["species"].items():
            b = new["species"].get(kind)
            if not b or b["count"] < a["count"]:
                worse.append(f"{world} {kind}: {a['count']} -> {b['count'] if b else 0} animals")
                continue
            if a["seen"] and not b["seen"]:
                worse.append(f"{world} {kind}: no longer seen")
            for key in ("jumped", "crossed", "levels"):
                if b[key] > a[key]:
                    worse.append(f"{world} {kind}: {key} {a[key]} -> {b[key]} {b.get('crossing', '')}")
            share = lambda s: s["buried"] / max(1, s["looks"])
            if share(b) > share(a) + 0.05 or b["worst"] > a["worst"] + 0.05:
                worse.append(
                    f"{world} {kind}: buried in {share(a):.0%} -> {share(b):.0%} of looks, "
                    f"deepest {a['worst']:.0%} -> {b['worst']:.0%} of its length {b['into']} at {b.get('worstAt')}"
                )
            if b["sideways"] > a["sideways"] + 0.1:
                worse.append(f"{world} {kind}: sideways {a['sideways']:.0%} -> {b['sideways']:.0%}")
            if a["stroke"] and b["stroke"] < a["stroke"] * 0.5:
                worse.append(f"{world} {kind}: stroke {a['stroke']} -> {b['stroke']}")
        for key in ("animalCalls", "animalTriangles", "calls", "triangles"):
            if new["draws"][key] > old["draws"][key] * 1.1 + 5:
                worse.append(f"{world}: {key} {old['draws'][key]:,} -> {new['draws'][key]:,}")
    print(*worse, sep="\n")
    print(f"{len(worse)} to review")
    sys.exit(bool(worse))

from playwright.sync_api import sync_playwright


def instrument(route):
    response = route.fetch()
    source = response.text()
    if "const app = " not in source:
        raise RuntimeError("Application entry point changed; update the validation hook")
    route.fulfill(response=response, body=source.replace("const app = ", "const app = window.audit = "))


def sheet(browser, portraits, path):
    cells = "".join(
        f'<figure><img src="data:image/jpeg;base64,{data}"><figcaption>{html.escape(kind)}</figcaption></figure>'
        for kind, data in sorted(portraits.items())
    )
    page = browser.new_page(viewport={"width": 1920, "height": 300})
    page.set_content(
        "<style>body{margin:0;display:grid;grid-template-columns:repeat(5,384px);background:#000;color:#fff;"
        "font:13px sans-serif}figure{margin:0}img{width:384px;display:block}figcaption{padding:3px 6px}</style>" + cells
    )
    page.screenshot(path=path, full_page=True, type="jpeg", quality=82)
    page.close()


args.out.mkdir(parents=True, exist_ok=True)
with sync_playwright() as p:
    for world in args.worlds or WORLDS:
        browser = p.chromium.launch(
            executable_path=os.getenv("COZY_CHROMIUM"),
            args=["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
        )
        page = browser.new_page(viewport={"width": 768, "height": 480})
        page.set_default_timeout(300000)
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
        page.route("**/src/main.ts*", instrument)
        page.goto(os.getenv("COZY_URL", "http://127.0.0.1:5173/"))
        page.wait_for_function("window.audit?.tankEditor", timeout=120000)
        result = page.evaluate(
            "async a => (await import('/validation/astra-creatures.js')).default(...a)", [world, args.seconds]
        )
        portraits = result.pop("portraits")
        result["photographed"] = sorted(portraits)
        result["errors"] = errors
        (args.out / f"{world}.json").write_text(json.dumps(result, indent=1) + "\n")
        sheet(browser, portraits, args.out / f"{world}.jpg")
        print("==", world, result["seconds"], "s", result["solids"], "solids", result["stepMs"], result["draws"], errors)
        for kind, s in result["species"].items():
            flags = [k for k in ("jumped", "crossed", "levels") if s[k]]
            flags += ["buried"] if s["buried"] else []
            flags += ["sideways"] if s["sideways"] > 0.1 else []
            flags += ["still"] if s["speed"] > 0.1 and s["stroke"] < 0.05 else []
            flags += ["unseen"] if not s["seen"] else []
            print(f"  {'!' if flags else ' '} {kind}: {json.dumps(s)}" if flags else f"    {kind}: ok ({s['seen']}/{s['count']})")
        browser.close()
