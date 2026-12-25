import * as THREE from 'three';
import { LARGE_CREATURES, type LargeCreatureId } from './designs';
import { distantCreature } from '../../rendering/CreatureDetail';

/** The families redrawn with a body plan of their own (docs/astra/large-creatures). */
const DESIGNED: ReadonlySet<string> = new Set([
  'shark',
  'ray',
  'whale',
  'pinniped',
  'penguin',
  'turtle',
  'sunfish',
  'otter',
  'bear',
]);

// Local coordinates use the authored +X head direction. Shape edits taper
// inward to retain the original clearance and the stroke's joint centres.
export function finishLargeCreature(
  root: THREE.Object3D,
  id: LargeCreatureId,
): void {
  const body = root.getObjectByName('Body'),
    lod = root.getObjectByName('Body_LOD1');
  if (
    !(body instanceof THREE.Mesh) ||
    !(lod instanceof THREE.Mesh) ||
    body.geometry !== lod.geometry
  )
    return;
  const g: THREE.BufferGeometry = body.geometry;
  const p = g.attributes.position,
    c = g.attributes.color;
  if (!c || !g.morphTargetsRelative) return;
  const box = new THREE.Box3().setFromBufferAttribute(
    p as THREE.BufferAttribute,
  );
  const { family, markings, snout } = LARGE_CREATURES[id];
  const v = new THREE.Vector3(),
    unit = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    box.getParameter(v.fromBufferAttribute(p, i), unit);
    const x = unit.x,
      y = unit.y,
      span = Math.abs(2 * unit.z - 1);
    const shoulder = Math.max(0, 1 - Math.abs(x - 0.72) / 0.19);
    const tail = Math.max(0, 1 - Math.abs(x - 0.22) / 0.115);
    const tip = THREE.MathUtils.smoothstep(x, 0.86, 1);
    let depth = 1,
      width = 1,
      tone = 1;
    switch (family) {
      case 'shark':
        depth -= 0.13 * tail + tip * (id === 'nurseShark' ? 0.18 : 0.08);
        width -=
          0.09 * tail +
          (id === 'hammerhead' || id === 'scallopedHammerhead'
            ? 0
            : tip * snout);
        if (markings === 'blacktips' && (y > 0.92 || span > 0.94)) tone = 0.63;
        if (markings === 'tips' && (y > 0.92 || span > 0.94)) tone = 1.18;
        break;
      case 'ray':
        depth -= span * span * (id === 'mantaRay' ? 0.14 : 0.22);
        tone += 0.13 * span * span;
        break;
      case 'whale':
        depth -= 0.12 * tail;
        width -= tip * (id === 'killerWhale' ? 0.06 : 0.13);
        if (id === 'humpbackWhale' && span > 0.55) tone = 1.15;
        break;
      case 'pinniped':
      case 'otter':
        width -= shoulder * (id === 'leopardSeal' ? 0.13 : 0.075);
        tone += tip * 0.14;
        break;
      case 'penguin':
        width -= shoulder * (id === 'adeliePenguin' ? 0.13 : 0.09);
        tone += 0.12 * shoulder;
        break;
      case 'turtle':
        depth -= 0.14 * span * span;
        tone -= 0.1 * span;
        break;
      case 'sunfish':
        width -= 0.14 * Math.abs(2 * y - 1);
        break;
      case 'bear':
        width -= 0.09 * tip;
        break;
    }
    p.setXYZ(i, v.x, v.y * depth, v.z * width);
    for (const a of g.morphAttributes.position ?? [])
      a.setXYZ(i, a.getX(i), a.getY(i) * depth, a.getZ(i) * width);
    tone *= 0.91 + 0.13 * y;
    c.setXYZ(
      i,
      Math.min(1, c.getX(i) * tone),
      Math.min(1, c.getY(i) * tone),
      Math.min(1, c.getZ(i) * tone),
    );
  }
  if (body.material instanceof THREE.MeshStandardMaterial)
    body.material.roughness =
      family === 'bear' || family === 'otter'
        ? 0.94
        : family === 'whale' || family === 'ray'
          ? 0.58
          : 0.73;
  g.computeVertexNormals();
  g.computeBoundingBox();
  g.computeBoundingSphere();
  // Animals with a body plan of their own are drawn with it at every distance: snapping it to a grid
  // tears their spots, bars and eyes, and only a few are ever in view.
  if (!DESIGNED.has(family)) lod.geometry = distantCreature(g, 40) ?? g;
}

// Refine only the upper body. The basal contact strip, feet, tentacle
// tips and plant-relative pivots stay where the attachment solver put them.
export function finishMiniatures(root: THREE.Object3D): void {
  const seen = new Set<THREE.BufferGeometry>();
  root.traverse((node) => {
    if (!(node instanceof THREE.Mesh) || seen.has(node.geometry)) return;
    const g: THREE.BufferGeometry = node.geometry;
    seen.add(g);
    const p = g.attributes.position,
      c = g.attributes.color;
    if (!p || !g.morphTargetsRelative || !g.morphAttributes.position) return;
    const box = new THREE.Box3().setFromBufferAttribute(
      p as THREE.BufferAttribute,
    );
    const span = box.getSize(new THREE.Vector3()),
      centre = box.getCenter(new THREE.Vector3());
    if (Math.min(span.x, span.y, span.z) <= 0) return;
    const mantle = /Octopus|Wonderpus|Cuttlefish/.test(node.name);
    const shell = /Crab|Glyptonotus|Shrimp/.test(node.name);
    const cerata = /Shawl|Sheep|Nudibranch|Tritoniella/.test(node.name);
    const point = new THREE.Vector3(),
      unit = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      box.getParameter(point.fromBufferAttribute(p, i), unit);
      const rise = THREE.MathUtils.smoothstep(unit.y, 0.28, 0.92);
      const ridge = 1 - Math.abs(2 * unit.x - 1);
      const taper =
        1 - rise * (mantle ? 0.09 : cerata ? 0.035 : shell ? 0.055 : 0.025);
      const lift =
        1 - (shell ? 0.08 : mantle ? 0.04 : 0.02) * rise * (1 - ridge);
      p.setXYZ(
        i,
        centre.x + (point.x - centre.x) * taper,
        box.min.y + (point.y - box.min.y) * lift,
        point.z,
      );
      for (const a of g.morphAttributes.position)
        a.setXYZ(i, a.getX(i) * taper, a.getY(i) * lift, a.getZ(i));
      if (c) {
        const light =
          0.89 +
          0.13 * rise +
          (cerata ? 0.21 * rise * rise : 0.09 * ridge * rise);
        c.setXYZ(
          i,
          Math.min(1, c.getX(i) * light),
          Math.min(1, c.getY(i) * light),
          Math.min(1, c.getZ(i) * light),
        );
      }
    }
    g.computeVertexNormals();
  });
}
