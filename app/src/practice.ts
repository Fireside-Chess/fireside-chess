// Practice (coaching-spec "Practice mode"): positions from your own mistakes and missed winning moves, set up on
// the board to find the move again. Progress is kept in localStorage.
import { Chess } from 'chess.js';
import type { createScene } from './scene.ts';
import { planMove, reversePlan } from './motion.ts';
import { playCues } from './sound.ts';
import { scoreMove, ready as botReady } from './bot.ts';
import { winPct } from './review.ts';
import { practiceOrder, type Card, type Progress } from './stats.ts';

type Scene = ReturnType<typeof createScene>;
const $ = <E extends HTMLElement>(id: string) => document.getElementById(id) as E;
const KEY = 'fireside.practice';
const load = (): Progress => JSON.parse(localStorage.getItem(KEY) || '{}');
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const sideName = (c: 'w' | 'b') => (c === 'w' ? 'White' : 'Black');
const sanOf = (fen: string, uci: string) => new Chess(fen).move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }).san;

export function createPractice(scene: Scene, pickPromotion: () => Promise<string>) {
  let on = false, deck: Card[] = [], i = 0, g = new Chess(), busy = false, done = false;
  const card = () => (on ? deck[i] : undefined);

  function open(cards: Card[], first?: string) {
    on = true; deck = practiceOrder(cards, load());
    const k = first ? deck.findIndex((c) => c.id === first) : -1;
    if (k > 0) deck.unshift(...deck.splice(k, 1));
    show(0);
  }
  function close() { on = false; scene.hideHint(); scene.setCheck(null); }

  function show(k: number) {
    i = k; busy = done = false;
    scene.hideHint(); scene.setCheck(null); result('');
    const c = card();
    $('pqShow').hidden = $('pqNext').hidden = !c;
    if (!c) {
      $('pqTitle').textContent = 'The box is empty';
      $('pqFrom').textContent = 'Cards appear here once an analysed game has a mistake of yours or a winning move you missed.';
      $('pqCount').textContent = $('pqNum').textContent = $('pqBefore').textContent = ''; return;
    }
    g = new Chess(c.fen);
    scene.reset(c.fen); scene.setSide(c.color);
    if (g.inCheck()) scene.setCheck(g.findPiece({ type: 'k', color: g.turn() })[0]);
    $('pqTitle').textContent = `${sideName(c.color)} to move. Find the best move.`;
    $('pqFrom').textContent = `From your game of ${new Date(c.date).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}, where you played ${c.played}`
      + (c.why === 'missed chance' ? ' and missed a winning move.' : ` (${c.why}).`);
    $('pqNum').textContent = `card ${i + 1} of ${deck.length}`;
    $('pqBefore').textContent = load()[c.id]?.solved ? 'solved before' : '';
    count();
  }
  const count = () => { const p = load(), n = deck.filter((d) => !p[d.id]?.solved).length; $('pqCount').textContent = n ? `${n} card${n === 1 ? '' : 's'} to solve` : 'every card solved'; };
  // Solved: a red stamp. Wrong: a pencil tick and "not this one".
  function result(text: string, how: '' | 'solved' | 'wrong' = '') {
    const el = $('pqResult'); el.textContent = text; el.className = how;
    $('pqStamp').hidden = how !== 'solved';
  }
  function record(id: string, solved: boolean) {
    const p = load();
    p[id] = { tries: (p[id]?.tries ?? 0) + 1, ...(solved ? { solved: new Date().toISOString() } : {}) };
    localStorage.setItem(KEY, JSON.stringify(p));
    count();
  }

  async function move(from: string, to: string, how: { drag?: { x: number; y: number; z: number }; fromY?: number }) {
    const c = card(), legal = g.moves({ square: from as any, verbose: true }).filter((m) => m.to === to);
    if (!c || !legal.length) return;
    busy = true;
    const m = g.move({ from, to, promotion: legal[0].promotion ? await pickPromotion() : undefined });
    const plan = planMove(m, { ...how, check: g.inCheck(), slot: m.captured ? scene.slotFor(m.color, m.captured) : undefined,
      pawnSlot: m.promotion ? scene.slotFor(m.color === 'w' ? 'b' : 'w', 'p') : undefined });
    playCues(plan.cues);
    await scene.play(plan, m);
    let right = m.lan === c.best;
    if (!right) { // another move within 5 win % of the engine's choice also counts
      result('Checking…'); await botReady;
      const [mine, best] = [await scoreMove(c.fen, m.lan), await scoreMove(c.fen, c.best)];
      right = mine != null && best != null && winPct(best) - winPct(mine) < 5;
      result('');
    }
    if (card() !== c) return; // moved on meanwhile
    record(c.id, right);
    if (right) { done = true; result(m.lan === c.best ? 'Solved.' : `Solved. The engine's first choice was ${sanOf(c.fen, c.best)}.`, 'solved'); busy = false; return; }
    result('Not this one. Try again.', 'wrong');
    await sleep(700);
    if (card() !== c) return;
    g.undo();
    const back = reversePlan(planMove(m, scene.lastSlots()));
    playCues(back.cues);
    await scene.undo(back);
    busy = false;
  }

  $('pqShow').onclick = () => {
    const c = card(); if (!c || busy) return;
    if (!done) record(c.id, false);
    done = true; scene.showHint(c.best.slice(0, 2), c.best.slice(2, 4));
    result(`The move was ${sanOf(c.fen, c.best)}.`);
  };
  $('pqNext').onclick = () => { if (!busy) { if (i + 1 < deck.length) show(i + 1); else { deck = practiceOrder(deck, load()); show(0); } } };

  return {
    open, close, on: () => on,
    canPick: (sq: string) => !busy && !done && !!card() && g.get(sq as any)?.color === g.turn(),
    targets: (sq: string) => g.moves({ square: sq as any, verbose: true }).map((m) => ({ to: m.to, capture: !!m.captured })),
    move,
  };
}
