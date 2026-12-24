import { ENCOUNTERS } from '../config/encounters';
import type { AlbumSection, CollectionEntry } from './registry';

/**
 * Gentle discovery hints for empty card spaces: where to look and how, never the creature's
 * name. A hint comes from what the creature does (a few kinds have their own) and where it lives,
 * so every empty space has one, and the same space always gives the same hint.
 */
const PLACE: Readonly<Record<AlbumSection, string>> = {
  aquarium: 'in your own aquarium',
  'outer-reef': 'out on the open reef',
  'kelp-forest': 'among the kelp',
  shipwreck: 'around the old wreck',
  'sea-cave': 'in the sea cave',
  antarctic: 'under the ice',
};

/** Hints for kinds of animal, matched against the entry id (first match wins). */
const KINDS: readonly (readonly [RegExp, readonly string[]])[] = [
  [
    /nudibranch|spanish-shawl|leaf-sheep|tritoniella/,
    [
      'Some of the brightest creatures are no bigger than a thumb. Look closely at the rocks.',
      'Tiny, colourful and slow: check the tops of rocks and sponges.',
    ],
  ],
  [
    /frogfish|stargazer|scorpion/,
    [
      'Something here looks just like a lumpy rock. Look twice at anything that does not move.',
      'A patient hunter sits perfectly still. Look for a rock with eyes.',
    ],
  ],
  [
    /octopus|wonderpus/,
    [
      'Some creatures change colour to match the rocks. Watch the crevices.',
      'Eight arms and a clever hiding place: peer into gaps between stones.',
    ],
  ],
  [
    /seahorse|seadragon|pipefish/,
    [
      'Something drifts upright, holding on with its tail. Look among swaying plants.',
      'Hard to tell from a leaf: look closely at anything that sways the wrong way.',
    ],
  ],
  [
    /eel|fringehead|firefish|garden/,
    [
      'Some creatures only peek out of their holes. Look for a head in a crevice.',
      'Watch the burrows and dark gaps: something lives with only its face showing.',
    ],
  ],
  [
    /crab|lobster|shrimp|isopod|sea-spider|mysid|krill/,
    [
      'Some creatures hide beneath coral shelves and overhangs. Look underneath.',
      'Little legs, hard shells: check the floor and the undersides of rocks.',
    ],
  ],
  [
    /star|urchin|cucumber|scallop|anemone|sponge|squirt|sea-pen|worm|coral|feather/,
    [
      'Not everything that lives here swims. Look closely at the floor and the rock walls.',
      'Some animals spend their whole lives in one spot. Search the rocks slowly.',
    ],
  ],
  [
    /jelly|salp|angel|sea-butterfly|comb/,
    [
      'Something almost see-through drifts in the open water. Look up into the light.',
      'Watch the open water carefully: a glassy drifter is easy to miss.',
    ],
  ],
  [
    /shark|barracuda/,
    [
      'A sleek shape patrols further out. Look towards the open blue.',
      'Some hunters rest on the sand by day. Look low as well as far.',
    ],
  ],
  [
    /whale|sunfish|manta|whale-shark/,
    [
      'Something enormous passes through now and then. Keep an eye on the far blue.',
      'The biggest visitors come and go. Look out into the distance; if the blue is empty, try another dive.',
    ],
  ],
  [
    /ray/,
    [
      'Something flat glides like a bird. Look along the sand and just above it.',
      'Watch for a shape that flies rather than swims.',
    ],
  ],
  [
    /turtle/,
    [
      'An old traveller paddles slowly by. Look above the reef.',
      'Something with a shell likes to graze and rest. Watch the reef top.',
    ],
  ],
  [
    /seal|sea-lion|otter/,
    [
      'Something playful loves to swim near the surface. Look up.',
      'A curious visitor might come to see you. Look up towards the light.',
    ],
  ],
  [
    /penguin|gull/,
    [
      'Some visitors come from above the water. Look up towards the surface.',
      'Watch the surface: something dives in from the air.',
    ],
  ],
  [
    /squid/,
    [
      'Something very large keeps to the deepest, darkest water.',
      'The darkest depths hide a giant. Look down where the light fades.',
    ],
  ],
];

const MOTION: Readonly<Record<CollectionEntry['motion'], readonly string[]>> = {
  school: [
    'Watch for a shimmering crowd swimming together.',
    'Some fish are only ever seen in groups. Look for a moving cloud.',
  ],
  swim: [
    'Something swims close to the rocks and coral. Take a slow look around.',
    'A colourful swimmer likes to stay near cover. Look along the reef.',
  ],
  glide: [
    'Something glides slowly through the open water. Look out into the blue.',
  ],
  crawl: ['Something creeps along the bottom. Look down among the rocks.'],
  drift: ['Something drifts with the current. Look up into the open water.'],
  still: ['Something stays very still. Look closely at the rocks and coral.'],
};

const pick = (list: readonly string[], id: string): string => {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return list[h % list.length];
};

/** The occasional visitors (see `ENCOUNTERS`): drawn anew each time the swimmer enters their area. */
const COMES_AND_GOES: ReadonlySet<string> = new Set([
  'species:antarctic-toothfish',
  'species:killer-whale',
  ...Object.values(ENCOUNTERS).flatMap((area) =>
    Object.keys(area).map((id) => `species:${id}`),
  ),
]);

/** The hint for an entry not yet found: what to look for, and where. */
export function discoveryHint(entry: CollectionEntry): string {
  const kind = KINDS.find(([match]) => match.test(entry.id))?.[1],
    how = pick(kind ?? MOTION[entry.motion], entry.id),
    where = PLACE[entry.section],
    shy = COMES_AND_GOES.has(entry.id)
      ? ' It is not there on every dive.'
      : entry.rarity === 'rare'
        ? ' It is shy, so be patient.'
        : '';
  return `${how} Try ${where}.${shy}`;
}

/** Hints for tank decorations not yet seen (by their sighting id). */
export function itemHint(sighting: string): string {
  if (sighting.startsWith('coral:'))
    return 'A coral grows out on the open reef. Swim past the tunnel and look closely.';
  if (sighting === 'plant:giant-kelp')
    return 'Tall and swaying: look for it beyond the reef, where the water turns green.';
  if (sighting.startsWith('place:'))
    return 'A stone shape is waiting somewhere deeper. Explore beyond the kelp.';
  if (sighting.startsWith('plant:'))
    return 'A plant grows on the sandy floor out on the reef. Look down.';
  return 'Keep exploring beyond the tank; it will turn up.';
}
