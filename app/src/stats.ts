// Player stats over the last 20 eligible games (coaching-spec "Stats") and the Practice cards. Pure.
import { accuracy } from './review.ts';
import { movesOf, type GameRecord } from './record.ts';
import { gameFacts, type Fact, type Phase, type Tag, type Motif } from './facts.ts';
import { openingOf, type Book, type Opening } from './openings.ts';

export const WINDOW = 20;
export type Filter = 'all' | 'bot' | 'pass';
export type Game = {
  r: GameRecord; mine: Fact[]; theirs: Fact[]; score: number; assisted: boolean; timed: boolean;
  accuracy: number | null; moves: number; opening: Opening | null;
};

// Analysed, side known, 10 moves or more, finished.
export function summarise(r: GameRecord, book?: Book): Game | null {
  if (!r.analyse || !r.player || r.how === 'abandoned' || r.result === '*') return null;
  const h = movesOf(r), opening = book ? openingOf(h, book) : null, facts = h.length >= 20 ? gameFacts(r, h, opening?.bookEnd) : null;
  if (!facts) return null;
  const mine = facts.filter((f) => f.color === r.player), theirs = facts.filter((f) => f.color !== r.player);
  const score = r.result === '1/2-1/2' ? 0.5 : (r.result === '1-0') === (r.player === 'w') ? 1 : 0;
  return { r, mine, theirs, score, assisted: r.undos + r.hints > 0, timed: !!r.timeControl, accuracy: accuracy(mine.map((f) => f.lost)), moves: Math.ceil(h.length / 2), opening };
}

// Eligible games, newest first, for one filter.
export function eligible(rs: GameRecord[], filter: Filter = 'all', book?: Book): Game[] {
  return rs.filter((r) => filter === 'all' || r.mode === filter).sort((a, b) => b.date.localeCompare(a.date))
    .map((r) => summarise(r, book)).filter((g): g is Game => !!g);
}

const mostCommon = (xs: string[]) => [...xs.reduce((m, x) => m.set(x, (m.get(x) ?? 0) + 1), new Map<string, number>())].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const share = (n: number, d: number) => (d ? n / d : null);
const castled = (f: Fact) => f.san.startsWith('O-O');
const serious = (f: Fact) => f.label === 'mistake' || f.label === 'blunder';

export type Stats = ReturnType<typeof stats>;
// Assisted games (undo or hint used) count for style and results only.
export function stats(games: Game[]) {
  const clean = games.filter((g) => !g.assisted), moves = clean.flatMap((g) => g.mine);
  const phaseMoves = (p: Phase) => moves.filter((f) => f.phase === p);
  const phase = Object.fromEntries((['opening', 'middlegame', 'endgame'] as Phase[]).map((p) => [p, { accuracy: accuracy(phaseMoves(p).map((f) => f.lost)), moves: phaseMoves(p).length }])) as Record<Phase, { accuracy: number | null; moves: number }>;
  const per = (label: string) => avg(clean.map((g) => g.mine.filter((f) => f.label === label).length));
  const tags = {} as Record<Tag, { games: number; count: number; cost: number }>;
  for (const g of clean) for (const t of new Set(g.mine.flatMap((f) => (f.tag ? [f.tag] : [])))) {
    const hits = g.mine.filter((f) => f.tag === t);
    tags[t] ??= { games: 0, count: 0, cost: 0 };
    tags[t].games++; tags[t].count += hits.length; tags[t].cost += hits.reduce((a, f) => a + f.lost, 0);
  }
  const chances = moves.filter((f) => f.chance), missed = chances.filter((f) => !f.found);
  const byMotif = {} as Record<Motif, number>;
  for (const f of missed) byMotif[f.chance!] = (byMotif[f.chance!] ?? 0) + 1;

  // Time: timed games only. Low time is under 30 s or 10% of the base, whichever is larger.
  const timed = clean.filter((g) => g.timed);
  const low = (g: Game, f: Fact) => f.left != null && f.left < Math.max(30000, 0.1 * g.r.timeControl!.base * 1000);
  const lowMoves = timed.flatMap((g) => g.mine.filter((f) => low(g, f))), normal = timed.flatMap((g) => g.mine.filter((f) => f.left != null && !low(g, f)));
  const spent = (fs: Fact[]) => fs.reduce((a, f) => a + (f.spent ?? 0), 0);
  const timedMistakes = timed.flatMap((g) => g.mine.filter(serious));

  // Results and style use every eligible game.
  const losses = games.filter((g) => g.score === 0);
  const castleAt = games.map((g) => g.mine.find(castled)?.move ?? null);
  const mg = (fs: Fact[]) => fs.filter((f) => f.phase === 'middlegame' && f.capture).length;
  const aggr = (fs: Fact[]) => share(fs.filter((f) => f.aggressive).length, fs.length) ?? 0;
  const byColour = (c: 'w' | 'b') => { const gs = games.filter((g) => g.r.player === c); return { games: gs.length, score: share(gs.reduce((a, g) => a + g.score, 0), gs.length) }; };
  const cpLine = (g: Game) => [...g.mine, ...g.theirs].map((f) => (f.color === g.r.player ? f.cp : -f.cp));

  // Openings: record and opening accuracy per family and colour; how the first 5 moves after the book go.
  const fams = new Map<string, { family: string; colour: 'w' | 'b'; games: Game[] }>();
  for (const g of games) if (g.opening) {
    const k = `${g.opening.family}|${g.r.player}`;
    if (!fams.has(k)) fams.set(k, { family: g.opening.family, colour: g.r.player!, games: [] });
    fams.get(k)!.games.push(g);
  }
  const openings = [...fams.values()].map(({ family, colour, games: gs }) => ({
    family, colour, games: gs.length, score: gs.reduce((a, g) => a + g.score, 0) / gs.length,
    accuracy: accuracy(gs.filter((g) => !g.assisted).flatMap((g) => g.mine.filter((f) => f.phase === 'opening').map((f) => f.lost))),
    lastLoss: gs.find((g) => g.score === 0)?.r,
  })).sort((a, b) => b.games - a.games);
  const afterBook = clean.flatMap((g) => (g.opening ? g.mine.filter((f) => f.move > g.opening!.bookEnd).slice(0, 5).map((f) => f.lost) : []));
  const firsts = (c: 'w' | 'b', after?: string) => {
    const n = new Map<string, number>();
    for (const g of games) if (g.r.player === c) { const all = [...g.mine, ...g.theirs].sort((a, b) => a.ply - b.ply); if (!after || all[0]?.san === after) { const m = c === 'w' ? all[0] : all[1]; if (m) n.set(m.san, (n.get(m.san) ?? 0) + 1); } }
    return [...n].sort((a, b) => b[1] - a[1]);
  };

  return {
    openings, outOfBook: avg(afterBook), lossPerMove: avg(moves.map((f) => f.lost)),
    whiteFirst: firsts('w'), vsE4: firsts('b', 'e4'), vsD4: firsts('b', 'd4'),
    score: share(games.reduce((a, g) => a + g.score, 0), games.length),
    games: games.length, clean: clean.length,
    accuracy: accuracy(moves.map((f) => f.lost)), phase,
    perGame: { inaccuracy: per('inaccuracy'), mistake: per('mistake'), blunder: per('blunder') },
    firstError: avg(clean.flatMap((g) => { const f = g.mine.find(serious); return f ? [f.move] : []; })),
    leads: clean.filter((g) => cpLine(g).some((cp) => cp >= 300)).length,
    leadLost: clean.filter((g) => g.score < 1 && cpLine(g).some((cp) => cp >= 300)).length,
    comebacks: clean.filter((g) => g.score > 0 && cpLine(g).some((cp) => cp <= -300)).length,
    tags, chances: chances.length, found: chances.length - missed.length, missed: missed.length, byMotif,
    missedCost: missed.reduce((a, f) => a + f.lost, 0), missedGames: clean.filter((g) => g.mine.some((f) => f.chance && !f.found)).length,
    free: moves.filter((f) => f.free).length, taken: moves.filter((f) => f.took).length,
    mates: { missed: clean.reduce((a, g) => a + g.mine.filter((f) => f.tag === 'missed_mate').length, 0) },
    time: {
      games: timed.length, lowMoves: lowMoves.length, lowAccuracy: accuracy(lowMoves.map((f) => f.lost)), normalAccuracy: accuracy(normal.map((f) => f.lost)),
      lowThreshold: timed.length ? Math.max(30, 0.1 * timed[0].r.timeControl!.base) : 30,
      losses: games.filter((g) => g.score === 0 && g.r.how === 'time').length,
      // lost on time from a position that was not lost (better than -3 for the player)
      notLost: games.filter((g) => g.score === 0 && g.r.how === 'time' && (g.r.player === 'w' ? 1 : -1) * g.r.analysis!.cp.at(-1)! > -300).length,
      control: mostCommon(timed.map((g) => `${g.r.timeControl!.base}+${g.r.timeControl!.inc}`)),
      openingShare: share(timed.reduce((a, g) => a + spent(g.mine.filter((f) => f.move <= 10)), 0), timed.reduce((a, g) => a + spent(g.mine), 0)),
      fast: timedMistakes.filter((f) => (f.spent ?? Infinity) < 3000 && (f.left ?? 0) > 120000).length, mistakes: timedMistakes.length,
    },
    losses: losses.length,
    allowedMateLosses: losses.filter((g) => !g.assisted && g.mine.some((f) => f.tag === 'allowed_mate')).length,
    castleAvg: avg(castleAt.filter((x): x is number => x != null)),
    noCastle15: share(castleAt.filter((x) => x == null || x > 15).length, games.length),
    earlyQueen: share(games.filter((g) => g.mine.some((f) => f.san.startsWith('Q') && f.move < 6)).length, games.length),
    tradeRatio: share(games.reduce((a, g) => a + mg(g.mine), 0), games.reduce((a, g) => a + mg(g.theirs), 0)),
    aggression: share(avg(games.map((g) => aggr(g.mine))) ?? 0, avg(games.map((g) => aggr(g.theirs))) ?? 0),
    length: avg(games.map((g) => g.moves)), endgameShare: share(games.filter((g) => g.mine.some((f) => f.phase === 'endgame')).length, games.length),
    white: byColour('w'), black: byColour('b'),
  };
}

// The last 20 eligible games and the 20 before, for trends.
export function insights(rs: GameRecord[], filter: Filter = 'all', book?: Book) {
  const all = eligible(rs, filter, book), now = all.slice(0, WINDOW), before = all.slice(WINDOW, 2 * WINDOW);
  return { all, games: now, now: stats(now), before: before.length >= 5 && all.length >= 10 ? stats(before) : null };
}

// One plain sentence about how the player plays, from style stats only.
// ponytail: thresholds are starting guesses against the player's own opponents; tune with real games.
export function styleLine(s: Stats): string | null {
  if (s.games < 5) return null;
  const bits: string[] = [];
  if (s.castleAvg != null && (s.castleAvg > 10 || (s.noCastle15 ?? 0) >= 0.4)) bits.push('castle late');
  else if (s.castleAvg != null && s.castleAvg <= 7) bits.push('castle early');
  if (s.tradeRatio != null && s.tradeRatio > 1.25) bits.push('like to trade pieces');
  else if (s.tradeRatio != null && s.tradeRatio < 0.8) bits.push('keep pieces on the board');
  if (s.aggression != null && s.aggression > 1.2) bits.push('prefer attacking the king');
  else if (s.aggression != null && s.aggression < 0.8) bits.push('play a patient, solid game');
  if ((s.earlyQueen ?? 0) >= 0.3) bits.push('bring your queen out early');
  if (!bits.length) return 'Your style is balanced so far.';
  return `You ${bits.length > 1 ? `${bits.slice(0, -1).join(', ')} and ${bits.at(-1)}` : bits[0]}.`;
}

// ---- Practice: your own mistakes and missed winning moves, to solve again ----
export type Card = { id: string; game: string; ply: number; date: string; fen: string; best: string; played: string; why: string; color: 'w' | 'b' };
export type Progress = Record<string, { tries: number; solved?: string }>;
export function practiceCards(rs: GameRecord[]): Card[] {
  const out: Card[] = [];
  for (const r of rs) {
    if (!r.analyse || !r.player) continue;
    const h = movesOf(r), facts = gameFacts(r, h);
    for (const f of facts ?? []) {
      const miss = f.chance && !f.found;
      if (f.color !== r.player || !(serious(f) || miss) || !r.analysis!.best[f.ply]) continue;
      out.push({ id: `${r.id}:${f.ply}`, game: r.id, ply: f.ply, date: r.date, fen: h[f.ply].before, best: r.analysis!.best[f.ply], played: f.san, why: miss && !serious(f) ? 'missed chance' : f.label, color: f.color });
    }
  }
  return out;
}
// Unsolved first (newest game first), then solved ones, longest since solved first.
export function practiceOrder(cards: Card[], p: Progress): Card[] {
  const unsolved = cards.filter((c) => !p[c.id]?.solved).sort((a, b) => b.date.localeCompare(a.date) || a.ply - b.ply);
  const solved = cards.filter((c) => p[c.id]?.solved).sort((a, b) => p[a.id].solved!.localeCompare(p[b.id].solved!));
  return [...unsolved, ...solved];
}
