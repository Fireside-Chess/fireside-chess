// Fireside Chess: one board, real motion and sound, the eight bots and pass and play, a clock, undo and hints in
// casual games, premoves, games saved on the device, a tuning drawer and a "felt human" rating (docs/PLANS.md).
import { Chess, type Move } from 'chess.js';
import { createScene } from './scene.ts';
import { planMove, planReturn, reversePlan, premoveTargets, sq as sqVec, pref } from './motion.ts';
import { tokens, SPEEDS } from './tokens.ts';
import { loadSounds, play, playCues, unlockAudio, resetGameSounds, audio, updateRoom, feel } from './sound.ts';
import { inkRow, mark } from './ink.ts';
import { LEVELS, ready as botReady, newGame as botNewGame, botMove, stats as botStats, hint as botHint } from './bot.ts';
import { movesOf, pgnWithClocks, undoPlies, outcome, validRecords, type Color, type GameRecord, type Mode } from './record.ts';
import { putGame, getGame, allGames } from './store.ts';
import { createReview, analyse, accuracyOf, live } from './review-screen.ts';
import { createPractice } from './practice.ts';
import { renderInsights } from './insights-screen.ts';
import { practiceCards, insights, summarise, type Filter } from './stats.ts';
import { loadBook, openingOf } from './openings.ts';
import { tipsFor, pickTips, dismiss, reviewTip, emptyState, type TipState } from './tips.ts';
import { moveWords, PIECE } from './words.ts';

const $ = <E extends HTMLElement>(id: string) => document.getElementById(id) as E;
const other = (c: Color): Color => (c === 'w' ? 'b' : 'w');
const say = (s: string) => { $('say').textContent = s; }; // read out by screen readers
// A paper slip: a short note that slides out for a few seconds.
let slipTimer = 0;
function slip(s: string, ms = 3000) {
  const el = $('slip'); el.textContent = s; el.classList.add('show');
  clearTimeout(slipTimer); slipTimer = window.setTimeout(() => el.classList.remove('show'), ms);
}

// ---- Tuned tokens survive reloads ----
const SPEC = { ...tokens };
Object.assign(tokens, JSON.parse(localStorage.getItem('fireside.tokens') || '{}'));
const saveTokens = () => localStorage.setItem('fireside.tokens', JSON.stringify(tokens));

// ---- Game state ----
// you: your side vs the bot; owner: the device owner's side in pass and play (null = neither);
// viewer: the side the camera sits behind. epoch changes on new game and undo, so stale awaits drop out.
let chess = new Chess(), mode: Mode = 'bot', you: Color = 'w', owner: Color | null = 'w', viewer: Color = 'w';
let epoch = 0, busy = false, over = false, turning = false, resumePaused = false, away = true; // away: on Home, review, Insights or Practice
let premove: { from: string; to: string } | null = null;
let rec: GameRecord | null = null;
const clock = { on: false, ms: { w: 0, b: 0 }, inc: 0, side: null as Color | null, t: 0 };
const casual = () => !clock.on;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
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

// ---- Keyboard play: arrows move a gilt frame over the board, Enter or Space picks up and places, Escape puts back.
// The squares are a grid of named cells for screen readers; up is always away from you.
const grid = $('boardGrid'), cells = new Map<string, HTMLElement>();
let focusSq = 'e2';
for (let r = 8; r >= 1; r--) {
  const row = document.createElement('div'); row.setAttribute('role', 'row');
  for (const f of 'abcdefgh') {
    const c = document.createElement('div'); c.setAttribute('role', 'gridcell'); c.tabIndex = f + r === focusSq ? 0 : -1;
    c.ariaLabel = f + r; cells.set(f + r, c); row.append(c);
  }
  grid.append(row);
}
function focusCell(sq: string) {
  cells.get(focusSq)!.tabIndex = -1; focusSq = sq;
  const c = cells.get(sq)!, p = scene.pieceAt(sq);
  c.ariaLabel = `${sq}, ${p ? `${p.color === 'w' ? 'white' : 'black'} ${PIECE[p.type]}` : 'empty'}`;
  c.tabIndex = 0; c.focus(); scene.setFocus(sq);
}
grid.addEventListener('keydown', (e) => {
  const d = scene.facing() === 'w' ? 1 : -1, f = focusSq.charCodeAt(0) - 97, r = +focusSq[1] - 1;
  const step = ({ ArrowUp: [0, d], ArrowDown: [0, -d], ArrowRight: [d, 0], ArrowLeft: [-d, 0] } as Record<string, number[]>)[e.key];
  if (step) {
    e.preventDefault();
    const nf = f + step[0], nr = r + step[1];
    if (nf >= 0 && nf < 8 && nr >= 0 && nr < 8) focusCell('abcdefgh'[nf] + (nr + 1));
  } else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); scene.tap(focusSq); }
  else if (e.key === 'Escape') scene.cancel();
});
grid.addEventListener('focusin', () => focusCell(focusSq));
grid.addEventListener('focusout', (e) => { if (!grid.contains(e.relatedTarget as Node)) scene.setFocus(null); });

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
  putGame(structuredClone(rec)).catch((e) => slip(`Could not save the game: ${e}`, 6000));
}

async function commit(m: Move, how: { drag?: { x: number; y: number; z: number }; fromY?: number }, by: 'hand' | 'bot' | 'premove') {
  const id = epoch;
  busy = true;
  scene.setCheck(null); scene.hideHint();
  pressClock(m.color); renderRails();
  if (clock.on) rec!.clocks.push(clock.ms[m.color]);
  // Premoves play at Instant; under 10 s on the mover's clock, moves play at Brisk (motion-spec "Move speed").
  const speed = by === 'premove' ? 0 : clock.on && clock.ms[m.color] < 10000 ? Math.min(tokens.speed, SPEEDS.Brisk) : undefined;
  const plan = planMove(m, {
    ...how, bot: by === 'bot', check: chess.inCheck(), timed: clock.on, speed,
    slot: m.captured ? scene.slotFor(m.color, m.captured) : undefined,
    pawnSlot: m.promotion ? scene.slotFor(other(m.color), 'p') : undefined,
  });
  playCues(plan.cues); say(moveWords(m));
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
  renderRails();
}

async function botTurn() {
  const id = epoch;
  renderRails();
  await botReady;
  const r = await botMove(chess, clock.on ? clock.ms[other(you)] : undefined);
  if (id !== epoch || over) return;
  if (r.resign) return endGame('resignation', other(you));
  commit(chess.move({ from: r.uci.slice(0, 2), to: r.uci.slice(2, 4), promotion: r.uci[4] }), {}, 'bot');
}

// ---- Pass and play: the camera walks round to the player to move (motion-spec "Two-player turning camera") ----
const settingsForm = $<HTMLFormElement>('settingsForm');
const camSel = settingsForm.elements.namedItem('cam') as RadioNodeList;
camSel.value = (localStorage.getItem('fireside.camMode') ?? 'tilt').replace('fixed', 'tilt');
$('camRow').addEventListener('change', () => localStorage.setItem('fireside.camMode', camSel.value));
// Tilt: players sit face to face with the phone flat between them. The camera swings over the board to the mover's
// side, the owner's side stays at the bottom edge, and the panel turns to face the mover (the far rail faces the far player).
const tilt = () => mode === 'pass' && camSel.value === 'tilt';
const far = (c: Color) => tilt() && c !== (owner ?? 'w');
function faceTo(c: Color) {
  viewer = c;
  document.body.classList.toggle('faceoff', tilt());
  document.body.classList.toggle('flip', far(c));
  document.body.classList.toggle('far', far(c));
}
async function passTurn() {
  const next = chess.turn(), id = epoch;
  renderRails();
  turning = true;
  await sleep(250);
  if (id !== epoch) return;
  const fade = tilt() ? [$('game')] : [$('pTop'), $('pBottom')];
  document.body.classList.toggle('far', far(next)); // the board's window slides with the swing (rails swap ends)
  const dur = camSel.value === 'fast' ? 1000 : 1600, t = tilt() ? scene.tiltTo(next, dur, pref.calm) : scene.turnTo(next, dur, pref.calm);
  t.at(0.5 - 300 / dur).then(() => { if (id === epoch) fade.forEach((c) => c.classList.add('fade')); });
  t.at(0.5).then(() => { if (id === epoch) { faceTo(next); renderRails(); } fade.forEach((c) => c.classList.remove('fade')); });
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
  clock.side = mode === 'pass' ? null : other(mover); clock.t = now;
}
const fmt = (ms: number) => {
  ms = Math.max(0, ms);
  if (ms < 20000) return (ms / 1000).toFixed(1);
  const s = Math.ceil(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};
setInterval(() => {
  if (!clock.on || away) return;
  const left = (c: Color) => clock.ms[c] - (clock.side === c && !over ? performance.now() - clock.t : 0);
  for (const [el, c] of [[$('clockBottom'), viewer], [$('clockTop'), other(viewer)]] as const) {
    const ms = left(c); el.firstElementChild!.textContent = fmt(ms);
    el.classList.toggle('active', clock.side === c && !over); el.classList.toggle('low', ms < 20000);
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
  renderRails(); nextTurn();
}
async function hint() {
  if (busy || turning || over || !casual() || (mode === 'bot' && chess.turn() !== you) || !rec) return;
  const fen = chess.fen();
  slip('Looking for a move…');
  await botReady;
  const uci = await botHint(fen);
  if (chess.fen() !== fen || over) return;
  scene.showHint(uci.slice(0, 2), uci.slice(2, 4));
  rec.hints++; save();
}
$('undo').onclick = undo;
$('hint').onclick = hint;

// ---- Game end: the losing king tips over; a draw glows ----
const DRAWS: Record<string, string> = { stalemate: 'Stalemate', repetition: 'Threefold repetition', 'insufficient material': 'Insufficient material', 'fifty moves': 'Fifty-move rule' };
let result = { title: '', sub: '' };
function endGame(reason?: 'resignation' | 'time', loser?: Color) {
  if (over) return;
  if (clock.on && clock.side) { clock.ms[clock.side] -= performance.now() - clock.t; clock.side = null; } // stop the running clock where it stands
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
  renderRails(); slip(`${result.title}: ${result.sub}`); say(`${result.title}. ${result.sub}.`);
  if (o.how === 'time' && o.loser) clockOf(o.loser).classList.add('flag');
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
  $('endSeal').textContent = chess.getHeaders().Result === '1/2-1/2' ? '½' : (chess.getHeaders().Result ?? '').replace('-', '–');
  $('feltSet').hidden = mode === 'pass';
  ($('note') as HTMLTextAreaElement).value = '';
  document.querySelectorAll<HTMLInputElement>('input[name=felt]').forEach((r) => { r.checked = false; });
  feltInk.redraw();
  $<HTMLDialogElement>('end').showModal();
  const n2 = (await allGames()).length;
  $('savedCount').textContent = `${n2} game${n2 === 1 ? '' : 's'} saved on this device`;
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
const review = createReview(scene, (id) => openPractice(id), async (r) => {
  const book = await loadBook(), opening = openingOf(movesOf(r), book)?.name;
  if (r.how === 'abandoned' || r.result === '*') return { opening };
  const g = summarise(r, book);
  return { opening, tip: g ? reviewTip((await coaching()).tips, g.mine) : null };
});
const practice = createPractice(scene, pickPromotion);
async function showGames() {
  const ol = $('gameList'), games = (await allGames()).filter((g) => g.how || g.result !== '*').sort((a, b) => b.date.localeCompare(a.date));
  ol.textContent = '';
  if (!games.length) ol.append(Object.assign(document.createElement('li'), { textContent: 'No finished games yet.', className: 'empty' }));
  // Ledger rows: date, opponent, result, accuracy.
  for (const saved of games) {
    const g = live(saved), acc = g.player ? accuracyOf(g, g.player) : null;
    const res = g.how === 'abandoned' ? 'unfinished' : g.result === '1/2-1/2' ? 'draw'
      : !g.player ? (g.result === '1-0' ? 'white won' : 'black won') : (g.result === '1-0') === (g.player === 'w') ? 'won' : 'lost';
    const cells = [new Date(g.date).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }),
      g.mode === 'bot' ? g.bot ?? 'the bot' : 'a friend', res, acc != null ? `${acc}%` : '–'];
    const b = Object.assign(document.createElement('button'), { type: 'button', className: res === 'won' ? 'won' : res === 'lost' ? 'lost' : '' });
    b.append(...cells.map((t) => Object.assign(document.createElement('span'), { textContent: t })));
    b.ariaLabel = `${cells[0]}, against ${cells[1]}, ${res}${acc != null ? `, accuracy ${acc}%` : ''}`;
    b.onclick = () => { $<HTMLDialogElement>('games').close(); openReview(g); };
    const li = document.createElement('li'); li.append(b); ol.append(li);
  }
  $<HTMLDialogElement>('games').showModal();
}
// Screens: Home, the game, and the away screens. The game is saved after every move, so leaving it and coming
// back (resume) puts it back exactly as it was.
const PANELS = ['review', 'insights', 'practice'] as const;
type Screen = 'home' | 'play' | (typeof PANELS)[number];
let screen: Screen = 'home', cameFrom: Screen = 'home', reviewed: GameRecord | null = null;
function setScreen(s: Screen) {
  if (s !== screen) cameFrom = screen;
  screen = s;
  document.body.className = s === 'home' || s === 'play' ? s : `away ${s}`;
  PANELS.forEach((p) => { $(p).hidden = p !== s; });
  $('boardGrid').hidden = s !== 'play' && s !== 'practice'; // the board takes moves only in a game and in Practice
  toggleSheet(false);
}
// Back from an away screen goes where you came from: Insights, the review you were reading, or Home.
function back() {
  if (screen === 'practice' && cameFrom === 'review' && reviewed) return openReview(reviewed);
  if (screen !== 'insights' && cameFrom === 'insights') return showInsights();
  goAway('home');
}
function goAway(panel: Exclude<Screen, 'play'>) {
  if (busy || turning) return false; // let a move or the camera walk finish, so the game is saved as it stands
  epoch++; away = true; premove = null;
  scene.setGhost(null); scene.clearSelection(); review.close(); practice.close();
  setScreen(panel);
  if (panel === 'home') renderHome();
  return true;
}
function toPlay() { review.close(); practice.close(); away = false; setScreen('play'); }
const inProgress = () => !!rec && !over && !rec.how && chess.history().length > 0;
function openReview(r: GameRecord) { if (goAway('review')) { reviewed = r; review.open(r); } }
async function openPractice(first?: string) {
  if (!goAway('practice')) return;
  practice.open(practiceCards((await allGames()).map(live)), first);
}
inkRow($('insFilter'));
const insFilter = () => document.querySelector<HTMLInputElement>('input[name=insFilter]:checked')!.value as Filter;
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
  renderInsights((await allGames()).map(live), insFilter(), await loadBook(), await coaching(), {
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
$('insFilter').addEventListener('change', showInsights);
$('gamesBtn').onclick = showGames;
$('insightsBtn').onclick = showInsights;
$('insPractice').onclick = () => openPractice();
for (const id of ['rvBack', 'insBack', 'pqBack']) $(id).onclick = back;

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

// ---- Home: the invitation card (bot or pass and play) and the book spines ----
const ROMAN = ['i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii', 'viii'];
const invite = $<HTMLFormElement>('invite');
LEVELS.forEach((l, i) => {
  const lab = document.createElement('label'), input = Object.assign(document.createElement('input'), { type: 'radio', name: 'level', value: String(i) });
  input.setAttribute('aria-label', `Level ${i + 1}, ${l.name}`);
  lab.append(input, Object.assign(document.createElement('span'), { textContent: ROMAN[i] }));
  $('levelRow').append(lab);
});
const pick = (n: string) => invite.elements.namedItem(n) as RadioNodeList;
const levelSel = pick('level'), colorSel = pick('side'), ownerSel = pick('owner'), timeSel = pick('clock');
levelSel.value = localStorage.getItem('fireside.level') ?? '2';
colorSel.value = localStorage.getItem('fireside.side') ?? 'w';
ownerSel.value = localStorage.getItem('fireside.owner') ?? 'w';
timeSel.value = localStorage.getItem('fireside.clock') ?? '600+0';
let homeMode = (localStorage.getItem('fireside.mode') ?? 'bot') as Mode;
const level = () => +levelSel.value;
const inks = [...document.querySelectorAll<HTMLElement>('#invite .inkRow')].map(inkRow);
const feltInk = inkRow($('feltRow'));
const strength = (i: number) => (LEVELS[i].full ? 'full strength' : `about ${LEVELS[i].sfElo ?? LEVELS[i].elo}`);
const dayPart = () => { const h = new Date().getHours(); return h < 12 ? 'morning' : h < 18 ? 'afternoon' : 'evening'; };
function renderCard() {
  const pass = homeMode === 'pass';
  $('levelRow').hidden = $('sideRow').hidden = pass; $('ownerRow').hidden = !pass;
  $('inviteKind').textContent = pass ? 'between friends' : `a${dayPart() === 'morning' ? '' : 'n'} ${dayPart()} game`;
  $('inviteNote').textContent = pass ? 'one phone' : strength(level());
  $('inviteTitle').innerHTML = pass ? 'Pass and play' : `against <i></i>`;
  if (!pass) $('inviteTitle').querySelector('i')!.textContent = LEVELS[level()].name;
  $('modeTitle').textContent = pass ? 'against the bot' : 'pass and play';
  $('modeNote').textContent = pass ? 'eight levels, i to viii' : 'two players, one phone';
  inks.forEach((k) => k.redraw());
}
invite.addEventListener('change', renderCard);
invite.onsubmit = (e) => { e.preventDefault(); toPlay(); newGame(); };
$('modeSpine').onclick = () => { homeMode = homeMode === 'bot' ? 'pass' : 'bot'; localStorage.setItem('fireside.mode', homeMode); renderCard(); };
$('resumeSpine').onclick = () => { if (rec && inProgress()) { toPlay(); resume(rec); } };
async function renderHome() {
  $('greetWhen').textContent = `good ${dayPart()}`;
  renderCard();
  $('resumeSpine').hidden = !inProgress();
  if (rec && inProgress()) {
    $('resumeNote').textContent = `move ${Math.ceil(chess.history().length / 2)} · ${rec.mode === 'bot' ? `against level ${ROMAN[(rec.level ?? 1) - 1]}` : 'pass and play'}`;
  }
  const games = (await allGames()).map(live), done = games.filter((g) => g.how || g.result !== '*').length;
  $('gamesNote').textContent = done ? `${done} game${done === 1 ? '' : 's'}` : 'none yet';
  try {
    const ins = insights(games, 'all', await loadBook()), n = (await coaching()).tips.length;
    $('insightsNote').textContent = ins.now.games && ins.now.accuracy != null ? `accuracy ${ins.now.accuracy}% · ${n} tip${n === 1 ? '' : 's'}` : 'your ledger';
  } catch (e) { console.error('home insights', e); }
}
$('settingsBtn').onclick = () => $<HTMLDialogElement>('settings').showModal();
// Undo and Hint follow the game in play, not the card.
const showAids = () => { $('undo').hidden = $('hint').hidden = !casual(); };

// ---- The rails: who sits where, whose turn, material, the scoresheet ----
const VALUE: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
const clockOf = (c: Color) => $(c === viewer ? 'clockBottom' : 'clockTop');
function renderRails() {
  const t = rec?.timeControl, tc = !t ? 'untimed' : t.inc ? `${t.base / 60} + ${t.inc}` : `${t.base / 60} min`, lv = level();
  $('nameplate').textContent = mode === 'bot' ? `level ${ROMAN[lv]} · ${tc}` : `friends · ${tc}`;
  let diff = 0;
  for (const row of chess.board()) for (const p of row) if (p) diff += (p.color === 'w' ? 1 : -1) * VALUE[p.type];
  for (const [el, c] of [[$('pTop'), other(viewer)], [$('pBottom'), viewer]] as const) {
    const bot = mode === 'bot' && c !== you, turn = !over && chess.turn() === c;
    el.querySelector('.medal')!.className = `medal ${c}${bot && turn ? ' thinking' : ''}`;
    el.querySelector('.disc')!.textContent = '\u265A\uFE0E';
    el.querySelector('.name')!.textContent = mode === 'bot' ? (bot ? LEVELS[lv].name : 'You') : sideName(c);
    el.querySelector('.state')!.textContent = turn ? (bot ? 'thinking' : mode === 'pass' && c !== viewer ? 'to move' : 'your move')
      : bot ? `level ${ROMAN[lv]} · ${strength(lv)}` : '';
    el.classList.toggle('turn', turn);
    const ahead = c === 'w' ? diff : -diff;
    el.querySelector('.mat')!.textContent = ahead > 0 ? `+${ahead}` : '';
  }
  renderSheet();
}
let shownPlies = -1;
function renderSheet(force = false) {
  const h = chess.history(), strip = $('stripMoves'), rows = $('sheetRows');
  if (h.length === shownPlies && !force) return;
  const grew = h.length > shownPlies && shownPlies >= 0; shownPlies = h.length;
  strip.textContent = ''; rows.textContent = '';
  const start = chess.history({ verbose: true })[0]?.before ?? chess.fen(), first = +start.split(' ')[5], blackFirst = start.split(' ')[1] === 'b';
  const num = (i: number) => first + Math.floor((i + (blackFirst ? 1 : 0)) / 2), white = (i: number) => (i + (blackFirst ? 1 : 0)) % 2 === 0;
  if (!h.length) strip.append(Object.assign(document.createElement('span'), { textContent: '—', className: 'dim' }));
  const from = Math.max(0, h.length - (innerWidth >= 600 ? 8 : 4)); // ui-kit: 4 half-moves on a phone, 8 on a tablet
  for (let i = from; i < h.length; i++) {
    const sp = Object.assign(document.createElement('span'), { textContent: white(i) ? `${num(i)}. ${h[i]}` : i === from ? `${num(i)}… ${h[i]}` : h[i] });
    if (i === h.length - 1) { sp.className = 'latest'; mark(sp, 'line', grew); }
    strip.append(sp);
  }
  for (let i = 0; i < h.length; i++) {
    if (i === 0 || white(i)) {
      const li = document.createElement('li');
      li.append(Object.assign(document.createElement('span'), { className: 'n', textContent: `${num(i)}.` }));
      if (!white(i)) li.append(document.createElement('span'));
      rows.append(li);
    }
    rows.lastElementChild!.append(Object.assign(document.createElement('span'), { textContent: h[i], className: i === h.length - 1 ? 'latest' : '' }));
  }
  rows.lastElementChild?.scrollIntoView({ block: 'nearest' });
}
function toggleSheet(open = !$('sheet').classList.contains('open')) {
  $('sheet').classList.toggle('open', open); $('strip').setAttribute('aria-expanded', String(open));
}
$('strip').onclick = () => toggleSheet();
$('sheet').onclick = () => toggleSheet(false);

// Sound on or off (the rail button and the settings lever), kept between visits.
const soundBtn = $('soundBtn'), soundOn = $<HTMLInputElement>('soundOn');
function setSound(on: boolean) {
  audio.muted = !on; soundBtn.setAttribute('aria-pressed', String(on)); soundBtn.classList.toggle('off', !on); soundOn.checked = on;
  localStorage.setItem('fireside.muted', on ? '0' : '1'); updateRoom();
}
setSound(localStorage.getItem('fireside.muted') !== '1');
soundBtn.onclick = () => setSound(audio.muted);
soundOn.onchange = () => setSound(soundOn.checked);

// Volume knobs (master and the room): brass, engraved 0 to 10, 0 at seven o'clock and 10 at five. The range input
// inside is the real control (arrow keys, screen readers); dragging round the knob sets it too, a soft tick at each step.
function knob(id: string, key: string, start: number, apply: (v: number) => void) {
  const el = $(id), input = el.querySelector('input')!, word = el.nextElementSibling!.querySelector('span')!;
  const set = (v: number, tick = false) => {
    if (tick && String(v) !== input.value) play('tap', 0, 0.3);
    input.value = String(v); el.style.setProperty('--turn', `${-150 + v * 30}deg`);
    word.textContent = v ? `${v} of 10` : 'silent';
    localStorage.setItem(key, String(v)); apply(v / 10);
  };
  set(+(localStorage.getItem(key) ?? start));
  input.oninput = () => set(+input.value);
  const turn = (e: PointerEvent) => {
    const r = el.getBoundingClientRect(), deg = Math.atan2(e.clientX - r.left - r.width / 2, r.top + r.height / 2 - e.clientY) * 180 / Math.PI;
    set(Math.round(Math.max(-150, Math.min(150, deg)) / 30) + 5, true);
  };
  el.addEventListener('pointerdown', (e) => { el.setPointerCapture(e.pointerId); input.focus(); turn(e); });
  el.addEventListener('pointermove', (e) => { if (el.hasPointerCapture(e.pointerId)) turn(e); });
}
knob('volKnob', 'fireside.volume', 9, (v) => { audio.volume = v; updateRoom(); });
knob('roomKnob', 'fireside.room', 5, (v) => { audio.room = v; updateRoom(); });

// Levers kept between visits: the room (off by default), haptics (on), larger text (off).
function lever(id: string, key: string, start: boolean, apply: (on: boolean) => void) {
  const el = $<HTMLInputElement>(id);
  el.checked = (localStorage.getItem(key) ?? (start ? '1' : '0')) === '1'; apply(el.checked);
  el.addEventListener('change', () => { localStorage.setItem(key, el.checked ? '1' : '0'); apply(el.checked); });
}
lever('roomOn', 'fireside.roomOn', false, (on) => { audio.roomOn = on; updateRoom(); });
lever('hapticsOn', 'fireside.haptics', true, (on) => { feel.haptics = on; });
lever('bigText', 'fireside.bigText', false, (on) => { document.documentElement.classList.toggle('big', on); renderSheet(true); });

// Motion: device (follows its reduced-motion setting), calm, or full. Calm switches the planner, the scene and the CSS.
const motionSel = settingsForm.elements.namedItem('motion') as RadioNodeList, sysCalm = matchMedia('(prefers-reduced-motion: reduce)');
motionSel.value = localStorage.getItem('fireside.motion') ?? 'device';
function applyMotion() {
  pref.calm = motionSel.value === 'calm' || (motionSel.value === 'device' && sysCalm.matches);
  document.documentElement.classList.toggle('calm', pref.calm);
  if (pref.calm) light(0, 0);
}
sysCalm.addEventListener('change', applyMotion);
$('motionRow').addEventListener('change', () => { localStorage.setItem('fireside.motion', motionSel.value); applyMotion(); });
inkRow($('motionRow'));

// Interface sounds: a brass click on every button and lever, a paper slide as a letter opens or closes.
// (Ink marks get their nib scratch in ink.ts.)
addEventListener('click', (e) => { const t = e.target as Element; if (!(t instanceof HTMLInputElement) && t.closest?.('button, label.file')) play('click'); }, true);
addEventListener('change', (e) => { if ((e.target as Element).matches('.lever input')) play('click'); }, true);
document.querySelectorAll('dialog').forEach((d) => new MutationObserver(() => play('paper')).observe(d, { attributeFilter: ['open'] }));

// Brass light: the highlight follows the pointer, or the phone's tilt where it needs no permission (Android; iPhone
// asks, so it stays still there), at most 6 px; a press sweeps a gleam across. Still in calm motion.
let lightFrame = 0;
function light(x: number, y: number) {
  cancelAnimationFrame(lightFrame);
  lightFrame = requestAnimationFrame(() => {
    const st = document.documentElement.style, k = (v: number) => `${(Math.max(-1, Math.min(1, v)) * 6).toFixed(1)}px`;
    st.setProperty('--lx', k(x)); st.setProperty('--ly', k(y));
  });
}
addEventListener('pointermove', (e: PointerEvent) => { if (!pref.calm && e.pointerType === 'mouse') light(e.clientX / innerWidth * 2 - 1, e.clientY / innerHeight * 2 - 1); });
if (!('requestPermission' in DeviceOrientationEvent)) {
  addEventListener('deviceorientation', (e: DeviceOrientationEvent) => { if (!pref.calm && e.gamma != null && e.beta != null) light(e.gamma / 30, (e.beta - 45) / 30); });
}
addEventListener('pointerdown', (e) => {
  const b = (e.target as Element).closest?.('.brass'); if (!b) return;
  b.classList.remove('sweep'); void (b as HTMLElement).offsetWidth; b.classList.add('sweep');
});
addEventListener('animationend', (e: AnimationEvent) => { if (e.animationName === 'sweep') (e.target as Element).classList.remove('sweep'); });
applyMotion();
$('backHome').onclick = () => goAway('home');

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
  for (const [k, v] of [['level', levelSel], ['side', colorSel], ['owner', ownerSel], ['clock', timeSel]] as const) localStorage.setItem(`fireside.${k}`, v.value);
  mode = homeMode; shownPlies = -1;
  document.querySelectorAll('.clock').forEach((c) => c.classList.remove('flag'));
  if (mode === 'bot') { const c = colorSel.value; you = c === 'r' ? (Math.random() < 0.5 ? 'w' : 'b') : (c as Color); owner = you; }
  else { owner = ownerSel.value === 'n' ? null : (ownerSel.value as Color); you = owner ?? 'w'; }
  chess = new Chess();
  const label = (c: Color) => (mode === 'bot' ? (c === you ? 'You' : `Bot ${level() + 1}`) : c === owner ? 'You' : 'Friend');
  chess.setHeader('White', label('w')); chess.setHeader('Black', label('b'));
  const [base, inc] = timeSel.value.split('+').map(Number);
  Object.assign(clock, { on: base > 0, ms: { w: base * 1000, b: base * 1000 }, inc: (inc || 0) * 1000, side: null });
  $('clockTop').hidden = $('clockBottom').hidden = !clock.on;
  startRecord(); showAids();
  faceTo(mode === 'bot' ? you : 'w');
  scene.reset(); scene.setSide(tilt() ? owner ?? 'w' : viewer, viewer); resetGameSounds();
  if (mode === 'bot') botNewGame(level());
  if (mode === 'bot' && chess.turn() !== you) botTurn();
  renderRails();
}

// Put a saved, unfinished game back on the board: moves replayed at Instant, clocks paused until a touch.
// go = false only sets the position (Home at start-up); the game carries on when it is resumed.
async function resume(r: GameRecord, go = true) {
  const g = new Chess(); g.loadPgn(r.pgn);
  const h = g.history({ verbose: true });
  epoch++; over = busy = turning = false; premove = null;
  rec = r; mode = r.mode; homeMode = mode; shownPlies = -1;
  document.querySelectorAll('.clock').forEach((c) => c.classList.remove('flag'));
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
  faceTo(mode === 'bot' ? you : chess.turn());
  scene.setSide(tilt() ? owner ?? 'w' : viewer, viewer);
  renderRails();
  if (!go) return;
  if (mode === 'bot') botNewGame(level());
  if (chess.isGameOver()) return endGame();
  if (chess.inCheck()) scene.setCheck(kingSq(chess.turn()));
  if (mode === 'bot' && chess.turn() !== you) { startClock(chess.turn()); return botTurn(); }
  resumePaused = clock.on;
}

// Resign asks first, in a letter.
const resignAsk = $<HTMLDialogElement>('resignAsk');
$('resign').onclick = () => { if (!over && !busy && chess.history().length) { resignAsk.returnValue = ''; resignAsk.showModal(); } };
resignAsk.addEventListener('close', () => {
  if (resignAsk.returnValue === 'yes' && !over && !busy && chess.history().length) endGame('resignation', mode === 'pass' ? chess.turn() : you);
});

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

// ---- Settings: camera and pace as ink rows; the motion sliders only with ?tune in the address ----
for (const [n, v] of Object.entries(SPEEDS)) {
  const lab = document.createElement('label');
  lab.append(Object.assign(document.createElement('input'), { type: 'radio', name: 'pace', value: String(v) }), Object.assign(document.createElement('span'), { textContent: n.toLowerCase() }));
  $('paceRow').append(lab);
}
const pace = settingsForm.elements.namedItem('pace') as RadioNodeList;
pace.value = String(tokens.speed);
$('paceRow').addEventListener('change', () => { tokens.speed = +pace.value; saveTokens(); });
const paceInk = inkRow($('paceRow'));
inkRow($('camRow'));
$('tune').hidden = !new URLSearchParams(location.search).has('tune');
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
$('tokReset').onclick = () => { Object.assign(tokens, SPEC); saveTokens(); pace.value = '1'; paceInk.redraw(); buildSliders(); };
$('tokCopy').onclick = () => copyText(JSON.stringify(tokens), $('tokCopy'));

// ---- Offline (built app only): the service worker keeps every file on the device. An update that downloaded
// last time takes over now, at launch, with one reload and an "Updated" slip; never mid-game.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  if (localStorage.getItem('fireside.updated')) { localStorage.removeItem('fireside.updated'); slip('Updated'); }
  navigator.serviceWorker.register('./sw.js').then((reg) => {
    if (!reg.waiting || !navigator.serviceWorker.controller) return;
    localStorage.setItem('fireside.updated', '1');
    navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), { once: true });
    reg.waiting.postMessage('skip');
  }).catch((e) => console.error('offline', e));
  navigator.storage?.persist?.(); // asks the browser not to clear saved games under storage pressure
}

// ---- Start: back into the unfinished game if there is one ----
addEventListener('pointerdown', unlockAudio);
addEventListener('pagehide', () => { if (rec && !over && chess.history().length) save(); });
loadSounds().catch((e) => console.error('sounds', e));
botReady.catch((e) => slip(`The bot failed to load: ${e}`, 8000));
renderHome();
scene.ready.then(async () => {
  await migrate().catch((e) => console.error('migrate', e));
  const id = localStorage.getItem('fireside.current'), r = id ? await getGame(id).catch(() => undefined) : undefined;
  if (r && r.result === '*' && !r.how && r.pgn) await resume(r, false);
  else { scene.reset(); scene.setSide(colorSel.value === 'b' ? 'b' : 'w'); }
  renderHome();
}).catch((e: unknown) => slip(`The board failed to load: ${e}`, 8000));
if (import.meta.env.DEV) Object.assign(window, { __fc: { chess: () => chess, scene, newGame, goAway, slip, undo, hint, rec: () => rec, openReview, allGames, state: () => ({ busy, over, you, mode, viewer, turning, premove, clock }) } });
