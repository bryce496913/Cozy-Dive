/**
 * A compact authored mesh: unique positions in millimetres (`v`), triangles as indices (`f`), and
 * either one palette index per triangle (`c`: flat facets) or one per vertex (`vc`: smooth
 * gradients, Pass 022c) into linear RGB colours (`p`).
 */
export interface CompactMesh {
  readonly v: readonly number[];
  readonly f: readonly number[];
  readonly c?: readonly number[];
  readonly vc?: readonly number[];
  readonly p: readonly number[];
}
