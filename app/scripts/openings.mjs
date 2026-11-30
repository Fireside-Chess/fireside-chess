// Build public/openings.json from Lichess's chess-openings list (CC0-1.0, github.com/lichess-org/chess-openings):
// [position, ECO, name] for every named line, keyed by position so transpositions are found too.
// Run from app/: node scripts/openings.mjs
import { writeFileSync } from 'node:fs';
import { Chess } from 'chess.js';
import { epd } from '../src/openings.ts';

const rows = [];
for (const f of 'abcde') {
  const res = await fetch(`https://raw.githubusercontent.com/lichess-org/chess-openings/master/${f}.tsv`, { headers: { 'User-Agent': 'fireside-chess-build' } });
  if (!res.ok) throw new Error(`${f}.tsv: ${res.status}`);
  for (const line of (await res.text()).trim().split('\n').slice(1)) {
    const [eco, name, pgn] = line.split('\t');
    const g = new Chess();
    g.loadPgn(pgn);
    rows.push([epd(g.fen()), eco, name]);
  }
}
writeFileSync('public/openings.json', JSON.stringify(rows));
console.log(rows.length, 'lines');
