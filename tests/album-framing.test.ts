import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ acquire: vi.fn() }));
vi.mock('../src/environment/TankCollectionArt', () => ({
  acquireCollectionArt: mocks.acquire,
}));
import { buildPreview, PREVIEW_VIEWS } from '../src/collection/AlbumPreviews';
import { COLLECTION, collectionEntry } from '../src/collection/registry';

/** A body 1 m long whose one morph target stretches it to 4 m, as the mimic's other poses do. */
function body(): THREE.Mesh {
  const geometry = new THREE.BoxGeometry(1, 0.4, 0.5),
    reach = geometry.getAttribute('position').clone();
  for (let i = 0; i < reach.count; i++) reach.setX(i, reach.getX(i) * 4);
  geometry.morphAttributes.position = [reach as THREE.BufferAttribute];
  return new THREE.Mesh(geometry, new THREE.MeshStandardMaterial());
}
async function lengthOnCard(id: string): Promise<number> {
  const model = body();
  mocks.acquire.mockResolvedValue({
    model,
    far: new THREE.Group(),
    update: vi.fn(),
    dispose: vi.fn(),
  });
  const loader = {
    acquire: vi.fn().mockResolvedValue({ model, release: vi.fn() }),
    evictUnused: vi.fn(),
  };
  const { object } = await buildPreview(collectionEntry(id)!, {
    creatures: loader,
    reef: loader,
  });
  // Along the body itself, whichever way the card turns it.
  object.updateMatrixWorld(true);
  return new THREE.Vector3().setFromMatrixColumn(model.matrixWorld, 0).length();
}

describe('album card framing', () => {
  it('names real entries only, and leaves the rest alone', () => {
    for (const id of Object.keys(PREVIEW_VIEWS))
      expect(collectionEntry(id), id).toBeDefined();
    expect(Object.keys(PREVIEW_VIEWS).length).toBeLessThan(
      COLLECTION.length / 5,
    );
  });
  it('draws a named animal larger by its own zoom', async () => {
    const usual = await lengthOnCard('species:moorish-idol');
    expect(await lengthOnCard('species:cleaner-wrasse')).toBeCloseTo(
      usual * PREVIEW_VIEWS['species:cleaner-wrasse'].zoom!,
    );
  });
  it('sizes the mimic by its own body, not by the shapes it can take', async () => {
    expect(await lengthOnCard('species:mimic-octopus')).toBeCloseTo(
      PREVIEW_VIEWS['species:mimic-octopus'].zoom!,
    );
  });
});
