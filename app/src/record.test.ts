// Run: node --test src/record.test.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from 'chess.js';
import { pgnWithClocks, undoPlies, outcome, validRecords } from './record.ts';
import { premoveTargets, reversePlan, planMove, orbitAt, sample, sq } from './motion.ts';

test('clocked PGN round-trips: same moves, one [%clk] per ply', () => {
  const g = new Chess(); g.setHeader('White', 'You');
  ['e4', 'e5', 'Nf3', 'Nc6'].forEach((m) => g.move(m));
  const pgn = pgnWithClocks(g, [299000, 298400, 61000, 3600000]);
  assert.match(pgn, /\{\[%clk 0:04:59\]\}/); assert.match(pgn, /\{\[%clk 1:00:00\]\}/);
  const back = new Chess(); back.loadPgn(pgn);
  assert.deepEqual(back.history(), g.history());
  assert.equal(back.getComments().length, 4);
  assert.equal(back.getHeaders().White, 'You');
  assert.equal(pgnWithClocks(g, []), g.pgn());
});

test('clocked PGN keeps a set-up start position', () => {
  const fen = '4k3/8/8/8/8/8/4P3/4K3 w - - 0 1', g = new Chess(fen); g.move('e4');
  const back = new Chess(); back.loadPgn(pgnWithClocks(g, [5000]));
  assert.equal(back.fen(), g.fen());
});

test('undo: two plies on your turn vs the bot, one while it thinks, one in pass and play', () => {
  assert.equal(undoPlies('bot', 'w', 'w', 4), 2);
  assert.equal(undoPlies('bot', 'b', 'w', 3), 1);
  assert.equal(undoPlies('bot', 'b', 'b', 1), 0); // the bot opened: nothing of yours to take back
  assert.equal(undoPlies('bot', 'w', 'b', 0), 0);
  assert.equal(undoPlies('pass', 'b', 'w', 1), 1);
  assert.equal(undoPlies('pass', 'w', 'w', 0), 0);
});

test('outcome: mate, resignation, stalemate', () => {
  const g = new Chess(); ['f3', 'e5', 'g4', 'Qh4#'].forEach((m) => g.move(m));
  assert.deepEqual(outcome(g), { result: '0-1', how: 'checkmate', loser: 'w' });
  assert.equal(outcome(new Chess(), 'resignation', 'b').result, '1-0');
  assert.equal(outcome(new Chess('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1')).how, 'stalemate');
});

test('import keeps only records with an id and a readable PGN', () => {
  const ok = { id: 'a', pgn: '1. e4 e5 *' };
  assert.deepEqual(validRecords([ok, { id: 'b', pgn: '1. e5 e4' }, { pgn: '1. e4' }, null, 3]), [ok]);
  assert.deepEqual(validRecords({ id: 'x' }), []);
});

test('premove targets: pawn pushes and both diagonals, knight jumps, rook rays ignore blockers, castling', () => {
  assert.deepEqual(premoveTargets('e2', 'p', 'w').sort(), ['d3', 'e3', 'e4', 'f3']);
  assert.deepEqual(premoveTargets('a7', 'p', 'b').sort(), ['a5', 'a6', 'b6']);
  assert.equal(premoveTargets('g1', 'n', 'w').length, 3);
  assert.equal(premoveTargets('a1', 'r', 'w').length, 14);
  assert.ok(premoveTargets('e1', 'k', 'w').includes('g1') && premoveTargets('e1', 'k', 'w').includes('c1'));
});

test('undo plays the move backward at 0.8x and each piece ends where it started', () => {
  const fwd = planMove({ from: 'e4', to: 'd5', piece: 'p', color: 'w', flags: 'c', captured: 'p' }, { slot: { x: -3, z: 5.35 } });
  const back = reversePlan(fwd);
  for (const s of back.segs) {
    const end = sample(s, s.t0 + s.dur), orig = fwd.segs.find((f) => f.who === s.who)!;
    assert.ok(Math.abs(end.x - orig.from.x) < 1e-9 && Math.abs(end.z - orig.from.z) < 1e-9, s.who);
    assert.ok(Math.abs(s.dur - orig.dur * 0.8) < 1e-9);
  }
  const mover = back.segs.find((s) => s.who === 'mover')!;
  assert.deepEqual([sample(mover, mover.t0 + mover.dur).x, sample(mover, mover.t0 + mover.dur).z], [sq('e4').x, sq('e4').z]);
  assert.ok(back.cues.every((c) => c.vol === 0.7));
});

test('Instant speed: zero-length moves land at once', () => {
  const p = planMove({ from: 'a1', to: 'a8', piece: 'r', color: 'w', flags: 'n' }, { speed: 0 });
  assert.equal(p.end, 0);
  const s = sample(p.segs[0], 0);
  assert.deepEqual([s.x, s.y, s.z], [sq('a8').x, 0, sq('a8').z]);
});

test('camera walk: 79% round and still raised at the 70% hand-over, settled at the end', () => {
  const h = orbitAt(0.7);
  assert.ok(Math.abs(h.turn - 0.794) < 0.001 && h.riseDeg > 8);
  const m = orbitAt(0.5); assert.ok(Math.abs(m.turn - 0.5) < 1e-9 && m.riseDeg === 10 && m.pull === 0.06);
  const e = orbitAt(1); assert.equal(e.turn, 1); assert.ok(e.riseDeg < 1e-9 && e.pull < 1e-9);
});
