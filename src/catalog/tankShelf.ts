import { isLargeMiniature, babyDefinition } from '../config/babies';
import {
  ALBUM_SECTIONS,
  COLLECTION,
  collectionEntry,
  isDiscovered,
  type CollectionEntry,
} from '../collection/registry';
import type { Sighting } from '../discovery/journal';
import { TANK_ITEMS, type TankKind } from './catalog';
import { discoveryHint, itemHint } from '../collection/hints';

/**
 * The "For your tank" book's contents: what can join the aquarium, by tab, in a stable slot
 * order. Anything not yet seen keeps its slot as a blank space, so the gaps show what is left.
 * Pure (no DOM or WebGL), so the book's rules are testable.
 */
export const SHELF_TABS = [
  { id: 'coral', name: 'Coral' },
  { id: 'plant', name: 'Plants' },
  { id: 'fish', name: 'Fish' },
  { id: 'creature', name: 'Creatures' },
  { id: 'large', name: 'Large creatures' },
  { id: 'decor', name: 'Rocks & decor' },
] as const;
export type ShelfTab = (typeof SHELF_TABS)[number]['id'];

const PLANTS: readonly TankKind[] = [
  'seagrass',
  'kelp',
  'caulerpa',
  'halimeda',
  'red-algae',
];

export type ShelfSlot =
  | ({
      readonly found: true;
      readonly key: string;
      readonly name: string;
      /** For the card's turning model and note (an item without art has none). */
      readonly preview?: CollectionEntry;
    } & (
      | { readonly type: 'item'; readonly kind: TankKind }
      | { readonly type: 'entry'; readonly entry: CollectionEntry }
    ))
  | {
      readonly found: false;
      readonly key: string;
      /** A gentle clue to where it is found (never its name). */
      readonly hint: string;
    };

/** The tab a decoration kind sits under. */
export function itemTab(kind: TankKind): ShelfTab {
  const item = TANK_ITEMS.find((i) => i.kind === kind)!;
  if (item.category === 'rock-decoration') return 'decor';
  return PLANTS.includes(kind) ? 'plant' : 'coral';
}

/** A card model for a decoration, drawn from its reef library node (none for code-built ones). */
function itemPreview(kind: TankKind): CollectionEntry | undefined {
  const item = TANK_ITEMS.find((i) => i.kind === kind)!;
  if (!item.node) return undefined;
  const known = item.sighting ? collectionEntry(item.sighting) : undefined;
  return {
    id: `tank-item:${kind}`,
    name: item.label,
    section: known?.section ?? ALBUM_SECTIONS[0],
    alsoIn: [],
    order: 0,
    discovery: 'home',
    rarity: 'common',
    model: { type: 'reef', node: item.node },
    motion: 'still',
  };
}

/** The slots on one tab: found ones to add, and a blank space for each still to find. */
export function shelf(
  tab: ShelfTab,
  seen: readonly Sighting[],
): readonly ShelfSlot[] {
  if (tab === 'coral' || tab === 'plant' || tab === 'decor')
    return TANK_ITEMS.filter((i) => itemTab(i.kind) === tab).map((i) => {
      const key = `item-${i.kind}`;
      if (i.sighting !== '' && !seen.some((s) => s.id === i.sighting))
        return { found: false, key, hint: itemHint(i.sighting) };
      const preview = itemPreview(i.kind);
      return {
        found: true,
        key,
        name: i.label,
        type: 'item',
        kind: i.kind,
        ...(preview ? { preview } : {}),
      };
    });
  return COLLECTION.filter((e) => {
    const t = e.tank;
    if (!t || t.slot === 'decoration') return false;
    if (t.slot === 'fish') return tab === 'fish';
    const large = isLargeMiniature(babyDefinition(t.key));
    return tab === (large ? 'large' : 'creature');
  }).map((entry) =>
    isDiscovered(entry, seen)
      ? {
          found: true,
          key: entry.id,
          name: entry.name,
          type: 'entry',
          entry,
          preview: entry,
        }
      : { found: false, key: entry.id, hint: discoveryHint(entry) },
  );
}

/** Found and total slots on a tab. */
export function shelfProgress(
  tab: ShelfTab,
  seen: readonly Sighting[],
): { readonly found: number; readonly total: number } {
  const slots = shelf(tab, seen);
  return {
    found: slots.filter((s) => s.found).length,
    total: slots.length,
  };
}
