# Pass 029D — Expanded Shipwreck and Interior Exploration

## Implemented structure

The freighter now measures **42.5 m long × 9.6 m beam**, up from 34.8 m × 8 m. The hull is
re-lofted from the shared `SHIP` layout rather than uniformly scaling the old mesh. Its existing
list, trim, burial, cavern, kelp shaft and sea-cave connection remain unchanged. The masthead is
16.1 m in the ship frame and remains below the cavern roof after the ship pose is applied.

The ship has five recognized dark interior zones:

1. two-level main cargo hold;
2. lower machinery/engine space;
3. upper crew corridor and compartment area;
4. bridge/deckhouse;
5. wheelhouse.

The machinery space contains a large engine bed, cylinder heads, generator, pumps, vertical tanks
and a control console. The crew level contains broken bulkheads with generous openings, paired
bunk frames, a locker and mess/utility table. The enlarged bridge retains its wheel, chart table
and locker. The wheelhouse adds a navigation console, lever pedestal, broken seat, open rear door,
internal vertical access and a damaged roof escape.

All structural geometry, collision, fish obstacles, darkness regions and wildlife positions use
the same ship-local layout and are transformed exactly once by `SHIP_POSE`.

## Routes

Automated player-collision traversal covers both directions for:

- kelp shaft/exterior → cargo hatch → upper hold → aft drop → lower hold baffles → starboard hull
  breach;
- main deck → bridge doorway → bridge → vertical opening → wheelhouse → roof overlook;
- upper hold → damaged crew corridor → machinery end → port service breach.

The partial tween deck is physically cut around the cargo hatch. Alternating lower baffles retain
a broad zig-zag route. The new port service breach is represented in both visible plating and
collision and provides the deeper interior's alternative exit.

## Wildlife and growth

Wildlife counts and species are unchanged. The two glassy-sweeper schools were redistributed into
larger safe volumes inside the expanded hold. Existing exterior loops were widened and recentered,
the barracuda column moved ahead of the longer bow, and hull groupers moved outboard. The
Queensland grouper retains its slow hold patrol. Fish habitat collision includes every transformed
maze, machinery and compartment obstacle.

The Pass 029C exterior growth population is unchanged. Deterministic attachment is reprojected to
the rebuilt surfaces. Clearance now protects the enlarged cargo hatch, both hull breaches, bridge
door and bridge-to-wheelhouse openings.

## Darkness and loading

Hold-darkness geometry is created before scene warm-up, transformed with `SHIP_POSE`, and fades as
the swimmer enters rather than switching off at the opening. The room-based automatic torch now
recognizes hold, machinery, crew, bridge and wheelhouse volumes.

Measured on the Node construction profiler in this cloud environment:

| Measurement                            |         Time |
| -------------------------------------- | -----------: |
| Ship hull                              |    732.16 ms |
| Decks                                  |     27.08 ms |
| Hold                                   |     50.14 ms |
| Superstructure                         |     53.25 ms |
| Fittings                               |     18.06 ms |
| Growth instances                       |     63.62 ms |
| Synchronous ship total                 |    945.65 ms |
| Staged ship total                      |    555.89 ms |
| Longest staged ship batch              |    370.60 ms |
| Complete wreck environment constructor | 17,876.41 ms |

The final number includes deterministic growth attachment, terrain and collision construction and
is CPU-only rather than browser loading time. It remains a significant pre-existing construction
bottleneck; this pass does not hide or weaken that result. The ship itself remains staged, but the
environment constructor needs a future cancellable/staged attachment pass before it can meet a
strict no-long-frame target.

## Validation

- Typecheck: passed.
- Lint and formatting: passed.
- Production build: passed (existing large-chunk warnings only).
- Focused shipwreck, actual player collision, marine-life, miniature, loading, lifecycle and
  passage regression suite: **93 passed**.
- Loading construction profile: passed; exact results above.

## Unfinished visual evidence

The cloud environment exposed no supported browser-control tool or HTTP preview portal. The local
server could run only after a sandbox network grant, but there was no approved browser surface for
the requested screenshot set. No visual inspection or screenshot acceptance is claimed. Port,
starboard, bow, stern, decks, hatch, both hold levels, engine room, crew corridor, bridge,
wheelhouse, breaches and exterior growth still require the manual playthrough and captures.

## Known limitations

- Complete environment construction remains expensive in the CPU profiler, as recorded above.
- The wheelhouse's roof escape is deliberately broken/open; it is not a working hatch or gameplay
  interaction.
- Interior fixtures share the wreck's muted steel treatment and are intentionally low-poly; final
  readability under target-device torch lighting is awaiting visual playtesting.
