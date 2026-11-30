// Bake the 2D UI grain (ui-kit "Materials") into small tileable grey WebP files, so phones don't run the mockups'
// live SVG noise filters. CSS tints them over each material's base colour. Run from app/: node scripts/textures-2d.mjs
// Needs cwebp (brew install webp).
import { writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const N = 256;
let seed = 7;
const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);

// Value noise on a lattice that wraps at N, so the tile repeats without a seam.
function lattice(cells, cy = cells) {
  const g = Array.from({ length: cells * cy }, rnd);
  const at = (i, j) => g[((j + cy) % cy) * cells + ((i + cells) % cells)];
  const s = (t) => t * t * (3 - 2 * t);
  return (x, y) => {
    const fx = (x / N) * cells, fy = (y / N) * cy, i = Math.floor(fx), j = Math.floor(fy), u = s(fx - i), v = s(fy - j);
    return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v;
  };
}
const fractal = (octaves) => { const ls = octaves.map(([c, cy]) => lattice(c, cy)); return (x, y) => ls.reduce((a, l, k) => a + l(x, y) / 2 ** k, 0) / (2 - 2 ** (1 - ls.length)); };

function bake(name, value) {
  const px = Buffer.alloc(N * N * 3);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) px.fill(Math.max(0, Math.min(255, Math.round(value(x, y) * 255))), (y * N + x) * 3, (y * N + x) * 3 + 3);
  mkdirSync('scripts/.tmp', { recursive: true });
  const ppm = `scripts/.tmp/${name}.ppm`;
  writeFileSync(ppm, Buffer.concat([Buffer.from(`P6\n${N} ${N}\n255\n`), px]));
  execFileSync('cwebp', ['-quiet', '-q', '82', ppm, '-o', `src/ui/${name}.webp`]);
}
mkdirSync('src/ui', { recursive: true });

// Leather: pebbled grain lit by the lamp (azimuth 235°, elevation 58°, as the mockups' diffuse lighting).
const hl = fractal([[96], [48], [24], [8]]), az = (235 * Math.PI) / 180, el = (58 * Math.PI) / 180;
const L = [Math.cos(az) * Math.cos(el), Math.sin(az) * Math.cos(el), Math.sin(el)];
bake('leather', (x, y) => {
  const k = 3.2, dx = (hl(x + 1, y) - hl(x - 1, y)) * k, dy = (hl(x, y + 1) - hl(x, y - 1)) * k, n = Math.hypot(dx, dy, 1);
  return 0.5 + 0.42 * ((-dx * L[0] - dy * L[1] + L[2]) / n - L[2]) + 0.06 * (hl(x, y) - 0.5);
});
// Book cloth: a fine weave, threads every 2 px with slubs along them.
const slub = fractal([[128, 16], [64, 8]]), slubV = fractal([[16, 128], [8, 64]]);
bake('cloth', (x, y) => 0.5 + ((x + y) % 2 ? 0.05 : -0.05) + 0.1 * (slub(x, y) - 0.5) + 0.1 * (slubV(x, y) - 0.5));
// Card stock: soft fibres, barely there (the CSS lays it at low opacity).
const fib = fractal([[128], [64], [16]]);
bake('paper', (x, y) => 0.5 + 0.5 * (fib(x, y) - 0.5) + 0.06 * (rnd() - 0.5));
rmSync('scripts/.tmp', { recursive: true });
console.log('baked src/ui/{leather,cloth,paper}.webp');
