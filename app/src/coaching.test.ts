// Run: node --test src/coaching.test.ts  (facts, stats, Practice cards)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from 'chess.js';
import { gameFacts, phaseOf, forks, pins } from './facts.ts';
import { MATE } from './review.ts';
import type { GameRecord } from './record.ts';

// A finished, analysed game from SAN moves. cp: one per position from White's side; best: one per position.
function game(moves: string[], cp: number[], best: string[] = [], extra: Partial<GameRecord> = {}, fen?: string): GameRecord {
  const g = new Chess(fen); moves.forEach((m) => g.move(m));
  return {
    id: extra.id ?? Math.random().toString(36).slice(2), v: 1, date: extra.date ?? '2026-11-30T10:00:00.000Z', ended: '2026-11-30T10:10:00.000Z',
    mode: 'bot', level: 4, bot: 'Club novice', player: 'w', analyse: true, timeControl: null, result: '1-0', how: 'checkmate',
    undos: 0, hints: 0, clocks: [], pgn: g.pgn(),
    analysis: { cp, best: cp.map((_, i) => best[i] ?? ''), cp2: cp.map(() => null) }, ...extra,
  };
}
const tagAt = (r: GameRecord, i: number) => gameFacts(r)![i].tag;

test('phases: opening by move number, endgame by material', () => {
  assert.equal(phaseOf(new Chess()), 'opening');
  assert.equal(phaseOf(new Chess('r1bqkbnr/pppppppp/2n5/8/8/5N2/PPPPPPPP/RNBQKB1R w KQkq - 0 20')), 'middlegame');
  assert.equal(phaseOf(new Chess('4k3/pp3r2/8/8/8/8/PP3N2/4KR2 w - - 0 30')), 'endgame');
  assert.equal(phaseOf(new Chess('r1bqkbnr/pppppppp/2n5/8/8/5N2/PPPPPPPP/RNBQKB1R w KQkq - 0 13'), 14), 'opening'); // still in the book
});

test('forks and pins on the board', () => {
  assert.ok(forks(new Chess('3qk2r/5N2/8/8/8/8/8/4K3 w - - 0 1'), 'f7', 'b'));      // knight hits queen and rook
  assert.ok(!forks(new Chess('4k3/5N2/8/8/8/8/8/4K3 w - - 0 1'), 'f7', 'b'));      // nothing to win
  assert.ok(pins(new Chess('4k3/8/2n5/8/B7/8/8/4K3 w - - 0 1'), 'a4', 'b'));        // knight pinned to the king
  assert.ok(!pins(new Chess('4k3/3p4/2n5/8/B7/8/8/4K3 w - - 0 1'), 'a4', 'b'));     // only a pawn behind it
});

test('hung moved piece: the bishop takes on f7 and the king takes it back', () => {
  const r = game(['e4', 'e5', 'Bc4', 'd6', 'Bxf7+', 'Kxf7'], [30, 30, 30, 40, 40, -250, -250], ['', '', '', '', 'd2d4', 'e8f7']);
  assert.equal(gameFacts(r)![4].label, 'mistake');
  assert.equal(tagAt(r, 4), 'hung_moved_piece');
});

test('allowed fork: ...Nxd5 lets Nxf7 hit the queen and rook', () => {
  const moves = ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6', 'Ng5', 'd5', 'exd5', 'Nxd5'];
  const r = game(moves, [30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 400], ['', '', '', '', '', '', '', '', '', 'c6a5', 'g5f7'], { player: 'b' });
  assert.equal(tagAt(r, 9), 'allowed_fork');
});

test('allowed mate, missed mate, and a missed mate counts as a missed chance', () => {
  assert.equal(tagAt(game(['f3', 'e5', 'g4', 'Qh4#'], [0, -30, -40, -(MATE - 1), -MATE], ['', '', 'e2e3', 'd8h4']), 2), 'allowed_mate');
  const r = game(['e4', 'e5', 'Bc4', 'Nc6', 'Qh5', 'Nf6', 'Qf3'], [30, 30, 30, 30, 30, 30, MATE - 1, 50], ['', '', '', '', '', '', 'h5f7']);
  r.analysis!.cp2[6] = 100;
  const f = gameFacts(r)![6];
  assert.equal(f.tag, 'missed_mate');
  assert.deepEqual([f.chance, f.found], ['mate threat', false]);
});

test('missed capture: the queen on h4 was free and White played d3', () => {
  const r = game(['e4', 'e5', 'Nf3', 'Qh4', 'd3'], [30, 30, 30, 800, 800, -40], ['', '', '', '', 'f3h4', 'h4e4']);
  const f = gameFacts(r)![4];
  assert.deepEqual([f.free, f.took, f.tag], [true, false, 'missed_capture']);
});

test('time spent comes from the clocks, with the increment', () => {
  const r = game(['e4', 'e5', 'Nf3', 'Nc6'], [0, 0, 0, 0, 0], [], { timeControl: { base: 60, inc: 1 }, clocks: [60000, 59000, 52000, 59500] });
  assert.deepEqual(gameFacts(r)!.map((f) => f.spent), [1000, 2000, 9000, 500]);
  assert.deepEqual(gameFacts(r)!.map((f) => f.left), [60000, 60000, 60000, 59000]);
});

test('king exposed: a pawn push in front of the castled king, then a big drop', () => {
  const fen = 'r4rk1/ppp2ppp/8/8/8/8/PPP2PPP/R4RK1 w - - 0 20';
  const r = game(['g4', 'a6', 'Kh1', 'b6', 'Kg1'], [0, 0, 0, -300, -300, -300], [], {}, fen);
  assert.equal(gameFacts(r)![0].exposed, true);
  assert.equal(gameFacts(game(['a3', 'a6'], [0, 0, 0], [], {}, fen))![0].exposed, undefined);
});

test('no facts until the analysis is complete', () => {
  const r = game(['e4', 'e5'], [0, 0, 0]); r.analysis!.cp.pop();
  assert.equal(gameFacts(r), null);
});

// ---- Stats ----
import { eligible, stats, insights, styleLine, practiceCards, practiceOrder, type Stats } from './stats.ts';
const shuffle = ['Nf3', 'Nf6', 'Ng1', 'Ng8'];
const long = Array.from({ length: 20 }, (_, i) => shuffle[i % 4]); // 10 moves each, legal, nothing happens
const flat = () => long.map(() => 0).concat(0);

test('eligible: finished, analysed, side known, 10 moves or more', () => {
  const ok = game(long, flat());
  assert.equal(eligible([ok]).length, 1);
  assert.equal(eligible([game(long.slice(0, 18), flat().slice(0, 19))]).length, 0);            // under 10 moves
  assert.equal(eligible([game(long, flat(), [], { how: 'abandoned', result: '*' })]).length, 0);
  assert.equal(eligible([game(long, flat(), [], { player: null, analyse: false })]).length, 0);
  const part = game(long, flat()); part.analysis!.cp.pop();
  assert.equal(eligible([part]).length, 0);
  assert.equal(eligible([ok], 'pass').length, 0);                                              // filter by mode
});

test('stats: errors per game skip assisted games; leads lost and score by colour', () => {
  const blunder = flat(); for (let i = 5; i <= 20; i++) blunder[i] = -400;                      // White's 3rd move throws it away
  const lead = flat(); for (let i = 3; i <= 20; i++) lead[i] = 350;                              // White goes +3.5 and still loses
  const gs = eligible([
    game(long, blunder, [], { id: 'a', date: '2026-11-30T12:00:00Z', result: '0-1' }),
    game(long, lead, [], { id: 'b', date: '2026-11-30T11:00:00Z', result: '0-1' }),
    game(long, blunder, [], { id: 'c', date: '2026-11-30T10:00:00Z', result: '1-0', undos: 2 }),
    game(long, flat(), [], { id: 'd', date: '2026-11-30T09:00:00Z', result: '1/2-1/2', player: 'b' }),
  ]);
  assert.deepEqual(gs.map((g) => g.r.id), ['a', 'b', 'c', 'd']);
  const s = stats(gs);
  assert.equal(s.clean, 3);
  assert.equal(s.perGame.blunder, 1 / 3);
  assert.equal(s.firstError, 3);
  assert.equal(s.leadLost, 1);
  assert.deepEqual(s.white, { games: 3, score: 1 / 3 });
  assert.deepEqual(s.black, { games: 1, score: 0.5 });
  assert.equal(s.noCastle15, 1);
  assert.equal(insights([]).before, null);
});

test('style line', () => {
  const base = { games: 10, castleAvg: 12, noCastle15: 0.5, tradeRatio: 0.6, aggression: 1.5, earlyQueen: 0 } as Stats;
  assert.equal(styleLine(base), 'You castle late, keep pieces on the board and prefer attacking the king.');
  assert.equal(styleLine({ ...base, castleAvg: 8, noCastle15: 0, tradeRatio: 1, aggression: 1 }), 'Your style is balanced so far.');
  assert.equal(styleLine({ ...base, games: 4 }), null);
});

test('practice cards: your mistakes and missed chances, unsolved first', () => {
  const blunder = flat(); for (let i = 5; i <= 20; i++) blunder[i] = -400;
  const a = game(long, blunder, ['', '', '', '', 'b1c3'], { id: 'a', date: '2026-11-30T12:00:00Z' });
  a.analysis!.cp2[2] = -300; a.analysis!.best[2] = 'f3e5';                                     // a clear win White missed at ply 2
  const old = game(long, blunder, ['', '', '', '', 'b1c3'], { id: 'o', date: '2026-11-01T12:00:00Z' });
  const cards = practiceCards([old, a]);
  assert.deepEqual(cards.map((c) => [c.id, c.why]), [['o:4', 'blunder'], ['a:2', 'missed chance'], ['a:4', 'blunder']]);
  assert.equal(cards[0].played, 'Nf3');
  const order = practiceOrder(cards, { 'a:2': { tries: 1, solved: '2026-11-30' }, 'o:4': { tries: 2 } });
  assert.deepEqual(order.map((c) => c.id), ['a:4', 'o:4', 'a:2']);
});
