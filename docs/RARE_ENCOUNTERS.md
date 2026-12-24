# Rare encounters

Who you meet out in the wild is drawn when you swim in, not brought by a clock.

## How it works

Each time the swimmer enters the outer reef, the kelp forest, the shipwreck or the water under the ice (from any side), `VisitRoll` (`src/creatures/visitRoll.ts`) draws a new visit:

1. **Its luck.** Quiet (35% of visits), usual (40%) or lively (25%). It holds for the whole visit and every animal in the area shares it.
2. **Who comes.** Each animal is drawn on its own, with the chances below. One that was not drawn does not come, however long you wait.
3. **When.** Those who come do so at a random moment, half of them in the first quarter of their time range.

An animal that leaves may come back once more in the same visit, at half its chance. Leaving the area and swimming in again is a new visit. Nothing is shown, counted, timed or stored: there is no luck meter, and nothing to lose.

The odds are all in one table, `src/config/encounters.ts`.

## The animals that come and go

| Area              | Animal                | Quiet visit | Usual visit | Lively visit |
| ----------------- | --------------------- | ----------: | ----------: | -----------: |
| **Outer reef**    | Reef manta ray        |         13% |         50% |          88% |
|                   | Scalloped hammerheads |         10% |         40% |          78% |
|                   | Great barracuda       |         10% |         40% |          78% |
|                   | Bigeye trevally       |         10% |         40% |          78% |
|                   | Whale shark           |          8% |         35% |          73% |
|                   | Great hammerhead      |          8% |         35% |          73% |
|                   | Humpback whale        |          7% |         30% |          66% |
|                   | Great white shark     |          4% |         20% |          49% |
|                   | Ocean sunfish         |          3% |         15% |          39% |
| **Kelp forest**   | Western gull          |         13% |         50% |          88% |
|                   | Giant sea bass        |         10% |         40% |          78% |
| **Shipwreck**     | Bottlenose dolphins   |         13% |         50% |          88% |
|                   | Tiger shark           |          7% |         30% |          66% |
| **Under the ice** | Leopard seal          |         10% |         40% |          78% |
|                   | Antarctic toothfish   |         10% |         40% |          78% |
|                   | Minke whale           |          8% |         35% |          73% |
|                   | Killer whale          |          7% |         30% |          66% |
|                   | Colossal squid        |          6% |         25% |          58% |

- **Outer reef.** The manta, whale shark, hammerheads and humpback arrive while the swimmer is near the reef's edge, then stay for the visit. On the same visits, the first four also circle outside the side glass from the start; on other visits they are nowhere to be seen. A remora may ride the manta, the whale shark or the great white.
- **Shipwreck.** A remora may ride the tiger shark. Its lap starts at the point farthest from the swimmer and ends out of their sight. (A manta ray that always lives here has its own remora.)
- **Under the ice.** They come one at a time, with a short rest between.

## The rare miniatures

These do not come and go. Each always lives in its own home, and is rare because it is small and well hidden.

| Area          | Rare miniatures                                                                                                          |
| ------------- | ------------------------------------------------------------------------------------------------------------------------ |
| Aquarium      | Pikachu nudibranch, leaf sheep, candy crab                                                                               |
| Outer reef    | Harlequin shrimp, ornate ghost pipefish, hairy frogfish, mimic octopus                                                   |
| Kelp forest   | Spanish shawl nudibranch, weedy seadragon, sarcastic fringehead, East Pacific red octopus                                |
| Shipwreck     | Skeleton shrimp, juvenile wolf eel, decorator crab, painted greenling, peacock mantis shrimp, bluespotted ribbontail ray |
| Sea cave      | Stargazer, psychedelic frogfish, banded coral shrimp, wonderpus                                                          |
| Under the ice | Sea angel, giant isopod, Tritoniella belli                                                                               |

The sea cave and the aquarium have only these: nothing there comes and goes at random.

## Checking it

`tests/visit-roll.test.ts` covers the shares, the odds, the timing, and that an animal not drawn stays away for an hour. `validation/wall-visitors.mjs` plays the outer reef in a browser: a visit nobody was drawn for, then one everyone was.
