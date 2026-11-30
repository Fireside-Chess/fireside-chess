// Per-move facts for coaching (coaching-spec "Per move", "Blunder types", "Missed tactics"), worked out from a
// game's saved analysis with no new engine runs. Pure, so it is tested without a browser.
// ponytail: motif tags read only the engine's best reply (analysis.best of the next position), not a longer line;
// tags that need deeper lines fall to 'other'. Tune against real games like the label thresholds.
import { Chess, type Color, type Square } from 'chess.js';
import { moveLabels, winPct, MATE, type Label } from './review.ts';
import { movesOf, type GameRecord } from './record.ts';

export type Phase = 'opening' | 'middlegame' | 'endgame';
export type Tag = 'allowed_mate' | 'missed_mate' | 'hung_moved_piece' | 'hung_left_behind' | 'allowed_fork'
  | 'allowed_pin_skewer' | 'missed_capture' | 'back_rank' | 'king_exposed' | 'other';
export type Motif = 'fork' | 'pin or skewer' | 'discovered attack' | 'mate threat' | 'free material' | 'other';
export type Fact = {
  ply: number; move: number; color: Color; san: string; label: Label; lost: number; phase: Phase;
  cp: number;                               // eval before the move, from the mover's side
  left?: number; spent?: number;            // timed games: ms on the mover's clock before the move, and used on it
  tag?: Tag;                                // mistakes and blunders only
  chance?: Motif; found?: boolean;          // one clear winning idea (best beats second-best by 20 win % or more)
  free?: boolean; took?: boolean;           // the opponent had left material free to take
  exposed?: boolean;                        // pawn move in front of the castled king, then a 20 win % drop within 4 moves
  capture: boolean; aggressive: boolean;    // style: capture; check, capture or a pawn advance toward the enemy king
};

const V: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };
const flip = (c: Color): Color => (c === 'w' ? 'b' : 'w');
const name = (f: number, r: number) => `${'abcdefgh'[f]}${r}` as Square;
const mating = (cp: number) => cp > MATE - 500; // the side this score is from has a forced mate
const defended = (g: Chess, sq: string, by: Color) => g.attackers(sq as Square, by).length > 0;
function play(fen: string, uci: string) {
  const g = new Chess(fen);
  try { return { g, m: g.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }) }; } catch { return null; }
}

// Opening until move 12 (or the end of the book, at most move 15); endgame once both sides together have 26 points
// or less of pieces, or the queens are off and each side has at most a rook and a minor piece.
export function phaseOf(g: Chess, bookEnd = 0): Phase {
  if (g.moveNumber() <= Math.min(15, Math.max(12, bookEnd))) return 'opening';
  let total = 0, queens = 0;
  const n = { w: { r: 0, m: 0 }, b: { r: 0, m: 0 } };
  for (const row of g.board()) for (const p of row) {
    if (!p || p.type === 'p' || p.type === 'k') continue;
    total += V[p.type];
    if (p.type === 'q') queens++; else if (p.type === 'r') n[p.color].r++; else n[p.color].m++;
  }
  const thin = !queens && n.w.r <= 1 && n.w.m <= 1 && n.b.r <= 1 && n.b.m <= 1;
  return total <= 26 || thin ? 'endgame' : 'middlegame';
}

// Pieces of `victim` worth a knight or more (or the king) that the piece on `from` attacks.
function targets(g: Chess, from: string, victim: Color) {
  const out: string[] = [];
  for (const row of g.board()) for (const p of row)
    if (p && p.color === victim && V[p.type] >= 3 && g.attackers(p.square, flip(victim)).includes(from as Square)) out.push(p.square);
  return out;
}
// The piece on `from` hits two targets that cannot both be saved: each is the king, worth more, or undefended.
export function forks(g: Chess, from: string, victim: Color) {
  const a = V[g.get(from as Square)!.type];
  return targets(g, from, victim).filter((s) => { const p = g.get(s as Square)!; return p.type === 'k' || V[p.type] > a || !defended(g, s, victim); }).length >= 2;
}
// A bishop, rook or queen on `from` lines up two `victim` pieces, the king or something worth more than itself among them.
export function pins(g: Chess, from: string, victim: Color) {
  const p = g.get(from as Square);
  if (!p || !'brq'.includes(p.type)) return false;
  const diag = [[1, 1], [1, -1], [-1, 1], [-1, -1]], straight = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  for (const [df, dr] of p.type === 'q' ? [...diag, ...straight] : p.type === 'b' ? diag : straight) {
    const seen = [];
    for (let f = from.charCodeAt(0) - 97 + df, r = +from[1] + dr; f >= 0 && f < 8 && r >= 1 && r <= 8 && seen.length < 2; f += df, r += dr) {
      const q = g.get(name(f, r));
      if (!q) continue;
      if (q.color !== victim) break;
      seen.push(q);
    }
    if (seen.length === 2 && (seen.some((x) => x.type === 'k') || Math.max(V[seen[0].type], V[seen[1].type]) > V[p.type])) return true;
  }
  return false;
}
// A rook or queen lands on `mover`'s first rank while their king sits there behind its own pieces.
function backRank(g: Chess, to: string, mover: Color) {
  const p = g.get(to as Square), rank = mover === 'w' ? 1 : 8, k = g.findPiece({ type: 'k', color: mover })[0];
  if (!p || p.color === mover || !'rq'.includes(p.type) || +to[1] !== rank || !k || +k[1] !== rank) return false;
  const kf = k.charCodeAt(0) - 97, front = mover === 'w' ? 2 : 7;
  return [kf - 1, kf, kf + 1].filter((f) => f >= 0 && f < 8).every((f) => g.get(name(f, front))?.color === mover);
}

// What kind of idea the best move was, for missed chances.
function motifOf(fen: string, best: string, cp: number): Motif {
  if (mating(cp)) return 'mate threat';
  const r = play(fen, best);
  if (!r) return 'other';
  const { g, m } = r, them = flip(m.color), before = new Chess(fen);
  if (m.captured && (V[m.captured] > V[m.piece] || !defended(before, m.to, them))) return 'free material';
  if (forks(g, m.to, them)) return 'fork';
  if (pins(g, m.to, them)) return 'pin or skewer';
  for (const row of g.board()) for (const p of row) {
    if (!p || p.color !== m.color || p.square === m.to) continue;
    const was = new Set(targets(before, p.square, them));
    if (targets(g, p.square, them).some((s) => !was.has(s))) return 'discovered attack';
  }
  return 'other';
}

// Facts for every move of a fully analysed game, both sides, or null if the analysis isn't complete.
export function gameFacts(r: GameRecord, h = movesOf(r), bookEnd = 0): Fact[] | null {
  const a = r.analysis;
  if (!a || a.cp.length <= h.length) return null;
  const labels = moveLabels(a, h), tc = r.timeControl, inc = (tc?.inc ?? 0) * 1000;
  const left = { w: (tc?.base ?? 0) * 1000, b: (tc?.base ?? 0) * 1000 };
  return h.map((m, i) => {
    const c = m.color, s = c === 'w' ? 1 : -1, me = (k: number) => s * a.cp[k];
    const P = new Chess(m.before), A = new Chess(m.after);
    const enemyK = P.findPiece({ type: 'k', color: flip(c) })[0];
    const f: Fact = {
      ply: i, move: P.moveNumber(), color: c, san: m.san, label: labels[i]!.label, lost: labels[i]!.lost, phase: phaseOf(P, bookEnd), cp: me(i),
      capture: !!m.captured,
      aggressive: /[+#]/.test(m.san) || !!m.captured || (m.piece === 'p' && !!enemyK && Math.abs(m.from.charCodeAt(0) - enemyK.charCodeAt(0)) <= 1),
    };
    if (tc && r.clocks[i] != null) { f.left = left[c]; f.spent = Math.max(0, left[c] + inc - r.clocks[i]); left[c] = r.clocks[i]; }

    const best = a.best[i], cp2 = a.cp2[i], bm = best ? play(m.before, best)?.m : undefined;
    if (best && cp2 != null && winPct(me(i)) - winPct(s * cp2) >= 20) { f.chance = motifOf(m.before, best, me(i)); f.found = m.lan === best; }
    if (bm?.captured && (V[bm.captured] > V[bm.piece] || !defended(P, bm.to, flip(c)))) { f.free = true; f.took = m.to === bm.to && !!m.captured; }

    const k = P.findPiece({ type: 'k', color: c })[0], home = c === 'w' ? '1' : '8';
    if (m.piece === 'p' && k?.[1] === home && 'abcgh'.includes(k[0]) && Math.abs(m.from.charCodeAt(0) - k.charCodeAt(0)) <= 1) {
      const worst = Math.min(...a.cp.slice(i + 1, i + 9).map((x) => s * x));
      f.exposed = winPct(me(i)) - winPct(worst) >= 20;
    }

    if (f.label === 'mistake' || f.label === 'blunder') {
      const reply = a.best[i + 1] ? play(m.after, a.best[i + 1]) : null, rm = reply?.m;
      f.tag =
        mating(-me(i + 1)) && !mating(-me(i)) ? 'allowed_mate'
        : me(i) >= MATE - 3 ? 'missed_mate'
        : rm?.captured && rm.to === m.to && (!defended(A, m.to, c) || V[rm.piece] < V[m.promotion ?? m.piece]) ? 'hung_moved_piece'
        : rm?.captured && rm.to !== m.to && P.attackers(rm.to, c).includes(m.from) && !defended(A, rm.to, c) ? 'hung_left_behind'
        : rm && forks(reply!.g, rm.to, c) ? 'allowed_fork'
        : rm && pins(reply!.g, rm.to, c) ? 'allowed_pin_skewer'
        : f.free && !f.took ? 'missed_capture'
        : rm && backRank(reply!.g, rm.to, c) ? 'back_rank'
        : f.exposed ? 'king_exposed'
        : 'other';
    }
    return f;
  });
}
