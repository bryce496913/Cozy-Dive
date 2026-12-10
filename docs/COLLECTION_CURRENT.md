# Current collection and aquarium integration

The canonical beta roster: every field album entry as `src/collection/registry.ts` builds it on `main` after PRs #290–#298 (the ten shipwreck creatures and the remora riders, and the tank's five nudibranchs as aquarium residents). Fish sources follow low-poly migration Passes 017–018. Historical `V08_*` and `PASS_*` reports, including the [Pass 107 acceptance report](PASS_107_ACCEPTANCE_REPORT.md) and its [22-species inventory](PASS_107_COLLECTION_MATRIX.md), are snapshots of their passes and are not updated. Final acceptance and real MacBook Air testing are still pending; no release or version bump is implied.

## Registry and discovery

There is one creature collection: `src/collection/registry.ts`, rendered by `src/ui/album/Album.ts`. Field album and For your tank → Open the field album open the same owner. The separate catalog edits plants/corals, rocks and decorations; it has no second creature list or creature-action callbacks.

| Primary habitat |   Slots | Common | Uncommon |   Rare | Home residents | Can join the tank |
| --------------- | ------: | -----: | -------: | -----: | -------------: | ----------------: |
| Aquarium        |      17 |     14 |        0 |      3 |             14 |                10 |
| Outer Reef      |      31 |     20 |        7 |      4 |              0 |                31 |
| Kelp Forest     |      17 |     13 |        0 |      4 |              0 |                17 |
| Shipwreck       |      15 |      3 |        4 |      8 |              0 |                15 |
| Sea Cave        |      18 |     14 |        0 |      4 |              0 |                18 |
| Antarctic       |      32 |     24 |        0 |      8 |              0 |                32 |
| **Total**       | **130** | **88** |   **11** | **31** |         **14** |           **123** |

- **Slots** are album entries. They include the five coral identities and the Weddell seal pup, so they are not a count of distinct biological species. Secondary habitats ("also met in") do not add slots.
- **Home residents** live in the aquarium from the start and are discovered without a sighting: its six fish, the seahorse, the frogfish, the moray and, since #294, the tank's five nudibranchs (opalescent nudibranch, purple-edged chromodorid, blue-dotted dorid, orange aeolid and violet dorid). The nudibranchs and the seahorse and frogfish are already in the tank, so they have no tank action.
- **Can join the tank** counts entries with a tank reference (fish, animal or decoration). Every sighted entry can join once seen; a resident already there or a full tank never removes its sighting.
- Rarity comes from the registry's `RARITY` table; anything not listed is common. "Rare" covers both the rare miniatures (found by looking closely) and the rare large encounters (the Antarctic's whales and seals, toothfish and colossal squid, and the shipwreck's tiger shark, which passes once every few minutes).
- Spanish shawl, sea angel and giant isopod reuse their older IDs. Unknown journal IDs and supported older tank formats remain supported. Unavailable storage cannot persist new progress beyond the visit, and progress lives only in this browser (see the README).

## Canonical sources and intentional sharing

The registry describes model identity; wild owners continue to acquire their own assets/factories. Fish assets resolve through the existing AssetLoader: the 29 core swimming identities have independent generated models, shared by wild, card, tank and fallback contexts. The seahorse, frogfish and moray use parts of the mixed anchored-life library; the tank's nudibranchs use their own authored library (`nudibranchs`, nodes `Nudibranch_1`–`Nudibranch_5`), and album previews for home residents now load each entry's own asset. Fish cards use their canonical palette; visitor and rare cards use `acquireCollectionArt`, as does the tank; procedural art uses shared geometry factories. Corals resolve existing reef-library nodes. `AssetLoader` leases cloned hierarchy/skeleton state over reference-counted source resources; the rare libraries (including `wreckExtras`) stay lazy and use the same source nodes in wild/card/tank contexts.

The ten Pass 110 shipwreck creatures (plumose anemone, sunflower sea star, scorpionfish, tiger shark, batfish, broadclub cuttlefish, conger eel, peacock mantis shrimp, bluespotted ribbontail ray and remora) are one Blender-authored library, `wreck-extras.glb` (`tools/art/pass110/wreck_extras.py`), with a node per species and shape-key poses. The remora is also met riding the tiger shark and manta ray at the wreck and the whale shark, reef manta and great white in the outer waters; a rider seen there counts as a remora sighting.

**Cross-context consistency does not imply species-specific anatomy.** Every rare discovery and every Pass 110 creature has its own registered source node. The following non-core-fish species still share base forms:

| Shared source                     | Species/identities represented                                     |
| --------------------------------- | ------------------------------------------------------------------ |
| `eagleRay`                        | Spotted eagle ray and bat ray (dark tint)                          |
| `hammerhead`                      | Great and scalloped hammerhead                                     |
| `nurseShark`                      | Nurse shark and swell shark (smaller/tinted wild presentation)     |
| `harbourSeal`                     | Harbour seal and Weddell seal pup (grey tint and life-stage scale) |
| `crabBody()`                      | Kelp crab and rock crab                                            |
| `krillShape()`                    | Antarctic krill and smaller mysid                                  |
| Shared anemone/sea-star factories | Antarctic identities and existing kelp dressing                    |

The five coral cards and decoration placements resolve original reef-library representatives; the default composed reef uses benchmark/habitat colonies. These are category representatives, not identical per-colony meshes across contexts.

The moray collection assembly retains its existing extended-body/head positioning; source library parts are shared, but assembly/pose differs from the wild den rig. Procedural previews likewise compose a resting representation of the shared parts rather than running the full wild AI. Historical generic Spanish shawl/sea angel/isopod geometry paths are retained; registered current animals use their authored assets.

## Sizing, behavior and ownership

Pass 096's 28 large miniature definitions retain exactly 2× their prior display size, radius and half-height. The tank never shrinks them to resolve conflicts. Rare animals keep their authored small display sizes; card fitting is presentation only. Each tank animal's `halfHeight` and `radius` in `src/config/babies.ts` must enclose every animated pose (checked by `tests/collection-integration.test.ts`); the redesigned scorpionfish's taller dorsal sail raised its half-height to 0.11. Bottom/shelter animals use conservative local substrate movement and resting, pipefish/seadragons hover near vegetation, and sea angels drift in water. Exact roaming positions are not saved.

One preview renderer exists while the book is open; zero after close. Only current-spread/detail models are retained, two loads run concurrently, and at most four visible spinning cards render per frame. Late results are disposed after page changes or closure rather than attached to stale cards. Closing releases lights, renderer/context, observers and leases. Card/detail resolutions remain 200×140 and 520×360 at DPR 1. The paused world background stays static.

## Keeping this roster current

When an entry is added, moved or renamed, update these together in the same PR:

1. **The registry** (`src/collection/registry.ts`): its page slot in `PAGES` (order is stable; append rather than reorder), and `HOME` for a resident or `RARITY` for anything not common.
2. **Its sighting** (`src/discovery/sights.ts`) for a sighted entry, and its wild owner pushing that sighting.
3. **Its description** (`src/collection/descriptions.ts`) and, if needed, a hint (`src/collection/hints.ts`).
4. **Tank support**, if it can join: `src/config/babies.ts` (or the fish/item tables), with an envelope that encloses its poses.
5. **The pinned counts** in `tests/collection-registry.test.ts`, `tests/collection-acceptance.test.ts` and `tests/collection-integration.test.ts`.
6. **This document:** the summary table and the roster below. They were generated from the registry itself; regenerate them rather than editing counts by hand, for example with a throwaway Vitest file that prints `COLLECTION` grouped by `section`.

Then run `npm run build`, `npm run test`, `npm run typecheck` and `npm run lint`, and open the album in the browser to see the new card's model.

## Full roster

### Aquarium

|   # | Entry                                                         | Rarity | Found          | Tank   | Also met in |
| --: | ------------------------------------------------------------- | ------ | -------------- | ------ | ----------- |
|   1 | Blue-green chromis (`species:blue-green-chromis`)             | common | from the start | fish   | —           |
|   2 | Ocellaris clownfish (`species:ocellaris-clownfish`)           | common | from the start | fish   | —           |
|   3 | Royal gramma (`species:royal-gramma`)                         | common | from the start | fish   | —           |
|   4 | Yellow assessor (`species:yellow-assessor`)                   | common | from the start | fish   | —           |
|   5 | Firefish (`species:firefish-goby`)                            | common | from the start | fish   | —           |
|   6 | Pajama cardinalfish (`species:pajama-cardinalfish`)           | common | from the start | fish   | —           |
|   7 | Seahorse (`species:seahorse`)                                 | common | from the start | —      | —           |
|   8 | Frogfish (`species:frogfish`)                                 | common | from the start | —      | —           |
|   9 | Moray eel (`species:moray-eel`)                               | common | from the start | animal | Sea Cave    |
|  10 | Opalescent nudibranch (`species:opalescent-nudibranch`)       | common | from the start | —      | —           |
|  11 | Purple-edged chromodorid (`species:purple-edged-chromodorid`) | common | from the start | —      | —           |
|  12 | Blue-dotted dorid (`species:blue-dotted-dorid`)               | common | from the start | —      | —           |
|  13 | Orange aeolid (`species:orange-aeolid`)                       | common | from the start | —      | —           |
|  14 | Violet dorid (`species:violet-dorid`)                         | common | from the start | —      | —           |
|  15 | Pikachu nudibranch (`species:pikachu-nudibranch`)             | rare   | by sighting    | animal | —           |
|  16 | Leaf sheep (`species:leaf-sheep`)                             | rare   | by sighting    | animal | —           |
|  17 | Candy crab (`species:candy-crab`)                             | rare   | by sighting    | animal | —           |

### Outer Reef

|   # | Entry                                                       | Rarity   | Found       | Tank       | Also met in                   |
| --: | ----------------------------------------------------------- | -------- | ----------- | ---------- | ----------------------------- |
|   1 | Branching coral (`coral:branching`)                         | common   | by sighting | decoration | Aquarium, Shipwreck           |
|   2 | Boulder coral (`coral:boulder`)                             | common   | by sighting | decoration | Aquarium, Shipwreck, Sea Cave |
|   3 | Plate coral (`coral:plate`)                                 | common   | by sighting | decoration | Aquarium, Shipwreck           |
|   4 | Soft coral (`coral:soft`)                                   | common   | by sighting | decoration | Aquarium                      |
|   5 | Sea fan (`coral:sea-fan`)                                   | common   | by sighting | decoration | Aquarium, Shipwreck           |
|   6 | Christmas tree worms (`species:christmas-tree-worm`)        | common   | by sighting | animal     | —                             |
|   7 | Blue tang (`species:blue-tang`)                             | common   | by sighting | fish       | —                             |
|   8 | Threadfin butterflyfish (`species:threadfin-butterflyfish`) | common   | by sighting | fish       | —                             |
|   9 | Moorish idol (`species:moorish-idol`)                       | common   | by sighting | fish       | —                             |
|  10 | Longfin bannerfish (`species:longfin-bannerfish`)           | common   | by sighting | fish       | —                             |
|  11 | Cleaner wrasse (`species:cleaner-wrasse`)                   | common   | by sighting | fish       | —                             |
|  12 | Guineafowl pufferfish (`species:pufferfish`)                | common   | by sighting | animal     | —                             |
|  13 | Bumphead parrotfish (`species:parrotfish`)                  | common   | by sighting | fish       | —                             |
|  14 | Humphead wrasse (`species:humphead-wrasse`)                 | common   | by sighting | fish       | —                             |
|  15 | Bigeye trevally (`species:bigeye-trevally`)                 | common   | by sighting | fish       | —                             |
|  16 | Great barracuda (`species:great-barracuda`)                 | common   | by sighting | fish       | —                             |
|  17 | Day octopus (`species:octopus`)                             | common   | by sighting | animal     | Sea Cave                      |
|  18 | Green sea turtle (`species:green-sea-turtle`)               | common   | by sighting | animal     | Shipwreck                     |
|  19 | Blacktip reef shark (`species:blacktip-reef-shark`)         | common   | by sighting | animal     | Shipwreck                     |
|  20 | Spotted eagle ray (`species:spotted-eagle-ray`)             | common   | by sighting | animal     | Shipwreck                     |
|  21 | Reef manta ray (`species:manta-ray`)                        | uncommon | by sighting | animal     | Shipwreck                     |
|  22 | Great hammerhead (`species:great-hammerhead`)               | uncommon | by sighting | animal     | —                             |
|  23 | Scalloped hammerhead (`species:scalloped-hammerhead`)       | uncommon | by sighting | animal     | —                             |
|  24 | Whale shark (`species:whale-shark`)                         | uncommon | by sighting | animal     | —                             |
|  25 | Humpback whale (`species:humpback-whale`)                   | uncommon | by sighting | animal     | —                             |
|  26 | Ocean sunfish (`species:ocean-sunfish`)                     | uncommon | by sighting | animal     | —                             |
|  27 | Great white shark (`species:great-white-shark`)             | uncommon | by sighting | animal     | —                             |
|  28 | Harlequin shrimp (`species:harlequin-shrimp`)               | rare     | by sighting | animal     | —                             |
|  29 | Ornate ghost pipefish (`species:ornate-ghost-pipefish`)     | rare     | by sighting | animal     | —                             |
|  30 | Hairy frogfish (`species:hairy-frogfish`)                   | rare     | by sighting | animal     | —                             |
|  31 | Mimic octopus (`species:mimic-octopus`)                     | rare     | by sighting | animal     | —                             |

### Kelp Forest

|   # | Entry                                                         | Rarity | Found       | Tank   | Also met in |
| --: | ------------------------------------------------------------- | ------ | ----------- | ------ | ----------- |
|   1 | Garibaldi (`species:garibaldi`)                               | common | by sighting | fish   | —           |
|   2 | Blacksmith (`species:blacksmith`)                             | common | by sighting | fish   | —           |
|   3 | Señorita (`species:senorita`)                                 | common | by sighting | fish   | —           |
|   4 | Kelp bass (`species:kelp-bass`)                               | common | by sighting | fish   | —           |
|   5 | California sheephead (`species:california-sheephead`)         | common | by sighting | fish   | —           |
|   6 | Giant sea bass (`species:giant-sea-bass`)                     | common | by sighting | fish   | —           |
|   7 | Spanish shawl nudibranch (`species:spanish-shawl`)            | rare   | by sighting | animal | —           |
|   8 | Kelp crab (`species:kelp-crab`)                               | common | by sighting | animal | —           |
|   9 | Leopard shark (`species:leopard-shark`)                       | common | by sighting | animal | —           |
|  10 | Bat ray (`species:bat-ray`)                                   | common | by sighting | animal | —           |
|  11 | Sea otter (`species:sea-otter`)                               | common | by sighting | animal | —           |
|  12 | Harbour seal (`species:harbour-seal`)                         | common | by sighting | animal | —           |
|  13 | California sea lion (`species:california-sea-lion`)           | common | by sighting | animal | —           |
|  14 | Western gull (`species:western-gull`)                         | common | by sighting | animal | —           |
|  15 | Weedy seadragon (`species:weedy-seadragon`)                   | rare   | by sighting | animal | —           |
|  16 | Sarcastic fringehead (`species:sarcastic-fringehead`)         | rare   | by sighting | animal | —           |
|  17 | East Pacific red octopus (`species:east-pacific-red-octopus`) | rare   | by sighting | animal | —           |

### Shipwreck

|   # | Entry                                                             | Rarity   | Found       | Tank   | Also met in |
| --: | ----------------------------------------------------------------- | -------- | ----------- | ------ | ----------- |
|   1 | Queensland grouper (`species:queensland-grouper`)                 | common   | by sighting | fish   | —           |
|   2 | Skeleton shrimp (`species:skeleton-shrimp`)                       | rare     | by sighting | animal | —           |
|   3 | Juvenile wolf eel (`species:juvenile-wolf-eel`)                   | rare     | by sighting | animal | —           |
|   4 | Decorator crab (`species:decorator-crab`)                         | rare     | by sighting | animal | —           |
|   5 | Painted greenling (`species:painted-greenling`)                   | rare     | by sighting | animal | —           |
|   6 | Plumose anemone (`species:plumose-anemone`)                       | common   | by sighting | animal | —           |
|   7 | Sunflower sea star (`species:sunflower-sea-star`)                 | common   | by sighting | animal | —           |
|   8 | Scorpionfish (`species:scorpionfish`)                             | uncommon | by sighting | animal | —           |
|   9 | Tiger shark (`species:tiger-shark`)                               | rare     | by sighting | animal | —           |
|  10 | Batfish (`species:batfish`)                                       | uncommon | by sighting | animal | —           |
|  11 | Broadclub cuttlefish (`species:broadclub-cuttlefish`)             | uncommon | by sighting | animal | —           |
|  12 | Conger eel (`species:conger-eel`)                                 | uncommon | by sighting | animal | —           |
|  13 | Peacock mantis shrimp (`species:peacock-mantis-shrimp`)           | rare     | by sighting | animal | —           |
|  14 | Bluespotted ribbontail ray (`species:bluespotted-ribbontail-ray`) | rare     | by sighting | animal | —           |
|  15 | Remora (`species:remora`)                                         | rare     | by sighting | animal | Outer Reef  |

### Sea Cave

|   # | Entry                                                 | Rarity | Found       | Tank   | Also met in                                |
| --: | ----------------------------------------------------- | ------ | ----------- | ------ | ------------------------------------------ |
|   1 | Encrusting sponges (`species:encrusting-sponge`)      | common | by sighting | animal | —                                          |
|   2 | Tube sponges (`species:tube-sponge`)                  | common | by sighting | animal | Aquarium, Outer Reef, Shipwreck, Antarctic |
|   3 | Sea squirts (`species:sea-squirt`)                    | common | by sighting | animal | —                                          |
|   4 | Mysids (`species:mysid`)                              | common | by sighting | animal | —                                          |
|   5 | Cleaner shrimp (`species:cleaner-shrimp`)             | common | by sighting | animal | —                                          |
|   6 | Spiny lobster (`species:spiny-lobster`)               | common | by sighting | animal | —                                          |
|   7 | Rock crab (`species:rock-crab`)                       | common | by sighting | animal | —                                          |
|   8 | Glassy sweeper (`species:glassy-sweeper`)             | common | by sighting | fish   | Shipwreck                                  |
|   9 | Soldierfish (`species:soldierfish`)                   | common | by sighting | fish   | —                                          |
|  10 | Flashlight fish (`species:flashlight-fish`)           | common | by sighting | fish   | —                                          |
|  11 | Lionfish (`species:lionfish`)                         | common | by sighting | animal | —                                          |
|  12 | Whitetip reef shark (`species:whitetip-reef-shark`)   | common | by sighting | animal | Shipwreck                                  |
|  13 | Swell shark (`species:swell-shark`)                   | common | by sighting | animal | —                                          |
|  14 | Nurse shark (`species:nurse-shark`)                   | common | by sighting | animal | —                                          |
|  15 | Stargazer fish (`species:stargazer`)                  | rare   | by sighting | animal | —                                          |
|  16 | Psychedelic frogfish (`species:psychedelic-frogfish`) | rare   | by sighting | animal | —                                          |
|  17 | Banded coral shrimp (`species:banded-coral-shrimp`)   | rare   | by sighting | animal | —                                          |
|  18 | Wonderpus octopus (`species:wonderpus`)               | rare   | by sighting | animal | —                                          |

### Antarctic

|   # | Entry                                                 | Rarity | Found       | Tank   | Also met in |
| --: | ----------------------------------------------------- | ------ | ----------- | ------ | ----------- |
|   1 | Sea angels (`species:sea-angel`)                      | rare   | by sighting | animal | —           |
|   2 | Sea butterfly (`species:sea-butterfly`)               | common | by sighting | animal | —           |
|   3 | Comb jelly (`species:comb-jelly`)                     | common | by sighting | animal | —           |
|   4 | Antarctic jellyfish (`species:antarctic-jellyfish`)   | common | by sighting | animal | —           |
|   5 | Salp chain (`species:salp`)                           | common | by sighting | animal | —           |
|   6 | Antarctic krill (`species:antarctic-krill`)           | common | by sighting | animal | —           |
|   7 | Glass sponge (`species:glass-sponge`)                 | common | by sighting | animal | —           |
|   8 | Antarctic soft coral (`species:antarctic-soft-coral`) | common | by sighting | animal | —           |
|   9 | Antarctic anemone (`species:antarctic-anemone`)       | common | by sighting | animal | —           |
|  10 | Sea pen (`species:sea-pen`)                           | common | by sighting | animal | —           |
|  11 | Feather star (`species:feather-star`)                 | common | by sighting | animal | —           |
|  12 | Antarctic sea star (`species:antarctic-sea-star`)     | common | by sighting | animal | —           |
|  13 | Brittle star (`species:brittle-star`)                 | common | by sighting | animal | —           |
|  14 | Antarctic sea urchin (`species:antarctic-sea-urchin`) | common | by sighting | animal | —           |
|  15 | Sea cucumber (`species:sea-cucumber`)                 | common | by sighting | animal | —           |
|  16 | Antarctic scallop (`species:antarctic-scallop`)       | common | by sighting | animal | —           |
|  17 | Giant isopod (`species:giant-isopod`)                 | rare   | by sighting | animal | —           |
|  18 | Giant sea spider (`species:giant-sea-spider`)         | common | by sighting | animal | —           |
|  19 | Ribbon worm (`species:ribbon-worm`)                   | common | by sighting | animal | —           |
|  20 | Antarctic silverfish (`species:antarctic-silverfish`) | common | by sighting | fish   | —           |
|  21 | Icefish (`species:blackfin-icefish`)                  | common | by sighting | fish   | —           |
|  22 | Bald notothen (`species:bald-notothen`)               | common | by sighting | fish   | —           |
|  23 | Antarctic toothfish (`species:antarctic-toothfish`)   | rare   | by sighting | fish   | —           |
|  24 | Colossal squid (`species:colossal-squid`)             | rare   | by sighting | animal | —           |
|  25 | Emperor penguin (`species:emperor-penguin`)           | common | by sighting | animal | —           |
|  26 | Adélie penguin (`species:adelie-penguin`)             | common | by sighting | animal | —           |
|  27 | Weddell seal (`species:weddell-seal`)                 | common | by sighting | animal | —           |
|  28 | Weddell seal pup (`species:weddell-seal-pup`)         | common | by sighting | animal | —           |
|  29 | Leopard seal (`species:leopard-seal`)                 | rare   | by sighting | animal | —           |
|  30 | Killer whale (`species:killer-whale`)                 | rare   | by sighting | animal | —           |
|  31 | Minke whale (`species:minke-whale`)                   | rare   | by sighting | animal | —           |
|  32 | Antarctic nudibranch (`species:tritoniella-belli`)    | rare   | by sighting | animal | —           |

## Status and follow-up

See [Pass 108 results and remaining issues](PASS_108_INTEGRATION_CLEANUP.md) and the [MacBook Air checklist](PASS_107_MACBOOK_AIR_CHECKLIST.md). Linux Chromium SwiftShader evidence is not Apple GPU, Safari, Retina, thermal or sustained frame-rate validation. Core fish replacement is documented in [Pass 017](low-poly/PASS_017_VALIDATION.md). Other species replacements, increased preview resolution and broad code splitting remain separate work.
