import * as THREE from 'three';

/**
 * Astra A13: what a place's growth settled into, remembered between visits.
 *
 * Why: working out where each colony attaches (thousands of candidate spots, each tested with
 * many rays) is most of the time a place takes to load, and it gives the same answer on every
 * visit: seeds, surfaces and order are fixed. The first visit records each answer in order; later
 * visits read them back instead of casting rays.
 *
 * It is never trusted blindly. Every surface and every request is compared with the one recorded
 * at the same point, and at the first difference the rest is forgotten and worked out afresh. A
 * build given up part way leaves a valid beginning, which the next visit continues from.
 *
 * Plain numbers only: no meshes, geometry or materials are kept alive.
 */
export class PlacementMemo {
  // Two lists, not one of pairs: a place asks tens of thousands of times.
  private readonly keys: number[] = [];
  private readonly values: unknown[] = [];
  private readonly surfaces: number[] = [];
  private at = 0;
  private surface = 0;
  private busy = false;
  /** Answers read back and worked out in the current (or last) build. */
  replayed = 0;
  recorded = 0;

  get size(): number {
    return this.keys.length;
  }
  /** Start a build from the beginning. False while another build is using it. */
  open(): boolean {
    if (this.busy) return false;
    this.busy = true;
    this.at = this.surface = this.replayed = this.recorded = 0;
    return true;
  }
  close(): void {
    this.busy = false;
  }
  /** Whether the next answer may still come from memory. */
  get replaying(): boolean {
    return this.at < this.keys.length;
  }
  /** A surface joins (or leaves) the build: it must be the one that did so last time. */
  note(print: number): void {
    if (this.surface < this.surfaces.length) {
      if (this.surfaces[this.surface] === print) {
        this.surface++;
        return;
      }
      this.forget();
      this.surfaces.length = this.surface;
    } else if (this.replaying) this.forget();
    this.surfaces.push(print);
    this.surface++;
  }
  /** The remembered answer to this request, or undefined (then `record` the one worked out). */
  recall(key: number): { readonly value: unknown } | undefined {
    if (!this.replaying) return undefined;
    if (this.keys[this.at] !== key) {
      this.forget();
      return undefined;
    }
    this.replayed++;
    return { value: this.values[this.at++] };
  }
  record(key: number, value: unknown): void {
    this.keys.push(key);
    this.values.push(value);
    this.at = this.keys.length;
    this.recorded++;
  }
  /** Drop everything from here on. */
  private forget(): void {
    this.keys.length = this.values.length = this.at;
  }
  clear(): void {
    this.keys.length = this.values.length = this.surfaces.length = 0;
    this.at = this.surface = 0;
  }
}

const memos = new Map<string, PlacementMemo>();
/** The memory of one place, for the life of the page. */
export function placementMemo(place: string): PlacementMemo {
  let memo = memos.get(place);
  if (!memo) memos.set(place, (memo = new PlacementMemo()));
  return memo;
}

const bits = new Float64Array(1),
  words = new Uint32Array(bits.buffer);
/** Mix exact numbers into a 53-bit print (two 32-bit streams). */
export class Print {
  private a = 0x811c9dc5;
  private b = 0x9e3779b9;
  add(value: number): this {
    // Adding 0 makes -0 and 0 the same.
    bits[0] = value + 0;
    this.word(words[0]);
    this.word(words[1]);
    return this;
  }
  text(value: string): this {
    for (let i = 0; i < value.length; i++) this.word(value.charCodeAt(i));
    return this;
  }
  private word(w: number): void {
    this.a = Math.imul(this.a ^ w, 0x01000193);
    this.b = Math.imul(this.b ^ (w + (this.a >>> 15)), 0x85ebca6b);
    this.b ^= this.b >>> 13;
  }
  get value(): number {
    return (this.a >>> 0) * 0x200000 + ((this.b >>> 0) & 0x1fffff);
  }
}

/** A surface's print: its kind, its size and transform, and points spread over its shape. */
export function surfacePrint(mesh: THREE.Mesh, kind: string): number {
  const p = mesh.geometry.getAttribute('position'),
    print = new Print().text(kind).add(p.count);
  print.add(mesh.geometry.index?.count ?? -1);
  for (const e of mesh.matrixWorld.elements) print.add(e);
  const step = Math.max(1, Math.floor(p.count / 64));
  for (let i = 0; i < p.count; i += step)
    print.add(p.getX(i)).add(p.getY(i)).add(p.getZ(i));
  if (mesh instanceof THREE.InstancedMesh) {
    print.add(mesh.count);
    const m = mesh.instanceMatrix.array;
    for (let i = 0; i < mesh.count * 16; i++) print.add(m[i]);
  }
  return print.value;
}
