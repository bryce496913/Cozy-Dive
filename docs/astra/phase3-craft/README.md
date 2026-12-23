# Astra A11 | Office, aquarium and shipwreck craftsmanship

![Desk, tank and treasure chest, then engine, crew cabin and deckhouse: before above, after below](before-after.jpg)

Many made things were a plain block standing in for the object. They are now built from the parts the real ones have, in the same places and at the same size.

## What changed

**Shipwreck**

- The hold's three brown boxes are a four-cylinder engine with its flywheel, manifold and gauges; a generator set; and two domed tanks. Each fills the solid that already stopped the swimmer.
- The engine room gains pumps, a switchboard and pipe runs. The crew's cabin has made-up bunks, a locker with its door ajar, a mess table with a mug on it and a fallen stool. Crates have battens, drums have hoops, and a ladder runs down the hatch.
- Outside there are portholes, a rubbing strake, riveted seams, hawse pipes, bulwark stays, lifebuoys and red and green sidelights. The winches have gears, rope and warping heads. The gap between each vent's pipe and cowl is closed.
- The bridge has an engine telegraph, a compass hood, dials, levers, chart drawers and a captain's seat.

**Office**

- On the desk: a keyboard with keys, a shaped mouse, a mug of coffee, an open notebook, bound books, a cup of pencils, a jointed lamp and monitor leads.
- On the walls and ceiling: door lever, hinges and closer, rocker switches, thermostat, sockets, air-conditioning louvres, light frames and a smoke alarm. The clock has a turned case.

**Aquarium**

- The tank has a hood with feeding flaps, a service lid, a lamp housing and vents, and slim trim round the glass.
- From inside, the glass has silicone in its corners and a frame at the waterline.
- The treasure chest's lid was one bent sheet, open at both ends. It now has staves, end boards, flat nailed straps and a hasp, and the case has boarded ends and handles.

There are no new textures or files to download. `reef-props.glb` grows by 1.3 kB.

## What stayed the same

| Requirement                  | Check                                                       | Result                               |
| ---------------------------- | ----------------------------------------------------------- | ------------------------------------ |
| Collision and swimming lanes | Fingerprint of every collider list, to 0.1 mm               | Identical in all three places        |
| Coral only outside the wreck | Fingerprint of all 102 growth meshes                        | Identical. New parts join afterwards |
| Miniature homes              | The 22 checked sightings ([habitats.json](habitats.json))   | All found. No unsafe positions       |
| Open gaps look open          | Test on the 0.7 m gap beneath the cabin's partitions        | Only the doorway posts cross it      |
| Chest animation              | Every mesh in the file but the chest's four, value by value | Identical, the moving hull included  |

The wreck's small fittings have no colliders of their own, as before. A swimmer can pass through the cabin's furniture, the pipes and the bridge telegraph.

## Measurements

| View             | Triangles before / after |     Calls | Median ms before / after |
| ---------------- | -----------------------: | --------: | ------------------------ |
| Office arrival   |          61,994 / 72,200 |   34 / 34 | 77.5 / 96                |
| Office desk      |          37,036 / 47,574 |   22 / 22 | 85.5 / 96.5              |
| Office desktop   |          61,532 / 72,070 |   28 / 28 | 91.5 / 101               |
| Office tank      |          58,048 / 68,274 |   25 / 25 | 537 / 529.5              |
| Office cabinet   |          58,334 / 68,872 |   28 / 28 | 252 / 263                |
| Office chair     |          53,580 / 64,118 |   21 / 21 | 85.5 / 89.5              |
| Office door      |          62,106 / 72,644 |   28 / 28 | 134.5 / 137              |
| Office hardware  |          44,354 / 62,848 |   21 / 22 | 85 / 101.5               |
| Office ceiling   |          61,996 / 72,202 |   35 / 35 | 81.5 / 91.5              |
| Tank arch        |        714,348 / 714,420 |   56 / 57 | 281 / 300.5              |
| Tank boat        |        675,929 / 676,001 |   54 / 55 | 399.5 / 398.5            |
| Tank chest       |        885,168 / 885,258 | 125 / 126 | 879.5 / 832              |
| Tank corner      |        361,652 / 361,724 |   28 / 29 | 70.5 / 79.5              |
| Tank statue      |        814,419 / 814,491 | 119 / 120 | 710.5 / 689.5            |
| Tank log         |        741,121 / 741,193 |   62 / 63 | 399.5 / 401              |
| Tank filter      |        534,560 / 534,632 |   43 / 44 | 114.5 / 106.5            |
| Wreck side       |        818,157 / 847,113 | 117 / 118 | 378.5 / 471.5            |
| Wreck foredeck   |        515,727 / 531,363 |   75 / 76 | 208.5 / 231.5            |
| Wreck bow        |    1,369,082 / 1,398,038 | 150 / 151 | 534 / 501.5              |
| Wreck deck       |        937,980 / 966,936 | 106 / 107 | 446.5 / 443              |
| Wreck winch      |        667,832 / 696,788 |   85 / 86 | 252 / 218.5              |
| Wreck house      |        660,384 / 689,340 |   75 / 76 | 322 / 280                |
| Wreck helm       |    1,390,939 / 1,419,895 | 157 / 158 | 436 / 442.5              |
| Wreck wheelhouse |    1,326,434 / 1,355,390 | 142 / 143 | 347.5 / 321.5            |
| Wreck stern      |        917,157 / 946,113 | 113 / 114 | 390.5 / 461.5            |
| Wreck hold       |        500,643 / 529,599 |   62 / 63 | 358.5 / 380.5            |
| Wreck engine     |        469,631 / 498,587 |   59 / 60 | 441 / 336.5              |
| Wreck tanks      |        360,772 / 389,728 |   56 / 57 | 501 / 414                |
| Wreck crew       |        717,981 / 746,937 |   60 / 61 | 364 / 309.5              |

- **Office:** no new meshes. One view (the door) crosses one more draw. About 10,000 more triangles, and 5% more time summed over the views.
- **Tank:** one more draw and about 80 triangles. Time is level (-2%).
- **Wreck:** one more draw and about 29,000 triangles. Time is level (-3%). A first version cost 12%, and up to 29% in the hold, because its material was drawn on both sides. It is now one-sided.

Single views vary by a quarter either way between runs, so read the sums rather than the rows. [Before](before.json) and [after](after.json) hold the first run of each.

These are Chromium with SwiftShader, which draws on the processor, two runs each way in alternation. They do not predict frame rates on a real GPU. Safari and real devices were not tested.

## Repeat

```bash
python validation/astra-craft.py OUTDIR           # needs the dev server running
python validation/astra.py OUTDIR --habitats
```

The chest is made by `tools/art/pass111/treasure_chest.mjs`. `graft_meshes.mjs` beside it then puts only the changed meshes into the library: writing the whole file again would shift every collider in it slightly, because its compression is lossy.
