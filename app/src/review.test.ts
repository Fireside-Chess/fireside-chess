// Run: node --test src/review.test.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { moveLabels, accuracy, evalText, winPct, labelOf, MATE } from './review.ts';

test('win % is 50 at level and symmetric', () => {
  assert.equal(winPct(0), 50);
  assert.ok(Math.abs(winPct(300) + winPct(-300) - 100) < 1e-9);
});

test('moves are labelled from the mover\'s side, at 10, 20 and 30 win % lost', () => {
  const moves = [{ lan: 'e2e4', color: 'w' }, { lan: 'a7a6', color: 'b' }, { lan: 'f1a6', color: 'w' }, { lan: 'h7h6', color: 'b' }, { lan: 'd2d4', color: 'w' }] as const;
  // Scores from White's side: Black's move hands White +1.5, White's drops to -1.5, Black's drops to +4.5.
  const a = { cp: [0, 0, 150, -150, 450], best: ['e2e4', 'e7e5', 'd2d4', 'b7a6', ''], cp2: [] };
  const l = moveLabels(a, [...moves]);
  assert.deepEqual(l.map((x) => x?.label ?? null), ['best', 'inaccuracy', 'mistake', 'blunder', null]); // last move not analysed yet
  assert.ok(l[1]!.lost > 10 && l[1]!.lost < 20);
  assert.equal(labelOf(4, false), 'good');
  assert.equal(labelOf(45, true), 'best');
});

test('a move that gains for the mover loses nothing', () => {
  const l = moveLabels({ cp: [0, 200], best: ['d2d4'], cp2: [] }, [{ lan: 'e2e4', color: 'w' }]);
  assert.equal(l[0]!.lost, 0);
});

test('accuracy: perfect play is 100, big losses near 0, nothing is null', () => {
  assert.equal(accuracy([0, 0, 0]), 100);
  assert.ok(accuracy([60, 60])! < 10);
  assert.equal(accuracy([]), null);
});

test('eval text', () => {
  assert.equal(evalText(123), '+1.2');
  assert.equal(evalText(-40), '-0.4');
  assert.equal(evalText(0), '0.0');
  assert.equal(evalText(MATE - 3), 'M3');
  assert.equal(evalText(-(MATE - 2)), '-M2');
  assert.equal(evalText(-MATE), '#');
});
