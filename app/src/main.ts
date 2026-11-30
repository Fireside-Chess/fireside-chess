// Fireside Chess: one board, real motion and sound, the eight bots and pass and play, a clock, undo and hints in
// casual games, premoves, games saved on the device, a tuning drawer and a "felt human" rating (docs/PLANS.md).
import { Chess, type Move } from 'chess.js';
import { createScene } from './scene.ts';
import { planMove, planReturn, reversePlan, premoveTargets, sq as sqVec } from './motion.ts';
import { tokens, SPEEDS } from './tokens.ts';
import { loadSounds, play, playCues, unlockAudio, resetGameSounds } from './sound.ts';
import { LEVELS, ready as botReady, newGame as botNewGame, botMove, stats as botStats, hint as botHint } from './bot.ts';
import { movesOf, pgnWithClocks, undoPlies, outcome, validRecords, type Color, type GameRecord, type Mode } from './record.ts';
import { putGame, getGame, allGames } from './store.ts';
import { createReview, analyse, accuracyOf, live } from './review-screen.ts';
import { createPractice } from './practice.ts';
import { renderInsights } from './insights-screen.ts';
import { practiceCards, insights, summarise, type Filter } from './stats.ts';
import { loadBook, openingOf } from './openings.ts';
import { tipsFor, pickTips, dismiss, reviewTip, emptyState, type TipState } from './tips.ts';

const $ = <E extends HTMLElement>(id: string) => document.getElementById(id) as E;
const other = (c: Color): Color => (c === 'w' ? 'b' : 'w');
const status = (s: string) => { $('status').textContent = s; };

// ---- Tuned tokens survive reloads ----
const SPEC = { ...tokens };
Object.assign(tokens, JSON.parse(localStorage.getItem('fireside.tokens') || '{}'));
const saveTokens = () => localStorage.setItem('fireside.tokens', JSON.stringify(tokens));

// ---- Game state ----
// you: your side vs the bot; owner: the device owner's side in pass and play (null = neither);
// viewer: the side the camera sits behind. epoch changes on new game and undo, so stale awaits drop out.
let chess = new Chess(), mode: Mode = 'bot', you: Color = 'w', owner: Color | null = 'w', viewer: Color = 'w';
let epoch = 0, busy = false, over = false, turning = false, resumePaused = false, away = false; // away: on the review, Insights or Practice screen
let premove: { from: string; to: string } | null = null;
let rec: GameRecord | null = null;
const clock = { on: false, ms: { w: 0, b: 0 }, inc: 0, side: null as Color | null, t: 0 };
const casual = () => !clock.on;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const sideName = (c: Color) => (c === 'w' ? 'White' : 'Black');
const premoving = () => mode === 'bot' && clock.on && chess.turn() !== you;

const scene = createScene($('stage'), {
  canPick: (sq) => {
    if (practice.on()) return practice.canPick(sq);
    const p = chess.get(sq as any);
    if (busy || over || turning || away || !p) return false;
    if (mode === 'pass') return p.color === chess.turn();
    return p.color === you && (chess.turn() === you || premoving());
  },
  targets: (sq) => {
    if (practice.on()) return practice.targets(sq);
    if (!premoving()) return chess.moves({ square: sq as any, verbose: true }).map((m) => ({ to: m.to, capture: !!m.captured }));
    const p = chess.get(sq as any)!;
    return premoveTargets(sq, p.type, p.color).map((to) => ({ to, capture: chess.get(to as any)?.color === other(you) }));
  },
  onPickup: () => play('pickup', 0, 0.4),
  onReturn: (from, drag) => { const p = scene.pieceAt(from)!; const plan = planReturn(drag, from, p.type); playCues(plan.cues); scene.playReturn(plan, from); },
  onTapOff: () => { if (premove) { premove = null; scene.setGhost(null); } },
  onMove: async (from, to, how) => {
    if (practice.on()) return practice.move(from, to, how);
    if (premoving()) { // keep it: the piece goes home and a ghost waits on the target square
      const v = sqVec(from), p = scene.pieceAt(from)!;
      const plan = planReturn(how.drag ?? { x: v.x, y: how.fromY ?? 0, z: v.z }, from, p.type);
      playCues(plan.cues); scene.playReturn(plan, from);
      premove = { from, to }; scene.setGhost(premove);
      return;
    }
    const legal = chess.moves({ square: from as any, verbose: true }).filter((m) => m.to === to);
    if (!legal.length) return;
    const promotion = legal[0].promotion ? await pickPromotion() : undefined;
    commit(chess.move({ from, to, promotion }), how, 'hand');
  },
});

const autoQueen = $<HTMLInputElement>('autoQueen');
autoQueen.checked = localStorage.getItem('fireside.autoQueen') === '1';
autoQueen.onchange = () => localStorage.setItem('fireside.autoQueen', autoQueen.checked ? '1' : '0');
function pickPromotion(): Promise<string> {
  if (autoQueen.checked) return Promise.resolve('q');
  const d = $<HTMLDialogElement>('promo');
  d.showModal();
  return new Promise((res) => d.addEventListener('close', () => res(d.returnValue || 'q'), { once: true }));
}

const kingSq = (c: Color) => chess.findPiece({ type: 'k', color: c })[0];

// ---- Saving: the record is rewritten after every move, so a closed tab loses nothing ----
function save() {
  if (!rec) return;
  rec.pgn = pgnWithClocks(chess, rec.clocks);
  putGame(structuredClone(rec)).catch((e) => status(`Could not save the game: ${e}`));
}

async function commit(m: Move, how: { drag?: { x: number; y: number; z: number }; fromY?: number }, by: 'hand' | 'bot' | 'premove') {
  const id = epoch;
  busy = true;
  scene.setCheck(null); scene.hideHint();
  pressClock(m.color);
  if (clock.on) rec!.clocks.push(clock.ms[m.color]);
  // Premoves play at Instant; under 10 s on the mover's clock, moves play at Brisk (motion-spec "Move speed").
  const speed = by === 'premove' ? 0 : clock.on && clock.ms[m.color] < 10000 ? Math.min(tokens.speed, SPEEDS.Brisk) : undefined;
  const plan = planMove(m, {
    ...how, bot: by === 'bot', check: chess.inCheck(), timed: clock.on, speed,
    slot: m.captured ? scene.slotFor(m.color, m.captured) : undefined,
    pawnSlot: m.promotion ? scene.slotFor(other(m.color), 'p') : undefined,
  });
  playCues(plan.cues);
  if (chess.inCheck()) { const k = kingSq(chess.turn()); setTimeout(() => id === epoch && scene.setCheck(k), plan.contact); }
  await scene.play(plan, m);
  if (id !== epoch) return;
  save();
  busy = false;
  if (chess.isGameOver()) return endGame();
  nextTurn();
}

function nextTurn() {
  if (mode === 'pass') return passTurn();
  if (chess.turn() !== you) return botTurn();
  if (premove) {
    const pm = premove, legal = chess.moves({ square: pm.from as any, verbose: true }).find((x) => x.to === pm.to);
    premove = null; scene.setGhost(null);
    if (legal) return commit(chess.move({ from: pm.from, to: pm.to, promotion: legal.promotion ? 'q' : undefined }), {}, 'premove');
  }
  status('Your move');
}

async function botTurn() {
  const id = epoch;
  status('The bot is thinking…');
  await botReady;
  const r = await botMove(chess, clock.on ? clock.ms[other(you)] : undefined);
  if (id !== epoch || over) return;
  if (r.resign) return endGame('resignation', other(you));
  commit(chess.move({ from: r.uci.slice(0, 2), to: r.uci.slice(2, 4), promotion: r.uci[4] }), {}, 'bot');
}

// ---- Pass and play: the camera walks round to the player to move (motion-spec "Two-player turning camera") ----
const camSel = $<HTMLSelectElement>('camMode');
camSel.value = localStorage.getItem('fireside.camMode') ?? 'turn';
camSel.onchange = () => localStorage.setItem('fireside.camMode', camSel.value);
const clocks = [$('clockTop'), $('clockBottom')];
async function passTurn() {
  const next = chess.turn(), id = epoch;
  status(`${sideName(next)} to move`);
  if (camSel.value === 'fixed') return startClock(next);
  turning = true;
  await sleep(250);
  if (id !== epoch) return;
  const dur = camSel.value === 'fast' ? 1000 : 1600, t = scene.turnTo(next, dur, reduced());
  t.at(0.5 - 300 / dur).then(() => { if (id === epoch) clocks.forEach((c) => c.classList.add('fade')); });
  t.at(0.5).then(() => { if (id === epoch) viewer = next; clocks.forEach((c) => c.classList.remove('fade')); });
  t.at(0.7).then(() => { if (id === epoch) turning = false; });   // the next player may touch a piece
  t.at(1).then(() => { if (id === epoch) startClock(next); });     // the turn costs no one time
}
function startClock(c: Color) {
  if (!clock.on || over || clock.side || chess.turn() !== c) return;
  clock.side = c; clock.t = performance.now();
}

// ---- Clock: switches on release; increment added to the side that just moved ----
function pressClock(mover: Color) {
  if (!clock.on) return;
  const now = performance.now();
  if (clock.side) { clock.ms[clock.side] -= now - clock.t; clock.ms[mover] += clock.inc; }
  // In pass and play the next clock waits for the camera (startClock).
  clock.side = mode === 'pass' && camSel.value !== 'fixed' ? null : other(mover); clock.t = now;
}
const fmt = (ms: number) => {
  ms = Math.max(0, ms);
  if (ms < 10000) return (ms / 1000).toFixed(1);
  const s = Math.ceil(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};
setInterval(() => {
  if (!clock.on || away) return;
  const left = (c: Color) => clock.ms[c] - (clock.side === c && !over ? performance.now() - clock.t : 0);
  for (const [el, c] of [[$('clockBottom'), viewer], [$('clockTop'), other(viewer)]] as const) {
    const ms = left(c); el.textContent = fmt(ms);
    el.classList.toggle('active', clock.side === c && !over); el.classList.toggle('low', ms < 10000);
  }
  if (!over && clock.side && left(clock.side) <= 0) endGame('time', clock.side);
}, 100);
// A resumed game's clock waits for the first touch.
addEventListener('pointerdown', () => {
  if (!resumePaused) return;
  resumePaused = false;
  startClock(chess.turn());
});

// ---- Undo and hints, casual (untimed) games only ----
async function undo() {
  if (busy || turning || over || !casual() || !rec) return;
  const n = undoPlies(mode, chess.turn(), you, chess.history().length);
  if (!n) return;
  const id = ++epoch; // drops a bot that is still thinking
  busy = true; scene.clearSelection(); scene.setCheck(null); scene.hideHint();
  for (let i = 0; i < n; i++) {
    const m = chess.undo()!, plan = reversePlan(planMove(m, scene.lastSlots()));
    playCues(plan.cues);
    await scene.undo(plan);
    if (id !== epoch) return;
  }
  rec.undos++; save();
  busy = false;
  if (chess.inCheck()) scene.setCheck(kingSq(chess.turn()));
  nextTurn();
}
async function hint() {
  if (busy || turning || over || !casual() || (mode === 'bot' && chess.turn() !== you) || !rec) return;
  const fen = chess.fen();
  status('Looking for a move…');
  await botReady;
  const uci = await botHint(fen);
  if (chess.fen() !== fen || over) return;
  scene.showHint(uci.slice(0, 2), uci.slice(2, 4));
  rec.hints++; save();
  status(mode === 'pass' ? `${sideName(chess.turn())} to move` : 'Your move');
}
$('undo').onclick = undo;
$('hint').onclick = hint;

// ---- Game end: the losing king tips over; a draw glows ----
const DRAWS: Record<string, string> = { stalemate: 'Stalemate', repetition: 'Threefold repetition', 'insufficient material': 'Insufficient material', 'fifty moves': 'Fifty-move rule' };
let result = { title: '', sub: '' };
function endGame(reason?: 'resignation' | 'time', loser?: Color) {
  if (over) return;
  over = true; busy = false; turning = false; premove = null; scene.setGhost(null); scene.clearSelection(); scene.hideHint();
  const o = outcome(chess, reason, loser);
  const name = (c: Color) => (mode === 'pass' ? sideName(c) : c === you ? 'You' : 'The bot');
  if (o.loser) {
    const why = o.how === 'resignation' ? `${name(o.loser)} resigned` : o.how === 'time' ? `${name(o.loser)} lost on time` : 'Checkmate';
    result = { title: mode === 'pass' ? `${sideName(other(o.loser))} wins` : o.loser === you ? 'The bot wins' : 'You win', sub: why };
    scene.tipKing(kingSq(o.loser), () => { play('capture', 0, 0.9, 'k', { rate: 0.85 }); play('win', 400); });
  } else {
    result = { title: 'Draw', sub: DRAWS[o.how] };
    scene.drawGlow([kingSq('w'), kingSq('b')]); play('draw');
  }
  status(`${result.title}: ${result.sub}`);
  if (rec) {
    chess.setHeader('Result', o.result); Object.assign(rec, { result: o.result, how: o.how, ended: new Date().toISOString() }); save();
    analyse(rec, review.refresh).catch((e) => console.error('analysis', e)); // in the background, ready for review
  }
  const id = epoch;
  setTimeout(() => { if (id === epoch) showEnd(); }, 2200);
}

// ---- End card: "felt human" rating, saved with the game ----
async function showEnd() {
  const n = Math.ceil(chess.history().length / 2);
  $('endTitle').textContent = result.title;
  $('endSub').textContent = `${result.sub} · ${mode === 'pass' ? 'Pass and play' : `${LEVELS[level()].name} bot`} · ${n} move${n === 1 ? '' : 's'}`;
  $('feltSet').hidden = mode === 'pass';
  ($('note') as HTMLTextAreaElement).value = '';
  document.querySelectorAll<HTMLInputElement>('input[name=felt]').forEach((r) => { r.checked = false; });
  $<HTMLDialogElement>('end').showModal();
  $('savedCount').textContent = `${(await allGames()).length} games saved on this device`;
}
$('end').addEventListener('close', () => {
  const how = $<HTMLDialogElement>('end').returnValue;
  if ((how !== 'save' && how !== 'review') || !rec) return;
  const felt = document.querySelector<HTMLInputElement>('input[name=felt]:checked')?.value;
  Object.assign(rec, { feltHuman: felt ? +felt : null, note: ($('note') as HTMLTextAreaElement).value.trim(), speed: tokens.speed },
    mode === 'bot' ? { keptMistakes: botStats().keptMistakes } : {});
  save();
  if (how === 'review') openReview(rec);
});
// The clipboard API needs HTTPS; over plain Wi-Fi (http://192.168...) fall back to the old copy command.
async function copyText(text: string, btn: HTMLElement) {
  try { await navigator.clipboard.writeText(text); }
  catch {
    const ta = Object.assign(document.createElement('textarea'), { value: text, readOnly: true });
    btn.closest('dialog, aside, body')!.append(ta); ta.select(); ta.setSelectionRange(0, text.length);
    const ok = document.execCommand('copy'); ta.remove();
    if (!ok) { btn.textContent = 'Copy failed'; return; }
  }
  btn.textContent = 'Copied';
}
$('copyAll').onclick = async () => copyText(JSON.stringify({ ua: navigator.userAgent, results: await allGames(), tokens }, null, 1), $('copyAll'));

// ---- Review: the saved-games list, and leaving the game for the review screen and coming back ----
const review = createReview(scene, status, (id) => openPractice(id), async (r) => {
  const book = await loadBook(), opening = openingOf(movesOf(r), book)?.name;
  if (r.how === 'abandoned' || r.result === '*') return { opening };
  const g = summarise(r, book);
  return { opening, tip: g ? reviewTip((await coaching()).tips, g.mine) : null };
});
const practice = createPractice(scene, status, pickPromotion);
async function showGames() {
  const ol = $('gameList'), games = (await allGames()).filter((g) => g.how || g.result !== '*').sort((a, b) => b.date.localeCompare(a.date));
  ol.textContent = '';
  if (!games.length) ol.append(Object.assign(document.createElement('li'), { textContent: 'No finished games yet.' }));
  for (const saved of games) {
    const g = live(saved), acc = g.player ? accuracyOf(g, g.player) : null;
    const res = g.how === 'abandoned' ? 'Left unfinished' : g.result === '1/2-1/2' ? 'Draw'
      : !g.player ? (g.result === '1-0' ? 'White won' : 'Black won') : (g.result === '1-0') === (g.player === 'w') ? 'Won' : 'Lost';
    const b = Object.assign(document.createElement('button'), { type: 'button', textContent: [
      new Date(g.date).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }),
      g.mode === 'bot' ? `Bot ${g.level} · ${g.bot}` : 'Pass and play', res, acc != null ? `${acc}%` : '',
    ].filter(Boolean).join(' · ') });
    b.onclick = () => { $<HTMLDialogElement>('games').close(); openReview(g); };
    const li = document.createElement('li'); li.append(b); ol.append(li);
  }
  $<HTMLDialogElement>('games').showModal();
}
// Leave the game for one of the away screens. The game is saved after every move, so coming back resumes it.
const PANELS = ['review', 'insights', 'practice'] as const;
function goAway(panel: (typeof PANELS)[number]) {
  if (busy || turning) return false; // let a move or the camera walk finish, so the game is saved as it stands
  epoch++; away = true; premove = null;
  scene.setGhost(null); scene.clearSelection(); review.close(); practice.close();
  document.body.classList.add('away');
  PANELS.forEach((p) => { $(p).hidden = p !== panel; });
  return true;
}
function backToPlay() {
  review.close(); practice.close(); away = false;
  document.body.classList.remove('away'); PANELS.forEach((p) => { $(p).hidden = true; });
  if (rec && !over && !rec.how && chess.history().length) resume(rec); else newGame();
}
function openReview(r: GameRecord) { if (goAway('review')) review.open(r); }
async function openPractice(first?: string) {
  if (!goAway('practice')) return;
  practice.open(practiceCards((await allGames()).map(live)), first);
}
const insFilter = $<HTMLSelectElement>('insFilter');
// Tips over every eligible game, picked and kept by the rules in tips.ts; their state lives in localStorage.
// ponytail: recomputes every game's facts each time; cache per game if Insights gets slow past a few hundred games.
const TIPS = 'fireside.tips';
const tipState = (): TipState => ({ ...emptyState(), ...JSON.parse(localStorage.getItem(TIPS) || '{}') });
async function coaching() {
  const book = await loadBook(), ins = insights((await allGames()).map(live), 'all', book);
  const picked = pickTips(tipsFor({ s: ins.now, games: ins.games }), tipState(), new Date(), ins.all.length);
  localStorage.setItem(TIPS, JSON.stringify(picked.state));
  return picked;
}
async function renderAll() {
  renderInsights((await allGames()).map(live), insFilter.value as Filter, await loadBook(), await coaching(), {
    review: openReview, practise: () => openPractice(),
    dismiss: (id) => { localStorage.setItem(TIPS, JSON.stringify(dismiss(tipState(), id, new Date()))); renderAll(); },
  });
}
async function showInsights() {
  if (!$('insights').hidden || goAway('insights')) await renderAll();
  catchUp();
}
// Finished games not analysed yet (imported, or the tab closed first) are analysed while Insights is open.
let catchingUp = false;
async function catchUp() {
  if (catchingUp) return;
  catchingUp = true;
  const todo = (await allGames()).filter((g) => g.analyse && g.result !== '*' && g.how !== 'abandoned' && (g.analysis?.cp.length ?? 0) <= movesOf(g).length);
  for (const [k, r] of todo.entries()) {
    if ($('insights').hidden) break;
    $('insAnalysing').textContent = `Analysing ${todo.length - k} game${todo.length - k === 1 ? '' : 's'}…`;
    await analyse(r, () => {}).catch((e) => console.error('analysis', e));
    if (!$('insights').hidden) await renderAll();
  }
  $('insAnalysing').textContent = '';
  catchingUp = false;
}
insFilter.onchange = showInsights;
$('gamesBtn').onclick = $('rvGames').onclick = $('insGames').onclick = showGames;
$('insightsBtn').onclick = $('rvInsights').onclick = $('pqInsights').onclick = showInsights;
$('insPractice').onclick = () => openPractice();
document.querySelectorAll<HTMLElement>('.backToPlay').forEach((b) => { b.onclick = backToPlay; });

// ---- Backup: export and import every game as one JSON file ----
$('export').onclick = async () => {
  const a = Object.assign(document.createElement('a'), {
    href: URL.createObjectURL(new Blob([JSON.stringify(await allGames(), null, 1)], { type: 'application/json' })),
    download: `fireside-games-${new Date().toISOString().slice(0, 10)}.json`,
  });
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};
$<HTMLInputElement>('importFile').onchange = async (e) => {
  const input = e.target as HTMLInputElement, file = input.files?.[0], msg = $('dataMsg');
  input.value = '';
  if (!file) return;
  let data: unknown;
  try { data = JSON.parse(await file.text()); } catch { msg.textContent = 'That file is not a games backup.'; return; }
  let added = 0;
  const games = validRecords(data);
  for (const g of games) if (!(await getGame(g.id))) { await putGame(g); added++; }
  msg.textContent = `Imported ${added} game${added === 1 ? '' : 's'}${games.length - added ? `, ${games.length - added} already here` : ''}.`;
};

// ---- Controls ----
const levelSel = $<HTMLSelectElement>('level'), modeSel = $<HTMLSelectElement>('mode'), colorSel = $<HTMLSelectElement>('color');
const ownerSel = $<HTMLSelectElement>('owner'), timeSel = $<HTMLSelectElement>('time');
LEVELS.forEach((l, i) => levelSel.add(new Option(`${i + 1} · ${l.name}`, String(i))));
levelSel.value = localStorage.getItem('fireside.level') ?? '2';
modeSel.value = localStorage.getItem('fireside.mode') ?? 'bot';
const level = () => +levelSel.value;
function showPickers() {
  const pass = modeSel.value === 'pass';
  $('levelLabel').hidden = $('colorLabel').hidden = pass; $('ownerLabel').hidden = !pass;
}
modeSel.onchange = showPickers; showPickers();
// Undo and Hint follow the game in play, not the pickers.
const showAids = () => { $('undo').hidden = $('hint').hidden = !casual(); };

function startRecord() {
  const tc = clock.on ? { base: clock.ms.w / 1000, inc: clock.inc / 1000 } : null;
  rec = {
    id: Date.now().toString(36) + Math.random().toString(36).slice(2, 8), v: 1, date: new Date().toISOString(),
    mode, ...(mode === 'bot' ? { level: level() + 1, bot: LEVELS[level()].name } : {}),
    player: mode === 'bot' ? you : owner, analyse: mode === 'bot' || owner != null, timeControl: tc,
    result: '*', how: '', undos: 0, hints: 0, clocks: [], pgn: '',
  };
  localStorage.setItem('fireside.current', rec.id);
}
function abandon() { // a game left mid-way is kept, marked abandoned
  if (rec && !over && chess.history().length) { Object.assign(rec, { how: 'abandoned', ended: new Date().toISOString() }); save(); }
}

function newGame() {
  abandon();
  epoch++; over = busy = turning = resumePaused = false; premove = null;
  localStorage.setItem('fireside.level', levelSel.value); localStorage.setItem('fireside.mode', modeSel.value);
  mode = modeSel.value as Mode;
  if (mode === 'bot') { const c = colorSel.value; you = c === 'r' ? (Math.random() < 0.5 ? 'w' : 'b') : (c as Color); owner = you; }
  else { owner = ownerSel.value === 'n' ? null : (ownerSel.value as Color); you = owner ?? 'w'; }
  chess = new Chess();
  const label = (c: Color) => (mode === 'bot' ? (c === you ? 'You' : `Bot ${level() + 1}`) : c === owner ? 'You' : 'Friend');
  chess.setHeader('White', label('w')); chess.setHeader('Black', label('b'));
  const [base, inc] = timeSel.value.split('+').map(Number);
  Object.assign(clock, { on: base > 0, ms: { w: base * 1000, b: base * 1000 }, inc: (inc || 0) * 1000, side: null });
  $('clockTop').hidden = $('clockBottom').hidden = !clock.on;
  startRecord(); showAids();
  viewer = mode === 'bot' ? you : camSel.value === 'fixed' ? owner ?? 'w' : 'w';
  scene.reset(); scene.setSide(viewer); resetGameSounds();
  if (mode === 'bot') botNewGame(level());
  if (mode === 'bot' && chess.turn() !== you) botTurn();
  else status(mode === 'pass' ? 'White to move' : 'Your move');
}

// Put a saved, unfinished game back on the board: moves replayed at Instant, clocks paused until a touch.
async function resume(r: GameRecord) {
  const g = new Chess(); g.loadPgn(r.pgn);
  const h = g.history({ verbose: true });
  epoch++; over = busy = turning = false; premove = null;
  rec = r; mode = r.mode; modeSel.value = mode; showPickers();
  if (mode === 'bot') { you = r.player ?? 'w'; owner = you; levelSel.value = String((r.level ?? 3) - 1); colorSel.value = you; }
  else { owner = r.player; you = owner ?? 'w'; ownerSel.value = owner ?? 'n'; }
  const tc = r.timeControl;
  timeSel.value = tc ? `${tc.base}+${tc.inc}` : '0';
  chess = new Chess(h[0]?.before);
  for (const [k, v] of Object.entries(g.getHeaders())) chess.setHeader(k, v);
  scene.reset(h[0]?.before); resetGameSounds();
  for (const hm of h) {
    const m = chess.move(hm.san);
    await scene.play(planMove(m, { speed: 0, slot: m.captured ? scene.slotFor(m.color, m.captured) : undefined, pawnSlot: m.promotion ? scene.slotFor(other(m.color), 'p') : undefined }), m);
  }
  const lastMs = (c: Color) => { for (let i = h.length - 1; i >= 0; i--) if (h[i].color === c && r.clocks[i] != null) return r.clocks[i]; return (tc?.base ?? 0) * 1000; };
  Object.assign(clock, { on: !!tc, ms: { w: lastMs('w'), b: lastMs('b') }, inc: (tc?.inc ?? 0) * 1000, side: null });
  $('clockTop').hidden = $('clockBottom').hidden = !clock.on;
  showAids();
  viewer = mode === 'bot' ? you : camSel.value === 'fixed' ? owner ?? 'w' : chess.turn();
  scene.setSide(viewer);
  if (mode === 'bot') botNewGame(level());
  if (chess.isGameOver()) return endGame();
  if (chess.inCheck()) scene.setCheck(kingSq(chess.turn()));
  if (mode === 'bot' && chess.turn() !== you) { startClock(chess.turn()); return botTurn(); }
  resumePaused = clock.on;
  status(mode === 'pass' ? `${sideName(chess.turn())} to move` : 'Your move');
}

$('new').onclick = () => newGame();
$('resign').onclick = () => { if (!over && !busy && chess.history().length) endGame('resignation', mode === 'pass' ? chess.turn() : you); };

// The feel prototype kept ratings in localStorage; move them into the games store once.
async function migrate() {
  const old = JSON.parse(localStorage.getItem('fireside.results') || '[]') as any[];
  for (const e of old) {
    if (typeof e?.pgn !== 'string') continue;
    await putGame({
      id: `legacy-${e.when}`, v: 1, date: e.when, ended: e.when, mode: 'bot', level: e.level, bot: e.bot, player: e.you, analyse: true,
      timeControl: null, result: e.result, how: String(e.how ?? '').toLowerCase(), undos: 0, hints: 0, clocks: [], pgn: e.pgn,
      feltHuman: e.feltHuman, note: e.note, keptMistakes: e.keptMistakes, speed: e.speed,
    });
  }
  localStorage.removeItem('fireside.results');
}

// ---- Tuning drawer: one slider per motion token ----
const tune = $('tune'), tuneBtn = $('tuneBtn');
tuneBtn.onclick = () => { tune.hidden = !tune.hidden; tuneBtn.setAttribute('aria-expanded', String(!tune.hidden)); };
const speedSel = $<HTMLSelectElement>('speed');
Object.entries(SPEEDS).forEach(([n, v]) => speedSel.add(new Option(n, String(v))));
speedSel.value = String(tokens.speed);
speedSel.onchange = () => { tokens.speed = +speedSel.value; saveTokens(); };
function buildSliders() {
  const box = $('sliders'); box.textContent = '';
  for (const k of Object.keys(SPEC) as (keyof typeof SPEC)[]) {
    if (k === 'speed') continue;
    const spec = SPEC[k], small = spec < 3;
    const label = document.createElement('label'), val = document.createElement('span'), input = document.createElement('input');
    input.type = 'range'; input.min = '0'; input.max = String(small ? Math.max(1, spec * 3) : spec * 3); input.step = small ? '0.005' : '5';
    input.value = String(tokens[k]); val.textContent = String(tokens[k]);
    input.oninput = () => { tokens[k] = +input.value; val.textContent = input.value; saveTokens(); };
    label.append(k, val, input); box.append(label);
  }
}
buildSliders();
$('tokReset').onclick = () => { Object.assign(tokens, SPEC); saveTokens(); speedSel.value = '1'; buildSliders(); };
$('tokCopy').onclick = () => copyText(JSON.stringify(tokens), $('tokCopy'));

// ---- Start: back into the unfinished game if there is one ----
addEventListener('pointerdown', unlockAudio);
addEventListener('pagehide', () => { if (rec && !over && chess.history().length) save(); });
loadSounds().catch((e) => console.error('sounds', e));
status('Waking the bot…');
botReady.catch((e) => status(`Bot failed to load: ${e}`));
scene.ready.then(async () => {
  await migrate().catch((e) => console.error('migrate', e));
  const id = localStorage.getItem('fireside.current'), r = id ? await getGame(id).catch(() => undefined) : undefined;
  if (r && r.result === '*' && !r.how && r.pgn) await resume(r); else newGame();
}).catch((e: unknown) => status(`The board failed to load: ${e}`));
if (import.meta.env.DEV) Object.assign(window, { __fc: { chess: () => chess, scene, newGame, undo, hint, rec: () => rec, openReview, allGames, state: () => ({ busy, over, you, mode, viewer, turning, premove, clock }) } });
