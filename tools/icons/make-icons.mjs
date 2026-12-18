// Home-screen icons from the Cozy Diver wave mark (the header's two waves, as in the favicon).
// Run with `node tools/icons/make-icons.mjs` after changing the mark; outputs go to public/icons/.
import sharp from 'sharp';
import { mkdirSync, writeFileSync } from 'node:fs';

const out = new URL('../../public/icons/', import.meta.url);
mkdirSync(out, { recursive: true });

/** The header mark (viewBox 40×26), in the brand's pale green on deep water. */
const WAVES = 'M2 8c6-8 12 8 18 0s12 8 18 0M2 18c6-8 12 8 18 0s12 8 18 0';

/**
 * A full-bleed square (iOS and Android cut their own corners). `markWidth` is the share of the
 * icon the waves span: maskable icons keep the mark inside the central safe zone.
 */
function icon(markWidth) {
  const scale = (512 * markWidth) / 40;
  const x = (512 - 40 * scale) / 2,
    y = (512 - 26 * scale) / 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#0f5a5f"/><stop offset="1" stop-color="#082f35"/>
  </linearGradient></defs>
  <rect width="512" height="512" fill="url(#g)"/>
  <path transform="translate(${x.toFixed(2)} ${y.toFixed(2)}) scale(${scale.toFixed(4)})" d="${WAVES}"
    fill="none" stroke="#b5d5ba" stroke-width="2.4" stroke-linecap="round"/>
</svg>`;
}

const standard = icon(0.62),
  maskable = icon(0.5);
writeFileSync(new URL('icon.svg', out), standard);
const files = [
  ['apple-touch-icon.png', standard, 180],
  ['icon-192.png', standard, 192],
  ['icon-512.png', standard, 512],
  ['icon-maskable-512.png', maskable, 512],
];
for (const [name, svg, size] of files)
  await sharp(Buffer.from(svg), { density: 300 })
    .resize(size, size)
    .flatten({ background: '#082f35' })
    .png({ compressionLevel: 9 })
    .toFile(new URL(name, out).pathname);
console.log(files.map(([n]) => n).join(', '));
