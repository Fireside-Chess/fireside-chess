// Run: node --test src/words.test.ts  (moves read out, the review card's "why" sentence)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from 'chess.js';
import { moveWords, whyWords } from './words.ts';
import type { Fact } from './facts.ts';

test('moves in plain words', () => {
  const g = new Chess();
  assert.equal(moveWords(g.move('Nf3')), 'white knight to f3');
  g.load('4k3/8/8/3p4/4P3/8/8/R3K2R w KQ - 0 1');
  assert.equal(moveWords(g.move('exd5')), 'white pawn takes pawn on d5');
  g.load('4k3/8/8/8/8/8/8/R3K2R w KQ - 0 1');
  assert.equal(moveWords(g.move('O-O-O')), 'white castles queenside');
  g.load('8/P6k/8/8/8/8/8/K7 w - - 0 1');
  assert.equal(moveWords(g.move('a8=Q')), 'white pawn to a8, becomes a queen');
  g.load('6k1/5ppp/8/8/8/8/8/K2R4 w - - 0 1');
  assert.equal(moveWords(g.move('Rd8#')), 'white rook to d8, checkmate');
  g.load('4k3/8/8/8/1b6/8/8/4K3 b - - 0 1');
  assert.equal(moveWords(g.move('Bc5')), 'black bishop to c5');
});

test('why a move went wrong, from its tag and the best reply', () => {
  const f = (x: Partial<Fact>) => ({ ply: 0, move: 14, color: 'w', san: '', label: 'blunder', lost: 40, phase: 'middlegame', cp: 0, capture: false, aggressive: false, ...x }) as Fact;
  // The queen leaves d1, where it guarded the knight on d4; black's best reply takes it.
  const g = new Chess('4k3/8/2q5/8/3N4/8/8/3QK3 w - - 0 1'), m = g.move('Qe2');
  assert.equal(whyWords(f({ tag: 'hung_left_behind' }), m, 'c6d5', true), null); // the reply doesn't capture: no sentence
  const g2 = new Chess('4k3/8/8/2q5/3N4/8/8/K2Q4 w - - 0 1'), m2 = g2.move('Qb3');
  assert.equal(whyWords(f({ tag: 'hung_left_behind' }), m2, 'c5d4', true), 'Your queen moved and left the knight on d4 undefended.');
  assert.equal(whyWords(f({ tag: 'hung_moved_piece' }), m2, undefined, false), "White's queen on b3 could simply be taken.");
  assert.equal(whyWords(f({ tag: 'allowed_mate' }), m2, undefined, true), 'This let the other side force mate.');
  assert.equal(whyWords(f({ label: 'good', chance: 'fork', found: false }), m2, undefined, true), 'There was a winning fork here.');
  assert.equal(whyWords(f({ label: 'good' }), m2, undefined, true), null);
});
