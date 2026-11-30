"""Pass 027D: apply `orient_faces` to the generated coral table in place (positions, tones and
triangle order unchanged; only the winding of inconsistently wound triangles is reversed). The
Blender export (`coral_library.py`) applies the same step, so a full re-export gives the same file.
Usage: python3 tools/art/lowpoly/reorient_coral_table.py"""
import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from mesh_orient import orient_faces  # noqa: E402

path = Path('src/environment/shared/coralMeshes.ts')
lines = path.read_text().split('\n')
changed = 0
for i, line in enumerate(lines):
    m = re.match(r'^(  (\w+): )(\{.*\}),$', line)
    if not m:
        continue
    mesh = json.loads(m.group(3))
    v = [mesh['v'][j:j + 3] for j in range(0, len(mesh['v']), 3)]
    f = [mesh['f'][j:j + 3] for j in range(0, len(mesh['f']), 3)]
    g = orient_faces(v, f)
    n = sum(1 for a, b in zip(f, g) if a != b)
    if n:
        changed += n
        mesh['f'] = [x for t in g for x in t]
        lines[i] = m.group(1) + json.dumps(mesh, separators=(',', ':')) + ','
        print(f'{m.group(2)}: {n} triangles rewound')
path.write_text('\n'.join(lines))
print('total', changed)
