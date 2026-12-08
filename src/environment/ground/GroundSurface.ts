import * as THREE from 'three';
import { triplanarMaterial } from '../../rendering/Triplanar';
import type { GroundSurfaceSpec, Scatter } from './GroundProfile';

/** Texels across one tile of ground texture. */
const SIZE = 512;

/** A small seeded random generator (mulberry32), so each area's texture is always the same. */
function random(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The texture's pixels (pure, for tests): colour, height and roughness per texel. */
export interface GroundTexels {
  readonly size: number;
  readonly colour: Float32Array;
  readonly height: Float32Array;
  readonly roughness: Float32Array;
}

export function groundTexels(
  spec: GroundSurfaceSpec,
  seed: number,
  size = SIZE,
): GroundTexels {
  const n = size,
    colour = new Float32Array(n * n * 3),
    height = new Float32Array(n * n),
    roughness = new Float32Array(n * n).fill(1),
    metresPerTexel = spec.tile / n,
    cell = Math.max(1, Math.round(spec.grain / metresPerTexel)),
    cells = Math.max(1, Math.floor(n / cell)),
    rnd = random(seed);
  // Each grain: a cell with its own tone. Cells divide the tile exactly so it stays seamless.
  const grainTone = new Float32Array(cells * cells);
  for (let i = 0; i < grainTone.length; i++) grainTone[i] = rnd();
  const speckle = new Float32Array(n * n);
  for (let i = 0; i < speckle.length; i++) speckle[i] = rnd();
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      // Smoothly blended grains (bilinear between grain centres, wrapping), with a little
      // per-texel speckle: rounded grains rather than square blocks when seen up close.
      const fx = (x * cells) / n,
        fy = (y * cells) / n,
        x0 = Math.floor(fx),
        y0 = Math.floor(fy),
        tx = fx - x0,
        ty = fy - y0,
        at = (i: number, j: number) =>
          grainTone[(((j % cells) + cells) % cells) * cells + (i % cells)],
        smooth = (t: number) => t * t * (3 - 2 * t),
        sx = smooth(tx),
        sy = smooth(ty),
        top = at(x0, y0) + (at(x0 + 1, y0) - at(x0, y0)) * sx,
        bottom = at(x0, y0 + 1) + (at(x0 + 1, y0 + 1) - at(x0, y0 + 1)) * sx,
        speck = speckle[y * n + x] - 0.5,
        g = top + (bottom - top) * sy - 0.5 + speck * 0.35,
        u = (x / n) * Math.PI * 2,
        v = (y / n) * Math.PI * 2,
        ripple =
          spec.ripple *
          (Math.sin(v * 5 + 1.2 * Math.sin(u * 2) + 0.6 * Math.sin(u * 3 - v)) *
            0.5 +
            0.25 * Math.sin(u * 3 + v * 7 + Math.sin(v * 2))),
        // Broad tonal drift inside the tile, so it is not a flat colour.
        drift = 0.04 * Math.sin(u * 2 + Math.sin(v * 3)) * Math.cos(v * 2 - u),
        k = 1 + g * spec.grainContrast + drift + ripple * 0.06,
        i = y * n + x;
      colour[i * 3] = spec.sand[0] * k;
      colour[i * 3 + 1] = spec.sand[1] * k;
      colour[i * 3 + 2] = spec.sand[2] * k;
      height[i] = ripple * 0.5 + g * 0.25;
    }
  const scatter = (s: Scatter | undefined, salt: number) => {
    if (!s) return;
    const r = random(seed * 31 + salt),
      count = Math.round(s.perSquareMetre * spec.tile * spec.tile);
    for (let p = 0; p < count; p++) {
      const cx = r() * n,
        cy = r() * n,
        rad =
          (s.radius[0] + (s.radius[1] - s.radius[0]) * r()) / metresPerTexel,
        // Slightly oval and turned, as real pebbles lie.
        squash = 0.65 + 0.35 * r(),
        turn = r() * Math.PI,
        c = s.colours[Math.floor(r() * s.colours.length)],
        tone = 0.85 + 0.3 * r(),
        ct = Math.cos(turn),
        st = Math.sin(turn),
        reach = Math.ceil(rad) + 1;
      for (let dy = -reach; dy <= reach; dy++)
        for (let dx = -reach; dx <= reach; dx++) {
          const ax = (dx * ct + dy * st) / rad,
            ay = (-dx * st + dy * ct) / (rad * squash),
            d2 = ax * ax + ay * ay;
          if (d2 >= 1) continue;
          const x = (((Math.floor(cx) + dx) % n) + n) % n,
            y = (((Math.floor(cy) + dy) % n) + n) % n,
            i = y * n + x,
            dome = Math.sqrt(1 - d2),
            // Lit from above: brighter on top, a darker rim where it meets the sand.
            // Lit from the upper side, with a soft shadowed rim.
            lit = 0.5 + 0.5 * Math.max(0, dome - 0.35 * ay),
            shade = tone * (0.6 + 0.5 * lit),
            // Anti-aliased edge: the outermost texel blends into the sand.
            cover = Math.min(1, (1 - Math.sqrt(d2)) * rad * 1.5),
            mix = (a: number, b: number) => a + (b - a) * cover;
          colour[i * 3] = mix(colour[i * 3], c[0] * shade);
          colour[i * 3 + 1] = mix(colour[i * 3 + 1], c[1] * shade);
          colour[i * 3 + 2] = mix(colour[i * 3 + 2], c[2] * shade);
          height[i] = Math.max(height[i], dome * s.relief * cover);
          roughness[i] = mix(roughness[i], s.roughness);
        }
    }
  };
  scatter(spec.stones, 1);
  scatter(spec.pebbles, 2);
  scatter(spec.seaGlass, 3);
  return { size: n, colour, height, roughness };
}

/** GPU textures for a ground surface, and world-space materials that use them. */
export class GroundSurface {
  private readonly maps: THREE.DataTexture[] = [];
  private disposed = false;
  constructor(
    readonly spec: GroundSurfaceSpec,
    seed: number,
  ) {
    const t = groundTexels(spec, seed),
      n = t.size,
      colour = new Uint8Array(n * n * 4),
      normal = new Uint8Array(n * n * 4),
      orm = new Uint8Array(n * n * 4),
      byte = (v: number) => Math.max(0, Math.min(255, Math.round(v * 255)));
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        const i = y * n + x,
          o = i * 4,
          h = t.height,
          dx = (h[y * n + ((x + 1) % n)] - h[y * n + ((x + n - 1) % n)]) * 1.2,
          dy = (h[((y + 1) % n) * n + x] - h[((y + n - 1) % n) * n + x]) * 1.2,
          l = Math.hypot(dx, dy, 1);
        colour[o] = byte(t.colour[i * 3]);
        colour[o + 1] = byte(t.colour[i * 3 + 1]);
        colour[o + 2] = byte(t.colour[i * 3 + 2]);
        colour[o + 3] = 255;
        normal[o] = byte(0.5 - (dx / l) * 0.5);
        normal[o + 1] = byte(0.5 - (dy / l) * 0.5);
        normal[o + 2] = byte(0.5 + 0.5 / l);
        normal[o + 3] = 255;
        // ORM: red is occlusion (crevices round pebbles), green roughness.
        orm[o] = byte(0.85 + 0.15 * Math.min(1, h[i] + 0.5));
        orm[o + 1] = byte(t.roughness[i]);
        orm[o + 3] = 255;
      }
    for (const data of [colour, normal, orm]) {
      const tex = new THREE.DataTexture(data, n, n);
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      tex.generateMipmaps = true;
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.anisotropy = 8;
      tex.needsUpdate = true;
      this.maps.push(tex);
    }
    this.maps[0].colorSpace = THREE.SRGBColorSpace;
  }
  /** A seabed material: the area's sand in world space, tinted by the mesh's vertex colours. */
  material(
    options: THREE.MeshStandardMaterialParameters,
  ): THREE.MeshStandardMaterial {
    const source = new THREE.MeshStandardMaterial({
      ...options,
      map: this.maps[0],
      normalMap: this.maps[1],
      roughnessMap: this.maps[2],
      metalness: 0,
    });
    source.normalScale.setScalar(0.8);
    const result = triplanarMaterial(source, {
      scale: 1 / this.spec.tile,
      ao: 0.5,
      breakup: true,
    });
    source.dispose();
    return result;
  }
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    for (const m of this.maps) m.dispose();
  }
}
