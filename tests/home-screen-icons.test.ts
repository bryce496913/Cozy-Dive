import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const root = new URL('../', import.meta.url);
const html = readFileSync(new URL('index.html', root), 'utf8');
const publicFile = (path: string): URL => new URL(`public${path}`, root);

/** Width and height from a PNG's IHDR chunk. */
function pngSize(path: string): [number, number] {
  const data = readFileSync(publicFile(path));
  expect(data.subarray(1, 4).toString('ascii')).toBe('PNG');
  return [data.readUInt32BE(16), data.readUInt32BE(20)];
}

interface ManifestIcon {
  src: string;
  sizes: string;
  type: string;
  purpose: string;
}
function isIcon(value: unknown): value is ManifestIcon {
  return (
    typeof value === 'object' &&
    value !== null &&
    ['src', 'sizes', 'type', 'purpose'].every(
      (key) => typeof (value as Record<string, unknown>)[key] === 'string',
    )
  );
}

describe('home-screen icons', () => {
  it('links a 180 px apple-touch-icon for iOS', () => {
    const tag = /<link\s+rel="apple-touch-icon"[^>]*>/.exec(html)?.[0] ?? '';
    expect(tag).toContain('href="/icons/apple-touch-icon.png"');
    expect(pngSize('/icons/apple-touch-icon.png')).toEqual([180, 180]);
    expect(html).toContain(
      '<meta name="apple-mobile-web-app-title" content="Cozy Diver" />',
    );
  });
  it('links a web app manifest with 192, 512 and maskable icons for Android', () => {
    expect(html).toContain(
      '<link rel="manifest" href="/manifest.webmanifest" />',
    );
    const manifest: unknown = JSON.parse(
      readFileSync(publicFile('/manifest.webmanifest'), 'utf8'),
    );
    expect(manifest).toMatchObject({
      name: 'Cozy Diver',
      short_name: 'Cozy Diver',
      start_url: '/',
    });
    const icons =
      typeof manifest === 'object' &&
      manifest !== null &&
      'icons' in manifest &&
      Array.isArray(manifest.icons)
        ? manifest.icons.filter(isIcon)
        : [];
    expect(icons.map((icon) => `${icon.sizes} ${icon.purpose}`)).toEqual([
      '192x192 any',
      '512x512 any',
      '512x512 maskable',
    ]);
    for (const icon of icons) {
      expect(existsSync(publicFile(icon.src))).toBe(true);
      const [width, height] = pngSize(icon.src);
      expect(`${width}x${height}`).toBe(icon.sizes);
      expect(icon.type).toBe('image/png');
    }
  });
});
