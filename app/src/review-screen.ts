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
import { whyWords } from './words.ts';
import { mark as inkMark } from './ink.ts';
import { gauge } from './insights-screen.ts';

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
const ROMAN = ['i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii', 'viii'];
const MARK: Record<string, string> = { best: '★', inaccuracy: '?!', mistake: '?', blunder: '??' }; // shape as well as colour
const NS = 'http://www.w3.org/2000/svg';
const svgEl = (tag: string, attrs: Record<string, string | number>) => {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  return e;
};
const moveNo = (m: Move) => `${m.before.split(' ')[5]}${m.color === 'w' ? '.' : '…'}`;

export function createReview(scene: Scene, onPractise: (cardId: string) => void, extra: (r: GameRecord) => Promise<Extra>) {
  let more: Extra = {};
  let facts: { r: GameRecord; all: ReturnType<typeof gameFacts> } | null = null; // per-move facts of the game on screen, once analysed
  let r: GameRecord | null = null, h: Move[] = [], ply = 0, waiting = 0, q: Promise<unknown> = Promise.resolve();
  const list = $('moveList'), bar = $('evalBar'), graph = $('rvGraph') as unknown as SVGSVGElement;
  const run = (job: () => Promise<void>) => { waiting++; q = q.then(job).catch((e) => console.error('review', e)).finally(() => waiting--); };
  const me = () => r!.player ?? 'w';

  function open(rec: GameRecord) {
    run(async () => {
      r = live(rec); h = movesOf(r); ply = 0;
      scene.reset(h[0]?.before); scene.setSide(me()); scene.setCheck(null);
      bar.hidden = !r.analyse;
      // The full scoresheet: numbered rows, white and black columns, a quality mark in the margin.
      list.textContent = '';
      h.forEach((m, i) => {
        if (m.color === 'w' || i === 0) {
          const li = document.createElement('li');
          li.append(Object.assign(document.createElement('span'), { className: 'n', textContent: m.before.split(' ')[5] + '.' }));
          if (m.color === 'b') li.append(document.createElement('span'));
          list.append(li);
        }
        const b = Object.assign(document.createElement('button'), { type: 'button', textContent: m.san });
        b.onclick = () => go(() => i + 1);
        list.lastElementChild!.append(b);
      });
      more = {}; setTab('summary');
      await step(h.length, false);
      marks(); show(); addExtra(r);
      analyse(r, refresh).then(() => addExtra(r!)).catch((e) => console.error('analysis', e));
    });
  }
  // At most one tip, pointing at a move in this game (coaching-spec "In the post-game review").
  async function addExtra(rec: GameRecord) {
    const x = await extra(rec).catch(() => ({}) as Extra);
    if (rec !== r) return;
    more = x; marks(); show();
    const b = $('rvTip');
    b.textContent = x.tip?.text ?? '';
    b.onclick = () => go(() => x.tip!.ply + 1);
  }
  function close() { r = null; bar.hidden = true; scene.hideHint(); scene.setCheck(null); }

  // Called after each analysed position; redraws only if that game is the one on screen.
  function refresh(rec: GameRecord) { if (rec === r) { marks(); if (!waiting) show(); } }

  // Move to position k. One step plays at normal speed with sound; a jump (or a step while others queue) is instant.
  // `to` is worked out when the step runs, so quick taps of Forward each move one on.
  function go(to: (ply: number) => number) { run(async () => { if (r) { await step(Math.max(0, Math.min(h.length, to(ply))), waiting === 1); show(); } }); }
  async function step(k: number, animate: boolean) {
    animate &&= Math.abs(k - ply) === 1;
    scene.hideHint(); scene.setCheck(null);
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

  // Ribbon tabs: summary (graph and counts) and moves (the scoresheet).
  function setTab(t: 'summary' | 'moves') {
    for (const [tab, page, on] of [['tabSummary', 'rvSummary', t === 'summary'], ['tabMoves', 'rvMoves', t === 'moves']] as const) {
      $(tab).ariaSelected = String(on); $(tab).tabIndex = on ? 0 : -1; $(page).hidden = !on;
    }
    if (t === 'moves') list.querySelector<HTMLElement>('[aria-current]')?.scrollIntoView({ block: 'nearest' });
  }
  $('tabSummary').onclick = () => setTab('summary');
  $('tabMoves').onclick = () => setTab('moves');
  $('tabSummary').parentElement!.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.stopPropagation(); const t = $('tabSummary').ariaSelected === 'true' ? 'moves' : 'summary';
    setTab(t); $(t === 'moves' ? 'tabMoves' : 'tabSummary').focus();
  });

  // Everything that depends on the analysis: header, gauges, the ink graph, counts and the marks on the sheet.
  function marks() {
    const l = r?.analysis ? moveLabels(r.analysis, h) : [], side = me(), them = side === 'w' ? 'b' : 'w';
    list.querySelectorAll('button').forEach((b, i) => {
      const x = l[i]; b.className = x?.label ?? ''; b.dataset.mark = x ? MARK[x.label] ?? '' : '';
      b.ariaLabel = `${moveNo(h[i])} ${h[i].san}${x ? `, ${x.label}` : ''}`;
    });
    const res = r!.how === 'abandoned' || r!.result === '*' ? 'unfinished' : r!.result === '1/2-1/2' ? 'drawn'
      : !r!.player ? (r!.result === '1-0' ? 'white won' : 'black won') : (r!.result === '1-0') === (side === 'w') ? 'won' : 'lost';
    const n = Math.ceil(h.length / 2);
    $('rvSub').textContent = [res, r!.mode === 'bot' ? `level ${ROMAN[(r!.level ?? 1) - 1]}` : 'pass and play', `${n} move${n === 1 ? '' : 's'}`, more.opening].filter(Boolean).join(' · ');
    const who = (c: Color) => (r!.player ? (c === side ? 'you' : r!.mode === 'bot' ? 'the bot' : 'your friend') : c === 'w' ? 'white' : 'black');
    gauge($('rvGaugeMe'), accuracyOf(r!, side, h), who(side));
    gauge($('rvGaugeThem'), accuracyOf(r!, them, h), who(them));
    // Counts for your moves (or White's when neither side was yours).
    const mine = l.filter((x, i) => x && h[i].color === side).map((x) => x!.label);
    const box = $('rvCounts'); box.textContent = '';
    for (const [k, word] of [['best', 'best'], ['good', 'good'], ['inaccuracy', 'inaccuracies'], ['mistake', 'mistakes'], ['blunder', 'blunders']] as const) {
      const d = Object.assign(document.createElement('div'), { className: k });
      d.append(Object.assign(document.createElement('b'), { textContent: String(mine.filter((x) => x === k).length) }), Object.assign(document.createElement('span'), { textContent: word }));
      box.append(d);
    }
    drawGraph(l);
  }

  // The ink graph: White's winning chance across the game on graph paper; your mistakes dotted, blunders ringed.
  const gx = (i: number) => 8 + (340 * i) / Math.max(1, h.length), gy = (cp: number) => 4 + (1 - winPct(cp) / 100) * 56;
  function drawGraph(l: ReturnType<typeof moveLabels>) {
    graph.textContent = '';
    const cp = r?.analysis?.cp ?? [];
    graph.append(svgEl('line', { x1: 0, y1: 32, x2: 356, y2: 32, class: 'even' }));
    if (cp.length > 1) graph.append(svgEl('polyline', { points: cp.map((c, i) => `${gx(i)},${gy(c)}`).join(' ') }));
    l.forEach((x, i) => {
      if (!x || h[i].color !== me() || (x.label !== 'mistake' && x.label !== 'blunder') || cp[i + 1] == null) return;
      graph.append(svgEl('circle', { cx: gx(i + 1), cy: gy(cp[i + 1]), r: 2.6, class: 'dot' }));
      if (x.label === 'blunder') graph.append(svgEl('ellipse', { cx: gx(i + 1), cy: gy(cp[i + 1]), rx: 9, ry: 6.5, class: 'ring', transform: `rotate(-10 ${gx(i + 1)} ${gy(cp[i + 1])})` }));
    });
    graph.append(svgEl('line', { x1: gx(ply), y1: 0, x2: gx(ply), y2: 64, class: 'now' }));
    const worst = l.findIndex((x, i) => x?.label === 'blunder' && h[i].color === me());
    graph.ariaLabel = `Winning chances over the game${cp.length > 1 ? '' : ', still being analysed'}${worst >= 0 ? `. Biggest slip: ${moveNo(h[worst])} ${h[worst].san}` : ''}. Tap to jump to a move.`;
  }
  graph.addEventListener('click', (e) => {
    const b = graph.getBoundingClientRect(), x = ((e.clientX - b.left) / b.width) * 356;
    go(() => Math.round(((x - 8) / 340) * h.length));
  });

  // The current move: board extras, the move card, the brass eval rule and the scoresheet's ink mark.
  function show() {
    if (!r) return;
    list.querySelectorAll('.ink').forEach((x) => x.remove());
    list.querySelectorAll('button').forEach((b, i) => { b.ariaCurrent = i === ply - 1 ? 'step' : null; });
    const cur = list.querySelector<HTMLElement>('[aria-current]');
    if (cur) { inkMark(cur, 'line'); cur.scrollIntoView({ block: 'nearest' }); }
    graph.querySelector('.now')?.setAttribute('x1', String(gx(ply))); graph.querySelector('.now')?.setAttribute('x2', String(gx(ply)));
    const a = r.analysis, g = new Chess(ply ? h[ply - 1].after : h[0]?.before);
    if (g.inCheck()) scene.setCheck(g.findPiece({ type: 'k', color: g.turn() })[0]);
    // The rule reads from your side: the marker to the right when you are better.
    const cp = a?.cp[ply], you = me() === 'w' ? 1 : -1;
    bar.style.setProperty('--at', `${cp == null ? 50 : winPct(you * cp)}%`);
    $('evalText').textContent = cp == null ? '…' : evalText(you * cp);
    if (r.player && complete(r, h) && facts?.r !== r) facts = { r, all: gameFacts(r, h) };
    const f = ply && facts?.r === r ? facts.all?.[ply - 1] : undefined;
    // Your mistakes and missed winning moves are Practice cards (stats.ts practiceCards).
    const isCard = !!f && f.color === r.player && (f.label === 'mistake' || f.label === 'blunder' || (!!f.chance && !f.found));
    const cardId = `${r.id}:${ply - 1}`; // fixed now, so a tap during a later step still means this move
    $('rvPractise').hidden = !isCard; $('rvPractise').onclick = () => onPractise(cardId);
    $('rvBest').hidden = true; $('mvChance').textContent = ''; $('mvLabel').textContent = ''; $('mvLabel').className = '';
    const pending = r.analyse && !complete(r, h) ? ` Analysing, ${a?.cp.length ?? 0} of ${h.length + 1} positions.` : '';
    if (!ply) {
      $('mvSan').textContent = h.length ? 'The start' : 'No moves';
      $('mvWhy').textContent = (more.opening ? `${more.opening}.` : 'Step through the game, or tap the graph.') + pending;
      $('rvTip').hidden = !more.tip;
      return;
    }
    const m = h[ply - 1], x = a ? moveLabels(a, h)[ply - 1] : null, best = a?.best[ply - 1];
    $('mvSan').textContent = `${moveNo(m)} ${m.san}${x ? MARK[x.label]?.replace('★', '') ?? '' : ''}`;
    if (x) { $('mvLabel').textContent = x.label; $('mvLabel').className = x.label; }
    if (x && a) { const s = m.color === 'w' ? 1 : -1; $('mvChance').textContent = `winning chance ${Math.round(winPct(s * a.cp[ply - 1]))}% → ${Math.round(winPct(s * a.cp[ply]))}%`; }
    let why = f ? whyWords(f, m, a?.best[ply], m.color === r.player) ?? '' : '';
    if (x && best && (x.label === 'inaccuracy' || x.label === 'mistake' || x.label === 'blunder')) {
      const san = new Chess(m.before).move({ from: best.slice(0, 2), to: best.slice(2, 4), promotion: best[4] }).san;
      why += `${why ? ' ' : ''}Best was ${moveNo(m)} ${san}.`;
      $('rvBest').hidden = false;
      $('rvBest').onclick = () => scene.showHint(best.slice(0, 2), best.slice(2, 4));
    } else if (x?.label === 'best') why ||= 'The engine’s first choice.';
    $('mvWhy').textContent = why + pending;
    $('rvTip').hidden = !more.tip || !!why; // the game's tip fills the card when this move has nothing to say
  }

  addEventListener('keydown', (e: KeyboardEvent) => {
    if (!r || (e.target as HTMLElement).closest('dialog, input, select, textarea, [role=tablist]')) return;
    const to = ({ ArrowLeft: (p: number) => p - 1, ArrowRight: (p: number) => p + 1, Home: () => 0, End: () => h.length } as Record<string, (p: number) => number>)[e.key];
    if (to) { e.preventDefault(); go(to); }
  });
  $('rvStart').onclick = () => go(() => 0);
  $('rvPrev').onclick = () => go((p) => p - 1);
  $('rvNext').onclick = () => go((p) => p + 1);
  $('rvEnd').onclick = () => go(() => h.length);
  return { open, close, refresh };
}
