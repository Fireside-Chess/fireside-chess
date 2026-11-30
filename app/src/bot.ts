// The eight bot levels (bot-levels.md, revised by maia3-test-findings.md).
// Levels 1-6: Maia3 policy, always sampled. 4-6: Stockfish vetoes blunders once the game's budget is spent.
// 7: limited Stockfish, Maia breaks near-ties. 8: full Stockfish.
import type { Chess } from 'chess.js';
import { winPct } from './review.ts';

export type Level = { name: string; elo: number; temp?: number; budget?: number; sfElo?: number; full?: boolean };
export const LEVELS: Level[] = [
  { name: 'Newcomer', elo: 400 },
  { name: 'Learner', elo: 650 },
  { name: 'Casual', elo: 900 },
  { name: 'Club novice', elo: 1100, budget: 2 },
  { name: 'Club player', elo: 1400, budget: 1 },
  { name: 'Strong club', elo: 1800, budget: 1, temp: 0.85 },
  { name: 'Expert', elo: 1800, sfElo: 2000 },
  { name: 'Master', elo: 1800, full: true },
];
export const BLUNDER_WIN_PCT = 20; // win-chance drop that counts as a kept mistake (findings doc)

const base = new URL(import.meta.env.BASE_URL, location.href).href;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// ---- Stockfish (UCI over a worker) ----
const sf = new Worker(`${base}sf/stockfish-19-lite-single.js`);
const listeners = new Set<(l: string) => void>();
sf.onmessage = (e) => { const l = typeof e.data === 'string' ? e.data : ''; listeners.forEach((f) => f(l)); };
const send = (c: string) => sf.postMessage(c);
const until = (pred: (l: string) => boolean, collect?: string[]) => new Promise<string>((res) => {
  const f = (l: string) => { collect?.push(l); if (pred(l)) { listeners.delete(f); res(l); } };
  listeners.add(f);
});
let sfQueue: Promise<unknown> = Promise.resolve();
const serial = <R>(job: () => Promise<R>): Promise<R> => { const p = sfQueue.then(job); sfQueue = p.catch(() => {}); return p; };
const score = (l: string) => { const m = l.match(/score (cp|mate) (-?\d+)/); return !m ? null : m[1] === 'cp' ? +m[2] : +m[2] > 0 ? 10000 - +m[2] : -10000 - +m[2]; };

// Search and return { best, lines: Map<uci, cp from side-to-move view> } at the deepest finished depth,
// plus each line's depth (byMove), since a line seen only at a shallow depth stays in `lines`.
function search(fen: string, go: string, multipv = 1, opts: Record<string, string> = {}) {
  return serial(async () => {
    for (const [k, v] of Object.entries({ MultiPV: String(multipv), UCI_LimitStrength: 'false', ...opts })) send(`setoption name ${k} value ${v}`);
    const lines: string[] = [];
    send(`position fen ${fen}`); send(`go ${go}`);
    const bm = await until((l) => l.startsWith('bestmove'), lines);
    const byMove = new Map<string, { d: number; cp: number }>();
    for (const l of lines) {
      const d = +(l.match(/ depth (\d+)/)?.[1] ?? 0), mv = l.match(/ pv (\S+)/)?.[1], cp = score(l);
      if (!mv || cp == null || l.includes('bound')) continue;
      const prev = byMove.get(mv); if (!prev || d >= prev.d) byMove.set(mv, { d, cp });
    }
    return { best: bm.split(' ')[1], lines: new Map([...byMove].map(([m, v]) => [m, v.cp])), byMove };
  });
}

// ---- Maia3 (worker) ----
const maia = new Worker(new URL('./maia.worker.ts', import.meta.url), { type: 'module' });
let nextId = 0;
const pending = new Map<number, (v: any) => void>();
let maiaReady!: () => void, maiaFail!: (e: string) => void;
export const ready = Promise.all([
  new Promise<void>((res, rej) => { maiaReady = res; maiaFail = rej; }),
  (async () => { send('uci'); await until((l) => l === 'uciok'); send('isready'); await until((l) => l === 'readyok'); })(),
]);
maia.onmessage = (e) => {
  const m = e.data;
  if (m.type === 'ready') maiaReady();
  else if (m.type === 'error' && m.id == null) maiaFail(m.error);
  else pending.get(m.id)?.(m), pending.delete(m.id);
};
maia.postMessage({ type: 'load', base });
async function policy(game: Chess, elo: number): Promise<[string, number][]> {
  const id = nextId++;
  const r = await new Promise<any>((res) => { pending.set(id, res); const h = game.history({ verbose: true }); // history replays from the game's real start, which may be a set-up position
    maia.postMessage({ type: 'predict', id, fen: game.fen(), baseFen: h[0]?.before ?? game.fen(), priorMoves: h.map((m) => m.lan), elo });
  });
  if (r.type === 'error') throw new Error(r.error);
  return r.moves;
}

export function sampleMove(moves: [string, number][], temp = 1, rand = Math.random): string {
  const w = moves.map(([, p]) => Math.pow(p, 1 / temp)), total = w.reduce((a, b) => a + b, 0);
  let r = rand() * total;
  for (let i = 0; i < moves.length; i++) if ((r -= w[i]) <= 0) return moves[i][0];
  return moves[moves.length - 1][0];
}

// ---- Per-game state ----
let level = LEVELS[0], kept = 0, lowEvals = 0;
export function newGame(l: number) {
  level = LEVELS[l]; kept = 0; lowEvals = 0;
  serial(async () => { send('ucinewgame'); send('isready'); await until((x) => x === 'readyok'); });
}
// Casual-game hint: the engine's best move at depth 12.
export const hint = (fen: string) => search(fen, 'depth 12').then((r) => r.best);
// Review: the top two lines at depth 12, scored from White's side.
export async function analysePosition(fen: string) {
  const r = await search(fen, 'depth 12', 2), s = fen.split(' ')[1] === 'w' ? 1 : -1, top = r.byMove.get(r.best);
  const second = [...r.byMove].filter(([m, v]) => m !== r.best && v.d === top?.d).sort((a, b) => b[1].cp - a[1].cp)[0];
  return { best: r.best, cp: s * (top?.cp ?? 0), cp2: second ? s * second[1].cp : null };
}
// Practice: the score of one move from `fen`, from the mover's side, at depth 12.
export const scoreMove = (fen: string, uci: string) => search(fen, `depth 12 searchmoves ${uci}`).then((r) => r.lines.get(uci) ?? null);
export const stats = () => ({ level: level.name, keptMistakes: kept });

// Human pace: quick on forced moves and recaptures, slower when the choice is open.
function thinkMs(game: Chess, topProb: number, uci: string, clockMs?: number) {
  const last = game.history({ verbose: true }).at(-1);
  const recapture = !!last?.captured && uci.slice(2, 4) === last.to;
  let ms = game.moves().length === 1 || recapture ? 500 + Math.random() * 500
    : topProb > 0.6 ? 900 + Math.random() * 900
    : 2000 + Math.random() * 3500;
  if (clockMs != null && clockMs < 30000) ms *= 0.4;
  return ms;
}

export async function botMove(game: Chess, clockMs?: number): Promise<{ uci: string; resign?: boolean }> {
  const t0 = performance.now(), fen = game.fen();
  let uci: string, topProb = 0.5;

  if (level.full || level.sfElo) {
    const r = level.full
      ? await search(fen, `movetime ${1000 + Math.random() * 2000}`)
      : await search(fen, 'movetime 800', 3, { UCI_LimitStrength: 'true', UCI_Elo: String(level.sfElo) });
    uci = r.best;
    if (level.sfElo && r.lines.size > 1) { // Maia picks among moves within 20 cp of the engine's choice
      const top = r.lines.get(r.best) ?? Math.max(...r.lines.values());
      const near = [...r.lines].filter(([, cp]) => cp >= top - 20).map(([m]) => m);
      const pol = new Map(await policy(game, 1800));
      uci = near.reduce((a, b) => ((pol.get(b) ?? 0) > (pol.get(a) ?? 0) ? b : a), uci);
    }
    if (trackResign(r.lines.get(r.best) ?? 0)) return { uci, resign: true };
  } else {
    let moves = await policy(game, level.elo);
    topProb = Math.max(...moves.map(([, p]) => p));
    uci = sampleMove(moves, level.temp);
    if (level.budget != null) {
      // ponytail: budget is spent first-come; spread it over the game if mistakes bunch early
      const best = await search(fen, 'movetime 150');
      const bestCp = best.lines.get(best.best) ?? 0;
      for (let tries = 0; tries < 4; tries++) {
        const after = await search(fen, `movetime 100 searchmoves ${uci}`);
        const loss = winPct(bestCp) - winPct(after.lines.get(uci) ?? bestCp);
        if (loss < BLUNDER_WIN_PCT) break;
        if (kept < level.budget) { kept++; break; }
        moves = moves.filter(([m]) => m !== uci);
        if (!moves.length) { uci = best.best; break; }
        uci = sampleMove(moves, level.temp);
      }
      if (trackResign(bestCp)) return { uci, resign: true };
    }
  }
  await sleep(Math.max(0, thinkMs(game, topProb, uci, clockMs) - (performance.now() - t0)));
  return { uci };
}

// Levels 4+ resign after three of their moves at -6 pawns or worse; 1-3 never resign.
function trackResign(cp: number) {
  if (LEVELS.indexOf(level) < 3) return false;
  lowEvals = cp <= -600 ? lowEvals + 1 : 0;
  return lowEvals >= 3;
}
