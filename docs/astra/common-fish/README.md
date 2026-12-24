# Common fish polish

The 29 common fish already had their own silhouettes, but their colours were painted facet by facet. Shading on backs and bellies ended in square blocks, seven species shared the same chequered bars, and the blue tang's palette mark was four squares. This pass redraws the markings and leaves the fish themselves alone.

![Before and after](before-after.jpg)
![At home](at-home.jpg)

## What changed

- **Shading:** the dark back and pale belly follow the body's own rows, so each is one clean line from nose to tail.
- **Markings are drawn, not blocked in.** Each has an outline of its own, so bars can lean, taper and curve.
  - Blue tang: the dark palette shape around a blue island, with yellow running into the tail.
  - Clownfish: leaning white bands with slim black edges; the middle one swells forward.
  - Butterflyfish: fine diagonal lines, a slanted eye band and yellow rear. It loses its black back and black tail.
  - Moorish idol and bannerfish: slanted bars, and a yellow saddle on the idol's snout.
  - Royal gramma and sheephead: slanted colour changes. The sheephead's tail is now black and its white is on the chin.
- **The look-alikes now differ:** pale patches on the kelp bass, rows of round spots on the giant sea bass, broken mottles on the Queensland grouper, short slanting bars on the barracuda, wedges on the icefish, small blotches on the notothen, broad clouds on the toothfish.
- **Parrotfish:** the loose box on its forehead is gone. The forehead now swells out of the body, and the beak is blunt and closed.
- **Firefish and parrotfish eyes** are round; they were diamonds split down the middle.
- **Small things:** a gill line on plain fish, matching tips on forked tails, and rounded lips where blunt snouts ended in a flat disc.

Sizes, swimming, routes, schools and album entries are unchanged. Body and fin shapes are too, apart from the lips, the parrotfish's head and the firefish's rebuilt surface.

## Triangles, near / distant

| Fish                    |    Before |     After |
| ----------------------- | --------: | --------: |
| Blue green chromis      | 472 / 236 | 538 / 268 |
| Pajama cardinalfish     | 764 / 272 | 700 / 308 |
| Royal gramma            | 520 / 276 | 588 / 312 |
| Yellow assessor         | 496 / 260 | 542 / 260 |
| Firefish goby           | 288 / 204 | 440 / 304 |
| Ocellaris clownfish     | 792 / 460 | 822 / 392 |
| Garibaldi               | 484 / 248 | 558 / 280 |
| Kelp bass               | 560 / 292 | 676 / 326 |
| Blacksmith              | 472 / 236 | 591 / 268 |
| Señorita                | 520 / 276 | 570 / 282 |
| Glassy sweeper          | 476 / 240 | 578 / 272 |
| Soldierfish             | 484 / 304 | 572 / 368 |
| Blue tang               | 532 / 272 | 720 / 384 |
| Threadfin butterflyfish | 572 / 312 | 773 / 344 |
| Moorish idol            | 568 / 300 | 663 / 352 |
| Longfin bannerfish      | 572 / 304 | 704 / 404 |
| Parrotfish              | 358 / 314 | 524 / 424 |
| Bigeye trevally         | 476 / 240 | 622 / 322 |
| Humphead wrasse         | 520 / 276 | 763 / 284 |
| Flashlight fish         | 500 / 256 | 532 / 290 |
| Antarctic silverfish    | 476 / 296 | 544 / 328 |
| Great barracuda         | 572 / 304 | 714 / 405 |
| Blackfin icefish        | 568 / 300 | 634 / 342 |
| Bald notothen           | 592 / 324 | 699 / 332 |
| Antarctic toothfish     | 556 / 288 | 678 / 328 |
| Giant sea bass          | 604 / 336 | 804 / 444 |
| Queensland grouper      | 592 / 324 | 780 / 394 |
| California sheephead    | 484 / 240 | 568 / 288 |
| Cleaner wrasse          | 496 / 316 | 496 / 316 |

The most detailed is 822, inside the 900 limit the tests hold. Fifteen are above the 150–600 the art direction suggests for common fish (three were before), because outlines cost triangles.

## How it works

`src/fish/lowPoly/markings.ts` lists every species' marks as outlines in the side view. Large regions are cut into the body's panels; small marks are laid just above the skin. Marks are never stacked: stacked layers broke through each other when the tail swung, so a test forbids it. Very fine marks are left off the distant model.

The parrotfish and firefish are drawn in `tools/art/lowpoly/fish_anchored.py`.

## Checks

Chromium with software rendering (SwiftShader), so this says nothing about real frame rates on a device.

| View          | Draw calls before / after | Triangles before / after |
| ------------- | ------------------------: | -----------------------: |
| Outer reef    |                 123 / 123 |        808,692 / 827,509 |
| Under the ice |                 115 / 115 |    1,478,865 / 1,484,521 |
| Kelp forest   |                   52 / 52 |    1,219,217 / 1,224,277 |
| Sea cave      |                   79 / 79 |        881,493 / 886,601 |
| Shipwreck     |                 130 / 130 |    1,274,632 / 1,287,134 |
| Aquarium      |                 170 / 170 |    1,012,200 / 1,013,568 |

- **Readability:** all 64 cases pass.
- **At home:** every world was watched for 300 seconds of its own time against [the creature baseline](../creature-baseline/README.md). Extra animal triangles are the only difference.
- **Album:** all 29 cards are filled and unclipped, still and turning.
