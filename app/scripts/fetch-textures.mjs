// Download the CC0 scanned veneers from Poly Haven (all Poly Haven assets are CC0) into assets-src/textures.
// Run from app/: node scripts/fetch-textures.mjs
import { mkdirSync, existsSync, writeFileSync } from 'node:fs';

const SETS = {
  white_maple_veneer: '4k',     // light squares and light pieces
  american_walnut_veneer: '4k', // dark squares
  black_walnut_veneer_01: '2k', // dark pieces, ebonised by a darker tint
  natural_walnut_veneer: '2k',  // board frame
};
const MAPS = { Diffuse: 'diff', nor_gl: 'nor_gl', Rough: 'rough' };
const dir = 'assets-src/textures';
mkdirSync(dir, { recursive: true });
const ua = { headers: { 'User-Agent': 'fireside-chess-build' } };

for (const [id, res] of Object.entries(SETS)) {
  const files = await (await fetch(`https://api.polyhaven.com/files/${id}`, ua)).json();
  for (const [key, short] of Object.entries(MAPS)) {
    const out = `${dir}/${id}_${short}.jpg`;
    if (existsSync(out)) continue;
    const url = files[key][res].jpg.url;
    writeFileSync(out, Buffer.from(await (await fetch(url, ua)).arrayBuffer()));
    console.log('got', out);
  }
}
