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
  /** Pass 027A: one tone (0 deep .. 100 growth tip) per triangle, coloured by a palette at runtime. */
  readonly t?: readonly number[];
  readonly p?: readonly number[];
  /** Pass 027B: one tone (0 deep .. 100 sunlit) per vertex, coloured by a palette at runtime. */
  readonly vt?: readonly number[];
}
