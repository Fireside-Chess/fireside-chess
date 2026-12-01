// After `vite build`: list every file in dist/ into the service worker and stamp it with a hash of their contents,
// so any change to the build makes a new version.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, relative } from 'node:path';

const walk = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]));
const files = walk('dist').filter((f) => !f.endsWith('sw.js') && !f.endsWith('.map')).sort();
const hash = createHash('sha256');
for (const f of files) hash.update(f).update(readFileSync(f));
const list = ['./', ...files.map((f) => './' + relative('dist', f))];
writeFileSync('dist/sw.js', readFileSync('scripts/sw.js', 'utf8')
  .replace('__VERSION__', hash.digest('hex').slice(0, 12)).replace('__FILES__', JSON.stringify(list)));
console.log(`sw.js: ${list.length} files`);
