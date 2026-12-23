"""Run against Vite with python validation/astra-portraits.py /tmp/portraits."""
import json
import os
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright
from astra import instrument

out = Path(sys.argv[1])
out.mkdir(parents=True, exist_ok=True)
with sync_playwright() as playwright:
    browser = playwright.chromium.launch(
        executable_path=os.getenv("COZY_CHROMIUM", "/usr/bin/chromium"),
        args=["--enable-unsafe-swiftshader", "--use-angle=swiftshader"])
    page = browser.new_page(viewport={"width": 960, "height": 600})
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    page.route("**/src/main.ts*", instrument)
    page.goto(os.getenv("COZY_URL", "http://127.0.0.1:5173"))
    page.wait_for_function("window.audit?.tankEditor", timeout=120000)
    page.evaluate("Promise.all([audit.world.prepared, audit.office.prepared])")
    page.get_by_text("Enter the Office", exact=True).first.click(timeout=120000)
    page.wait_for_function("audit.controls.locked")
    rows = page.evaluate("""async () => {
        cancelAnimationFrame(audit.frame);
        audit.cut("aquarium");
        audit.world.camera.aspect = 1.6;
        audit.world.camera.updateProjectionMatrix();
        return (await import('/validation/astra-portraits.js')).prepare();
    }""")
    (out / "geometry.json").write_text(json.dumps(rows, indent=2))
    for mode, kinds in [("swim", ["fish"]), ("photo", ["fish", "small", "large"]), ("fog", ["large"])]:
        if mode == "photo":
            page.keyboard.press("KeyP")
            page.wait_for_function("audit.ui.photoMode")
            page.wait_for_function("document.getElementById('photo-note').classList.contains('is-faded')")
        for kind in kinds:
            count = sum(r["kind"] == kind for r in rows)
            for i in range((count+11)//12):
                labels = page.evaluate("args => portraits(...args)", [kind, i, mode == "fog"])
                print(mode, kind, i, labels, flush=True)
                page.screenshot(path=out/f"{mode}-{kind}-{i}.png")
    page.evaluate("releasePortraits()")
    browser.close()
    if errors:
        raise RuntimeError(errors)
