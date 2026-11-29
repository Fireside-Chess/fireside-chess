// Export the Study Set draft 3 profiles (src/profiles.js) for Blender: raw draft mm plus the scale factors.
import { PIECES, KNIGHT } from '../src/profiles.js';
import { writeFileSync, mkdirSync } from 'node:fs';
const out = { knight: KNIGHT };
for (const [t, P] of Object.entries(PIECES)) {
  // Blender applies tr(x) = x * sr and ty(h) = h <= 8 ? h * sr : 8 * sr + (h - 8) * k, as profiles.js does.
  out[t] = { name: P.name, top: P.top, base0: P.base0, flutes: P.flutes ?? null, brass: P.brass ?? null, sr: P.tr(1), k: (P.ty(20) - P.ty(10)) / 10, profile: P.profile };
}
mkdirSync('assets-src', { recursive: true });
writeFileSync('assets-src/profiles.json', JSON.stringify(out));
