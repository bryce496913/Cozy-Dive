# Pass 027D.2 — Coral Density, Living Reef and Environmental Abundance

**Status: B — partially complete, awaiting the owner's play-through.**

The owner asked for no tour or test run in this pass: they will judge it by playing. The
implementation is in place for the aquarium, outer reef, shipwreck, sea cave and Antarctic. Only
the aquarium was measured (in Node). The other worlds' counts, the in-game visuals and performance
are **not measured yet**. No human visual approval is claimed.

## What was built

- **`src/environment/shared/CoralGardens.ts`**: composed coral gardens on the shared attachment
  system.
  - **Gardens.** A garden is a local community: a dominant family with supporting ones, and a
    regional tone (warm, cool or natural). The tone picks each family's palettes by hue, with
    occasional accents.
  - **Size mix.** 15% large (1.45× span), 45% medium and 40% small (0.62×). Each colony retries
    at 0.82× and 0.66× before being skipped.
  - **Candidate sites.** Roots are sampled from the actual visible up-facing triangles
    (area-weighted, deterministic, within 60° of up). Every candidate goes through `placeAsset`
    with its real measured shape at its final scale: footprint support, body penetration and
    narrow-phase occupancy against every earlier colony, plant and protected habitat. Nothing is
    relaxed.
  - **Small stone foundations.** These are library pebbles and rounded stones, low (0.42–0.62×
    flattened) and about 55% buried. A stone is laid only where:
    - its whole rim rests on open sediment;
    - it is off existing rock;
    - it is clear of the occupancy (habitats and colonies);
    - it is clear of keep-out routes.

    Only then is it registered as a visible support, so coral can spread across the sand without
    growing from bare sediment.

  - **Rendering.** Each garden is merged into one mesh per tier (near and far) under a
    `THREE.LOD`, with one shared coral material, plus one merged mesh for its stones. Positions
    are identical in both tiers, so a quality or LOD change never re-randomises the layout. Only
    rigid families are composed (soft corals and fans keep their own animated systems).
  - **Layout helpers.** `formationGardens` makes one garden per formation. `areaGardens` buckets
    the up-facing rock into cells, which works for one merged mesh or many rocks.

- **`src/environment/shared/GardenConfig.ts`**: all per-world tuning in one place:
  - span;
  - density per m² of growing surface;
  - per-garden cap;
  - reach onto the sand;
  - foundations;
  - family mixes and tones;
  - LOD distance;
  - keep-outs.

## Per world

| World       | How                                                                                                                                                                                      | Keep-outs                                                                                                                          |
| ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| Aquarium    | One garden per habitat formation (7), after the formations' own colonies and before the plants, so plants yield to the new coral                                                         | Ornament anchors (chest, filter) 1.1 m; the hidden passage's crevice; the existing anemone, moray den, seahorse and frogfish zones |
| Outer reef  | Gardens per 9 m cell of rock top, after the reef's own growth, in the same query and occupancy                                                                                           | Tunnel mouth; octopus den and creeping ground; kelp cleft                                                                          |
| Shipwreck   | Gardens per 10 m cell of the cavern's rock and walls (ledges), plus foundations on the seabed. The hull keeps its existing ~950 attached growth pieces                                   | A 3 m band along the hull's whole length (sides, openings, the swim around it); the shaft                                          |
| Sea cave    | Localised sponge-only gardens per 6 m cell of the boulders (no tropical hard coral)                                                                                                      | Existing occupancy                                                                                                                 |
| Antarctic   | Its own cold-water organisms ×1.6: sponges, soft corals, anemones and feather stars (sea stars unchanged). Every piece still goes through `attachIceGrowth`, and the ice lanes stay open | Existing lanes and attachment                                                                                                      |
| Kelp forest | Unchanged (its identity preserved)                                                                                                                                                       | —                                                                                                                                  |

## Measured (Node, shipped habitat GLB, flat stand-in sand)

|                                    | Count             |
| ---------------------------------- | ----------------- |
| Existing aquarium section colonies | 155               |
| New garden colonies                | 127 (≈1.8× total) |
| Stone foundations                  | 49                |
| Garden sizes                       | 7–29 colonies     |
| Placement time                     | ~1.0 s            |

Families per garden follow their mixes, for example: branching 12, cauliflower 4, plate 4.

Rejections are spread across slope, substrate, footprint support, occupancy and penetration. No
rule was relaxed to raise counts.

## Known limitations / pending

- **Not measured yet:** outer reef, wreck, cave and Antarctic counts; in-game captures;
  performance (draw calls, triangles, build time); navigation sweeps. There are no new automated
  tests yet.
- **Antarctic counts:** existing tests that assert the Antarctic garden's instance counts may
  need updating to the ×1.6 counts.
- **Aquarium editing:** user-placed aquarium decorations are not yet a keep-out source. Default
  gardens avoid the ornaments and the passage only.
- **Outer reef keep-outs:** these are approximate circles. The cleaning station and the
  pufferfish sit on existing colonies, which are already occupants.
- **Soft corals and fans** are not composed into the new gardens (their sway needs the plant
  shader). Gardens are rigid families only.
- **D-04** (West Massif crumple) from Pass 027D is unchanged.
