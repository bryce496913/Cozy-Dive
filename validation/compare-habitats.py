"""Review a local --habitats capture against the pre-Phase 3 reference."""
import json
import math
import sys
from pathlib import Path

reference = Path(__file__).resolve().parents[1] / "docs/astra/pre-phase3/habitats.json"


def compare(old, new):
    for scene in old:
        def anchors(data):
            return {a["id"]: a["position"] for a in data[scene]["anchors"]}

        before, after = anchors(old), anchors(new)
        for key in sorted(before.keys() | after.keys()):
            if key not in after:
                yield f"{scene} lost {key}"
            elif key not in before:
                yield f"{scene} added {key}"
            else:
                distance = math.dist(before[key], after[key])
                if distance > 0.001:
                    yield f"{scene} {key} moved {distance:.4f} m"

    reef = new["OuterWaters"]
    if reef["school"]["unsafe"]:
        yield f"Unsafe fish samples: {reef['school']['unsafe']}"
    for key in ("size", "obstacles", "checks"):
        if reef["school"][key] != old["OuterWaters"]["school"][key]:
            yield f"School {key} changed to {reef['school'][key]}"
    prior = old["OuterWaters"]["routes"]
    if [r["species"] for r in prior] != [r["species"] for r in reef["routes"]]:
        yield "Patrol roster or order changed"
    else:
        for i, (a, b) in enumerate(zip(prior, reef["routes"])):
            for key in ("minGap", "minRadius", "peakBankDeg", "maxStep", "startupStep"):
                if key in a and not math.isclose(a[key], b[key], abs_tol=0.001):
                    yield f"{i} {a['species']} {key} {a[key]:.4f} -> {b[key]:.4f}"
    if new["Shipwreck"]["terrain"] != old["Shipwreck"]["terrain"]:
        yield "Wreck ray terrain or clearance changed"
    if new["Shipwreck"]["ray"] != old["Shipwreck"]["ray"]:
        yield "Wreck ray trajectory or timing changed"


if __name__ == "__main__":
    if len(sys.argv) == 3:
        reference = Path(sys.argv[2])
    candidate = json.loads(Path(sys.argv[1]).read_text())
    changes = list(compare(json.loads(reference.read_text()), candidate))
    ids = {a["id"] for scene in candidate.values() for a in scene["anchors"]}
    if len(ids) != 22:
        changes.append(f"Expected 22 distinct rare discoveries, found {len(ids)}")
    print(*changes, sep="\n")
    print(f"{len(changes)} differences to review. Check all 22 sightings separately.")
    sys.exit(bool(changes))
