"""Time the first and repeated loads of a streamed world, and say where the time goes.

python validation/astra-loads.py OUT World [World ...] [--profile]
Each world gets a fresh browser. --profile adds a CPU profile of the last load (by function).
"""

import collections
import json
import os
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

args = sys.argv[1:]
profile = "--profile" in args
out, *worlds = [a for a in args if not a.startswith("--")]
out = Path(out)
out.mkdir(parents=True, exist_ok=True)
worlds = worlds or ["OuterWaters", "KelpForest", "Shipwreck", "SeaCave", "UnderIce"]
ROUNDS = int(os.getenv("ROUNDS", "3"))


def instrument(route):
    response = route.fetch()
    source = response.text()
    if "const app = " not in source:
        raise RuntimeError("Application entry point changed; update the validation hook")
    route.fulfill(response=response, body=source.replace("const app = ", "const app = window.audit = "))


def top(cpu, count=40):
    nodes = {n["id"]: n for n in cpu["nodes"]}
    parent = {c: n["id"] for n in cpu["nodes"] for c in n.get("children", [])}
    self_ms, total_ms = collections.Counter(), collections.Counter()

    def label(node):
        f = node["callFrame"]
        return f"{f['functionName'] or '(anonymous)'} {f['url'].split('/')[-1].split('?')[0]}:{f['lineNumber'] + 1}"

    for node, us in zip(cpu["samples"], cpu["timeDeltas"]):
        self_ms[label(nodes[node])] += us / 1000
        seen = set()
        while node is not None:
            name = label(nodes[node])
            if name not in seen:
                total_ms[name] += us / 1000
                seen.add(name)
            node = parent.get(node)
    clean = lambda c: {k: round(v) for k, v in c.most_common(count)}
    return {"self": clean(self_ms), "total": clean(total_ms)}


with sync_playwright() as p:
    for world in worlds:
        browser = p.chromium.launch(
            executable_path=os.getenv("COZY_CHROMIUM"),
            args=["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
        )
        page = browser.new_page(viewport={"width": 480, "height": 300})
        page.set_default_timeout(100000)
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.route("**/src/main.ts*", instrument)
        page.goto(os.getenv("COZY_URL", "http://127.0.0.1:5173/"))
        page.wait_for_function("window.audit?.tankEditor", timeout=120000)
        page.evaluate("async () => (await import('/validation/astra-loads.js')).ready()")
        cdp = page.context.new_cdp_session(page)
        rounds = []
        for i in range(ROUNDS):
            last = profile and i == ROUNDS - 1
            if last:
                cdp.send("Profiler.enable")
                cdp.send("Profiler.setSamplingInterval", {"interval": 1000})
                cdp.send("Profiler.start")
            rounds.append(page.evaluate("async n => (await import('/validation/astra-loads.js')).load(n)", world))
            if last:
                cpu = top(cdp.send("Profiler.stop")["profile"])
        result = {"rounds": rounds, "errors": errors}
        if profile:
            result["profile"] = cpu
        (out / f"{world}.json").write_text(json.dumps(result, indent=1) + "\n")
        for i, r in enumerate(rounds):
            print(world, i + 1, {k: v for k, v in r.items() if k not in ("pieces", "print")}, flush=True)
        print(" ", dict(sorted(rounds[-1]["pieces"].items(), key=lambda x: -x[1])[:9]))
        first = rounds[0]["print"]
        moved = sorted({k for r in rounds[1:] for k in {*first, *r["print"]} if first.get(k) != r["print"].get(k)})
        print("  meshes compared:", len(first), "different on a later visit:", moved)
        if profile:
            for kind in cpu:
                print(f"  {kind}:", "; ".join(f"{k} {v}" for k, v in list(cpu[kind].items())[:26]))
        print("  errors:", errors, flush=True)
        browser.close()
