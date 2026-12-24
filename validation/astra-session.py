"""Longer-session checks against local Vite: memory, tank editing, photo mode, sustained play.

python validation/astra-session.py OUT memory|edits|photo|sustain|dense [--seconds N] [--rounds N] [--hardware]

memory   bytes held on the GPU by use (morph textures apart) and the JavaScript heap, place by place, twice
edits    fill the tank, undo, take everything out, again and again: cost and what is left behind
photo    frame times with the display on and in photo mode, and taking a picture
sustain  the same lap of the aquarium again and again, to show any slowing; `dense` with 61 fish
Heat needs a real device: run with --hardware on one, or use Show frame time in the game.
"""

import argparse
import json
import os
from pathlib import Path

from playwright.sync_api import sync_playwright

parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
parser.add_argument("out", type=Path)
parser.add_argument("mode", choices=["memory", "edits", "photo", "sustain", "dense"])
parser.add_argument("--seconds", type=int, default=60)
parser.add_argument("--rounds", type=int, default=3)
parser.add_argument("--worlds", default="OuterWaters,KelpForest,Shipwreck,SeaCave,UnderIce")
parser.add_argument("--hardware", action="store_true")
args = parser.parse_args()
here = Path(__file__).parent


def replace(old, new):
    def handler(route):
        response = route.fetch()
        source = response.text()
        if old not in source:
            raise RuntimeError(f"Source changed; update the validation hook: {old}")
        route.fulfill(response=response, body=source.replace(old, new))

    return handler


flags = ["--no-sandbox", "--enable-precise-memory-info"]
if not args.hardware:
    flags += ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"]
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.getenv("COZY_CHROMIUM"), args=flags)
    page = browser.new_page(viewport={"width": 1280, "height": 720} if args.hardware else {"width": 480, "height": 300})
    page.set_default_timeout(150000)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    page.add_init_script(path=here / "gpu-ledger.js")
    page.route("**/src/main.ts*", replace("const app = ", "const app = window.audit = "))
    if args.mode == "dense":
        import astra

        page.route("**/environment/Aquarium.ts*", astra.dense_population)
    page.goto(os.getenv("COZY_URL", "http://127.0.0.1:5173/"))
    page.wait_for_function("window.audit?.tankEditor", timeout=120000)
    cdp = page.context.new_cdp_session(page)

    def call(name, *rest):
        return page.evaluate(
            "async ([name, rest]) => (await import('/validation/astra-session.js'))[name](...rest)", [name, rest]
        )

    def heap():
        cdp.send("HeapProfiler.collectGarbage")
        usage = cdp.send("Runtime.getHeapUsage")
        return {
            "objectsMB": round(usage["usedSize"] / 1048576, 1),
            "arraysMB": round(usage.get("backingStorageSize", 0) / 1048576, 1),
        }

    call("ready")
    if args.mode == "memory":
        result = {"aquarium": {**call("enter", "aquarium"), "heap": heap()}}
        for visit in (1, 2):
            for name in args.worlds.split(","):
                inside = {**call("enter", name), "heap": heap()}
                result[f"{name} {visit}"] = {"inside": inside, "left": {**call("leave"), "heap": heap()}}
    else:
        page.locator("#enter").evaluate("e => e.click()")
        page.wait_for_function("window.audit.controls.locked && window.audit.mode === 'aquarium'")
        if args.mode == "edits":
            start = heap()
            result = {"rounds": [], "heap": [start]}
            for _ in range(args.rounds):
                result["rounds"] += call("edits", 1)
                result["heap"].append(heap())
        elif args.mode == "photo":
            result = call("photo", 60 if args.hardware else 15)
        else:
            page.evaluate("window.audit.settings.frameTime = true")
            result = {"heap": [heap()]}
            result.update(call("sustain", args.seconds))
            result["heap"].append(heap())
    result["errors"] = errors
    args.out.mkdir(parents=True, exist_ok=True)
    (args.out / f"{args.mode}-{args.worlds.split(',')[0]}.json").write_text(json.dumps(result, indent=1) + "\n")
    print(json.dumps(result))
    browser.close()
