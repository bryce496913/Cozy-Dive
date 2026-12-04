# Pass 029C — Shipwreck Coral Colonization and Exterior Marine Growth

## Baseline

The Pass 029B wreck already carried ten instanced growth layers distributed around 30 shared
settlement sites. It had 995 planned instances, including encrusting mats and sponges, barrel
sponges, soft and black coral, sea fans, wire and plate coral, feather stars, and hydroids. The
shared Pass 027C attachment pipeline projected these roots back onto visible wreck geometry and
registered their occupancy.

Coverage was strongest along the main hull and deck edges. The wheelhouse roof and some spaces
between the established patches remained comparatively bare, and there was no dedicated
hard-substrate algae layer.

## Updated composition

Pass 029C retains the existing ship model, materials, rooms, lighting, wildlife, and biome bounds.
It expands the exterior plan to 48 deterministic settlement sites and 1,392 planned instances in
eleven instanced layers:

| Exterior layer     |  Before |     After |
| ------------------ | ------: | --------: |
| Encrusting mats    |     170 |       240 |
| Encrusting sponges |     220 |       285 |
| Barrel sponges     |      55 |        70 |
| Soft corals        |     150 |       195 |
| Sea fans           |      75 |        90 |
| Black coral        |      45 |        55 |
| Wire coral         |      50 |        60 |
| Plate coral        |      60 |        82 |
| Feather stars      |      50 |        65 |
| Hydroids           |     120 |       155 |
| Attached algae     |       0 |        95 |
| **Total**          | **995** | **1,392** |

The added algae uses the approved bushy-algae library form with muted olive, sage, and green-brown
palettes. It is rooted only on exterior hard substrate and complements rather than replaces the
coral layers.

## Regional coverage

The shared sites span the complete length of the vessel and are divided between port hull,
starboard hull, and deck regions. All growth kinds mix around these common sites, producing
communities rather than evenly spaced decoration. Loose candidates provide smaller colonies
between dense patches.

- Hull sites cover both sides, including low plating, the rail band, bow, and stern transitions.
- Main-deck sites retain exposed rust between mixed sponge, coral, hydroid, and algae gardens.
- Boat-deck candidates are projected onto the deckhouse roof while avoiding wheelhouse and funnel
  footprints.
- A new explicit wheelhouse-roof region places compact colonies on its open top without covering
  windows or changing the bridge silhouette.
- Vertical hull growth retains outward/upward bias: mats lie close to plate, shelves project from
  it, fans stand across the current, and branching forms retain an upward component.

The estimated suitable-surface visual coverage at gameplay distance is 65–75% on the hull,
55–65% on primary decks, and 45–55% on upper structures. These are composition estimates for the
playtest, not pixel-derived measurements.

## Attachment and clearance

No separate placement engine was introduced. Every layer is passed through `attachWreckGrowth`,
the shared visible-surface query, final-footprint validation, multi-support rules, occupancy index,
and lifecycle used by the other environments. Instancing and shared materials remain intact.

Candidate generation protects full margins around:

- the cargo hatch and its approach;
- the starboard hull breach;
- the deckhouse/bridge doorway;
- deck machinery and the forecastle break.

Focused regression checks inspect every authored growth root and verify that none occupies the
hatch, bridge-door, or breach exclusion. Existing miniature tests continue to validate the
skeleton shrimp, juvenile wolf eel, decorator crab, and painted greenling habitats and their
motion envelopes.

## Interior exclusion

Growth roots are generated only on exterior hull sides and exterior deck/roof surfaces. Hull roots
sit on the visible plated surface; deck roots use the main deck, boat deck, or wheelhouse roof.
No interior room, hold floor, bulkhead, or maze surface is classified as a growth region. The dark
interior volumes, automatic torch, contained hold fish, and exterior-to-interior contrast are
unchanged.

## Performance

The pass adds one instanced draw layer and increases planned instance capacity by 397. Geometry and
materials remain shared per kind, placement remains deterministic and construction-time only, and
there is no new per-frame validation. The existing attachment and disposal ownership is preserved.

Per the requested lightweight handoff, the full hardware benchmark and production browser capture
were not run. The final construction time, draw-call count, visible triangles, and frame timing
should be recorded during the user’s target-machine playthrough.

## Validation

- TypeScript typecheck: passed.
- Focused shipwreck growth, attachment, entry, miniature-habitat, and environment tests: 30 passed.
- Full suite, production build, long benchmark, and screenshot capture: intentionally skipped for
  this playtest handoff.

## Visual evidence

No new screenshots were generated in this lightweight pass. The requested playthrough should
inspect full port/starboard profiles, bow, stern, decks and roofs, all three entries, close hull
attachment, and the coral-free interior.

## Known limitations

- Coverage percentages are visual estimates until captured and measured on the target renderer.
- The attached-algae form is currently static on the wreck; it uses the approved vegetation
  geometry but does not add a new wreck-specific animation shader.
- Thin railings remain intentionally lightly colonized because large instances cannot satisfy the
  existing support and clearance rules there.
