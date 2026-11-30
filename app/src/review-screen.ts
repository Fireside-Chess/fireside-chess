// The review screen (PRD "Review"): replay a saved game on the board with the engine's eval and a mark on
// every move. Games are analysed once in the background and the result is kept on the record.
import { Chess, type Move } from 'chess.js';
import type { createScene } from './scene.ts';
import { planMove, reversePlan } from './motion.ts';
import { playCues } from './sound.ts';
import { analysePosition, ready as botReady } from './bot.ts';
import { putGame } from './store.ts';
import { moveLabels, accuracy, evalText, winPct, MATE } from './review.ts';
import { movesOf, type Color, type GameRecord } from './record.ts';
import { gameFacts } from './facts.ts';

type Scene = ReturnType<typeof createScene>;
const $ = <E extends HTMLElement>(id: string) => document.getElementById(id) as E;
const complete = (r: GameRecord, h: Move[]) => (r.analysis?.cp.length ?? 0) > h.length;

// ---- Background analysis: one engine job per position, so a bot game started meanwhile waits at most one ----
const jobs = new Map<string, { r: GameRecord; done: Promise<void> }>();
export const live = (r: GameRecord) => jobs.get(r.id)?.r ?? r; // the copy being analysed, if any
export function analyse(r: GameRecord, onStep: (r: GameRecord) => void): Promise<void> {
  const job = jobs.get(r.id);
  if (job) return job.done;
  const done = (async () => {
    const h = movesOf(r);
    if (!r.analyse || !h.length || complete(r, h)) return;
    const a = (r.analysis ??= { cp: [], best: [], cp2: [] });
    await botReady;
    for (let i = a.cp.length; i <= h.length; i++) { // picks up where an interrupted run stopped
      const g = new Chess(i ? h[i - 1].after : h[0].before);
      if (g.isGameOver()) { a.cp[i] = g.isCheckmate() ? (g.turn() === 'w' ? -MATE : MATE) : 0; a.best[i] = ''; a.cp2[i] = null; }
      else { const e = await analysePosition(g.fen()); a.cp[i] = e.cp; a.best[i] = e.best; a.cp2[i] = e.cp2; }
      onStep(r);
    }
    await putGame(structuredClone(r));
  })().finally(() => jobs.delete(r.id));
  jobs.set(r.id, { r, done });
  return done;
}

// Accuracy of one side in a fully analysed game, else null.
export function accuracyOf(r: GameRecord, side: Color, h = movesOf(r)) {
  if (!complete(r, h)) return null;
  const l = moveLabels(r.analysis!, h);
  return accuracy(h.flatMap((m, i) => (m.color === side && l[i] ? [l[i]!.lost] : [])));
}

// extra: the opening's name and the review tip for a game, worked out by main from the book and the current tips.
type Extra = { opening?: string; tip?: { ply: number; text: string } | null };
export function createReview(scene: Scene, status: (s: string) => void, onPractise: (cardId: string) => void, extra: (r: GameRecord) => Promise<Extra>) {
  let more: Extra = {};
  let facts: { r: GameRecord; all: ReturnType<typeof gameFacts> } | null = null; // per-move facts of the game on screen, once analysed
  let r: GameRecord | null = null, h: Move[] = [], ply = 0, waiting = 0, q: Promise<unknown> = Promise.resolve();
  const list = $('moveList'), bar = $('evalBar');
  const run = (job: () => Promise<void>) => { waiting++; q = q.then(job).catch((e) => console.error('review', e)).finally(() => waiting--); };

  function open(rec: GameRecord) {
    run(async () => {
      r = live(rec); h = movesOf(r); ply = 0;
      const side = r.player ?? 'w';
      scene.reset(h[0]?.before); scene.setSide(side); scene.setCheck(null);
      bar.hidden = !r.analyse; bar.classList.toggle('flip', side === 'b');
      list.textContent = '';
      h.forEach((m, i) => {
        if (m.color === 'w' || i === 0) list.append(Object.assign(document.createElement('span'), { className: 'num', textContent: `${m.before.split(' ')[5]}${m.color === 'w' ? '.' : '…'}` }));
        const b = Object.assign(document.createElement('button'), { type: 'button', textContent: m.san });
        b.onclick = () => go(() => i + 1);
        list.append(b);
      });
      more = {}; $('rvTip').hidden = true;
      await step(h.length, false);
      mark(); show(); addExtra(r);
      analyse(r, refresh).then(() => addExtra(r!)).catch((e) => console.error('analysis', e));
    });
  }
  // At most one tip, pointing at a move in this game (coaching-spec "In the post-game review").
  async function addExtra(rec: GameRecord) {
    const x = await extra(rec).catch(() => ({}) as Extra);
    if (rec !== r) return;
    more = x; mark();
    const b = $('rvTip');
    b.hidden = !x.tip; b.textContent = x.tip?.text ?? '';
    b.onclick = () => go(() => x.tip!.ply + 1);
  }
  function close() { r = null; bar.hidden = true; $('rvPractise').hidden = true; $('rvTip').hidden = true; scene.hideHint(); scene.setCheck(null); }

  // Called after each analysed position; redraws only if that game is the one on screen.
  function refresh(rec: GameRecord) { if (rec === r) { mark(); if (!waiting) show(); } }

  // Move to position k. One step plays at normal speed with sound; a jump (or a step while others queue) is instant.
  // `to` is worked out when the step runs, so quick taps of Forward each move one on.
  function go(to: (ply: number) => number) { run(async () => { if (r) { await step(Math.max(0, Math.min(h.length, to(ply))), waiting === 1); show(); } }); }
  async function step(k: number, animate: boolean) {
    animate &&= Math.abs(k - ply) === 1;
    scene.hideHint(); scene.setCheck(null); $('rvPractise').hidden = true;
    if (k === 0 && ply > 1) { scene.reset(h[0]?.before); ply = 0; return; }
    // One at a time: the scene steps its timelines newest first, so overlapping instant moves would end in the wrong order.
    while (ply < k) {
      const m = h[ply++], other = m.color === 'w' ? 'b' : 'w';
      const plan = planMove(m, { speed: animate ? undefined : 0, check: /[+#]/.test(m.san),
        slot: m.captured ? scene.slotFor(m.color, m.captured) : undefined, pawnSlot: m.promotion ? scene.slotFor(other, 'p') : undefined });
      if (animate) playCues(plan.cues);
      await scene.play(plan, m);
    }
    while (ply > k) {
      const m = h[--ply], plan = reversePlan(planMove(m, scene.lastSlots()), animate ? 0.8 : 0);
      if (animate) playCues(plan.cues);
      await scene.undo(plan);
    }
  }

  // Quality marks in the move list (ui-kit: shape as well as colour, so colour is never the only signal).
  function mark() {
    const l = r?.analysis ? moveLabels(r.analysis, h) : [];
    list.querySelectorAll('button').forEach((b, i) => {
      const x = l[i]; b.className = x?.label ?? ''; b.ariaCurrent = i === ply - 1 ? 'step' : null;
      b.ariaLabel = x ? `${h[i].san}, ${x.label}` : h[i].san; b.title = x?.label ?? '';
    });
    const acc = (c: Color) => accuracyOf(r!, c, h), [w, bl] = [acc('w'), acc('b')], hd = new Chess(); hd.loadPgn(r!.pgn);
    const head = hd.getHeaders();
    $('rvSummary').textContent = `${new Date(r!.date).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })} · ${r!.result === '*' ? r!.how || 'unfinished' : r!.result}`
      + (more.opening ? ` · ${more.opening}` : '')
      + (w != null && bl != null ? ` · Accuracy: ${head.White ?? 'White'} ${w}%, ${head.Black ?? 'Black'} ${bl}%` : '');
  }

  // Board extras for the current position: check glow, eval bar, the move's label, and a better move as an arrow.
  function show() {
    if (!r) return;
    list.querySelectorAll('button').forEach((b, i) => { b.ariaCurrent = i === ply - 1 ? 'step' : null; });
    list.querySelector<HTMLElement>('[aria-current]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    const a = r.analysis, g = new Chess(ply ? h[ply - 1].after : h[0]?.before);
    if (g.inCheck()) scene.setCheck(g.findPiece({ type: 'k', color: g.turn() })[0]);
    const cp = a?.cp[ply];
    $('evalFill').style.height = `${cp == null ? 50 : winPct(cp)}%`;
    $('evalText').textContent = cp == null ? '…' : evalText(cp);
    // Your mistakes and missed winning moves are Practice cards (stats.ts practiceCards).
    if (r.player && complete(r, h) && facts?.r !== r) facts = { r, all: gameFacts(r, h) };
    const f = ply && facts?.r === r ? facts.all?.[ply - 1] : undefined;
    const card = f && f.color === r.player && (f.label === 'mistake' || f.label === 'blunder' || (f.chance && !f.found));
    $('rvPractise').hidden = !card;
    const cardId = `${r.id}:${ply - 1}`; // fixed now, so a tap during a later step still means this move
    $('rvPractise').onclick = () => onPractise(cardId);
    if (!ply) { status(h.length ? 'Start of the game' : 'No moves in this game'); return; }
    const m = h[ply - 1], x = a ? moveLabels(a, h)[ply - 1] : null, best = a?.best[ply - 1];
    let text = `${m.before.split(' ')[5]}${m.color === 'w' ? '.' : '…'} ${m.san}`;
    if (x) text += ` · ${x.label}`;
    if (x && (x.label === 'mistake' || x.label === 'blunder') && best) {
      scene.showHint(best.slice(0, 2), best.slice(2, 4));
      text += `. Better was ${new Chess(m.before).move({ from: best.slice(0, 2), to: best.slice(2, 4), promotion: best[4] }).san}`;
    }
    if (r.analyse && a && !complete(r, h)) text += ` · analysing ${a.cp.length} of ${h.length + 1}`;
    else if (r.analyse && !a) text += ' · analysing';
    status(text);
  }

  addEventListener('keydown', (e: KeyboardEvent) => {
    if (!r || (e.target as HTMLElement).closest('dialog, input, select, textarea')) return;
    const to = ({ ArrowLeft: (p: number) => p - 1, ArrowRight: (p: number) => p + 1, Home: () => 0, End: () => h.length } as Record<string, (p: number) => number>)[e.key];
    if (to) { e.preventDefault(); go(to); }
  });
  $('rvStart').onclick = () => go(() => 0);
  $('rvPrev').onclick = () => go((p) => p - 1);
  $('rvNext').onclick = () => go((p) => p + 1);
  $('rvEnd').onclick = () => go(() => h.length);
  return { open, close, refresh };
}
