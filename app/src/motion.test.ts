// Run: node --test src/motion.test.ts  (Node 22.18+ strips the types itself)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planMove, planReturn, sample, sq, pref } from './motion.ts';
import { tokens } from './tokens.ts';

const mv = (from: string, to: string, piece: string, flags = 'n', extra = {}) => ({ from, to, piece, color: 'w' as const, flags, ...extra });
const near = (a: number, b: number, tol = 1) => assert.ok(Math.abs(a - b) <= tol, `${a} vs ${b}`);

test('1- and 2-square moves slide, about 270 and 340 ms, landing sound at contact', () => {
  const p1 = planMove(mv('e2', 'e3', 'p'));
  assert.equal(p1.segs[0].path, 'slide'); near(p1.contact, 270);
  const p2 = planMove(mv('e2', 'e4', 'p', 'b'));
  assert.equal(p2.segs[0].path, 'slide'); near(p2.contact, 340);
  assert.deepEqual(p2.cues.map((c) => c.kind), ['slide', 'place']);
  assert.equal(p2.cues[1].at, p2.contact);
});

test('3+ squares carry within 280-560 ms; knights hop in 380 ms', () => {
  const p = planMove(mv('a1', 'a8', 'r'));
  assert.equal(p.segs[0].path, 'carry'); assert.ok(p.contact >= 280 && p.contact <= 560);
  assert.ok(p.segs[0].peak <= tokens.carryPeakMax);
  const n = planMove(mv('g1', 'f3', 'n'));
  assert.equal(n.segs[0].path, 'hop'); near(n.contact, 380);
});

test('capture: always lifted, victim leaves 80 ms before contact, capture sound replaces place', () => {
  const p = planMove(mv('e4', 'd5', 'p', 'c', { captured: 'p' }), { slot: { x: -3, z: 5.35 } });
  assert.equal(p.segs[0].path, 'carry');
  const victim = p.segs.find((s) => s.who === 'captured')!;
  near(victim.t0, p.contact - 80);
  assert.equal(p.cues.find((c) => c.at === p.contact)!.kind, 'capture');
  const end = sample(victim, victim.t0 + victim.dur);
  near(end.x, -3, 1e-9); near(end.z, 5.35, 1e-9); assert.ok(end.y < 0, 'lands on the desk');
});

test('en passant victim comes from beside the attacker', () => {
  const p = planMove(mv('e5', 'd6', 'p', 'e', { captured: 'p' }));
  assert.deepEqual(p.segs.find((s) => s.who === 'captured')!.from, sq('d5'));
});

test('castling: king 380 ms, rook 120 ms later for 420 ms, about 920 ms total', () => {
  const p = planMove(mv('e1', 'g1', 'k', 'k'));
  const rook = p.segs.find((s) => s.who === 'rook')!;
  assert.deepEqual(rook.from, sq('h1')); assert.deepEqual(rook.to, sq('f1'));
  near(rook.t0 + rook.dur, 920);
});

test('bot moves: 250 ms pause and 1.15x durations; move speed scales everything', () => {
  const p = planMove(mv('e2', 'e3', 'p'), { bot: true });
  near(p.segs[0].t0, 250); near(p.contact, 250 + 270 * 1.15);
  tokens.speed = 0.7;
  try { near(planMove(mv('e2', 'e3', 'p')).contact, 270 * 0.7); } finally { tokens.speed = 1; }
});

test('drag drop lands in 110 ms; check chime 60 ms after contact; clock tap on release', () => {
  const p = planMove(mv('e2', 'e4', 'p', 'b'), { drag: { x: 0.6, y: 0.3, z: 1.6 }, check: true, timed: true });
  near(p.contact, 110);
  assert.deepEqual(p.cues.map((c) => [c.kind, c.at]), [['clock', 0], ['place', 110], ['check', 170]]);
  const s = p.segs[0];
  near(sample(s, 0).y, 0.3, 1e-9); near(sample(s, 110).y, 0, 1e-9);
});

test('promotion: pawn leaves, new piece drops from 0.9 squares', () => {
  const p = planMove(mv('e7', 'e8', 'p', 'np', { promotion: 'q' }));
  const promo = p.segs.find((s) => s.who === 'promo')!;
  near(sample(promo, promo.t0).y, 0.9, 1e-9);
  assert.ok(p.segs.some((s) => s.who === 'pawnOut'));
});

test('illegal drop returns home with a quiet landing', () => {
  const p = planReturn({ x: 1, y: 0.3, z: 1 }, 'e2', 'p');
  near(p.contact, 260); assert.equal(p.cues[0].vol, 0.6);
  const end = sample(p.segs[0], p.contact);
  near(end.x, sq('e2').x, 1e-9); near(end.y, 0, 1e-9);
});

test('tap-selected piece starts from its lifted height and still lands at 0', () => {
  const p = planMove(mv('e2', 'e3', 'p'), { fromY: 0.3 });
  near(sample(p.segs[0], 0).y, 0.3, 1e-9); near(sample(p.segs[0], p.contact).y, 0, 1e-9);
});

test('calm motion: every move glides flat in 160 ms, captures and castling rooks stay low', () => {
  pref.calm = true;
  try {
    const n = planMove(mv('g1', 'f3', 'n')), x = planMove(mv('d1', 'h5', 'q', 'c', { captured: 'p' })), c = planMove(mv('e1', 'g1', 'k', 'k'));
    assert.equal(n.segs[0].path, 'slide'); assert.equal(n.segs[0].peak, 0); near(n.contact, 160);
    assert.equal(x.segs.find((s) => s.who === 'captured')!.peak, 0);
    assert.equal(c.segs.find((s) => s.who === 'rook')!.path, 'slide');
    assert.equal(planMove(mv('e2', 'e4', 'p'), { speed: 0 }).contact, 0); // Instant stays instant
  } finally { pref.calm = false; }
});
