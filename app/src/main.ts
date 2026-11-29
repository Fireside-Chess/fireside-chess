// Feel prototype: one board, real motion and sound, the eight bots, a clock, a tuning drawer
// and a "felt human" rating after each game (docs/PLANS.md, Plan 1).
import { Chess, type Move } from 'chess.js';
import { createScene } from './scene.ts';
import { planMove, planReturn } from './motion.ts';
import { tokens, SPEEDS } from './tokens.ts';
import { loadSounds, play, playCues, unlockAudio, resetGameSounds } from './sound.ts';
import { LEVELS, ready as botReady, newGame as botNewGame, botMove, stats as botStats } from './bot.ts';

type Color = 'w' | 'b';
const $ = <E extends HTMLElement>(id: string) => document.getElementById(id) as E;
const other = (c: Color): Color => (c === 'w' ? 'b' : 'w');
const status = (s: string) => { $('status').textContent = s; };

// ---- Tuned tokens survive reloads ----
const SPEC = { ...tokens };
Object.assign(tokens, JSON.parse(localStorage.getItem('fireside.tokens') || '{}'));
const saveTokens = () => localStorage.setItem('fireside.tokens', JSON.stringify(tokens));

// ---- Game state ----
let chess = new Chess(), you: Color = 'w', game = 0, busy = false, over = false;
const clock = { on: false, ms: { w: 0, b: 0 }, inc: 0, side: null as Color | null, t: 0 };

const scene = createScene($('stage'), {
  canPick: (sq) => !busy && !over && chess.turn() === you && chess.get(sq as any)?.color === you,
  targets: (sq) => chess.moves({ square: sq as any, verbose: true }).map((m) => ({ to: m.to, capture: !!m.captured })),
  onPickup: () => play('pickup', 0, 0.4),
  onReturn: (from, drag) => { const p = scene.pieceAt(from)!; const plan = planReturn(drag, from, p.type); playCues(plan.cues); scene.playReturn(plan, from); },
  onMove: async (from, to, how) => {
    const legal = chess.moves({ square: from as any, verbose: true }).filter((m) => m.to === to);
    if (!legal.length) return;
    const promotion = legal[0].promotion ? await pickPromotion() : undefined;
    commit(chess.move({ from, to, promotion }), how, false);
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

async function commit(m: Move, how: { drag?: { x: number; y: number; z: number }; fromY?: number }, bot: boolean) {
  const id = game;
  busy = true;
  scene.setCheck(null);
  pressClock(m.color);
  const plan = planMove(m, {
    ...how, bot, check: chess.inCheck(), timed: clock.on,
    slot: m.captured ? scene.slotFor(m.color, m.captured) : undefined,
    pawnSlot: m.promotion ? scene.slotFor(other(m.color), 'p') : undefined,
  });
  playCues(plan.cues);
  if (chess.inCheck()) { const k = kingSq(chess.turn()); setTimeout(() => id === game && scene.setCheck(k), plan.contact); }
  await scene.play(plan, m);
  if (id !== game) return;
  busy = false;
  if (chess.isGameOver()) return endGame();
  if (chess.turn() !== you) botTurn();
  else status('Your move');
}

async function botTurn() {
  const id = game;
  status('The bot is thinking…');
  await botReady;
  const r = await botMove(chess, clock.on ? clock.ms[other(you)] : undefined);
  if (id !== game || over) return;
  if (r.resign) return endGame('resign', other(you));
  commit(chess.move({ from: r.uci.slice(0, 2), to: r.uci.slice(2, 4), promotion: r.uci[4] }), {}, true);
}

// ---- Clock: switches on release; increment added to the side that just moved ----
function pressClock(mover: Color) {
  if (!clock.on) return;
  const now = performance.now();
  if (clock.side) { clock.ms[clock.side] -= now - clock.t; clock.ms[mover] += clock.inc; }
  clock.side = other(mover); clock.t = now;
}
const fmt = (ms: number) => {
  ms = Math.max(0, ms);
  if (ms < 10000) return (ms / 1000).toFixed(1);
  const s = Math.ceil(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};
setInterval(() => {
  if (!clock.on) return;
  const left = (c: Color) => clock.ms[c] - (clock.side === c && !over ? performance.now() - clock.t : 0);
  for (const [el, c] of [[$('clockBottom'), you], [$('clockTop'), other(you)]] as const) {
    const ms = left(c); el.textContent = fmt(ms);
    el.classList.toggle('active', clock.side === c && !over); el.classList.toggle('low', ms < 10000);
  }
  if (!over && clock.side && left(clock.side) <= 0) endGame('time', clock.side);
}, 100);

// ---- Game end: the losing king tips over; a draw glows ----
let result = { title: '', sub: '', score: '' };
function endGame(reason?: 'resign' | 'time', loser?: Color) {
  if (over) return;
  over = true; busy = false; scene.clearSelection();
  const name = (c: Color) => (c === you ? 'You' : 'The bot');
  if (!reason && chess.isCheckmate()) { reason = undefined; loser = chess.turn(); }
  if (loser) {
    const why = reason === 'resign' ? `${name(loser)} resigned` : reason === 'time' ? `${name(loser)} lost on time` : 'Checkmate';
    result = { title: loser === you ? 'The bot wins' : 'You win', sub: why, score: loser === 'w' ? '0-1' : '1-0' };
    scene.tipKing(kingSq(loser), () => { play('capture', 0, 0.9, 'k', { rate: 0.85 }); play('win', 400); });
  } else {
    const why = chess.isStalemate() ? 'Stalemate' : chess.isThreefoldRepetition() ? 'Threefold repetition' : chess.isInsufficientMaterial() ? 'Insufficient material' : 'Fifty-move rule';
    result = { title: 'Draw', sub: why, score: '1/2-1/2' };
    scene.drawGlow([kingSq('w'), kingSq('b')]); play('draw');
  }
  status(`${result.title}: ${result.sub}`);
  const id = game;
  setTimeout(() => { if (id === game) showEnd(); }, 2200);
}

// ---- "Felt human" ratings, kept on the phone ----
const RESULTS = 'fireside.results';
const saved = () => JSON.parse(localStorage.getItem(RESULTS) || '[]') as unknown[];
function showEnd() {
  const n = Math.ceil(chess.history().length / 2);
  $('endTitle').textContent = result.title;
  $('endSub').textContent = `${result.sub} · ${LEVELS[level()].name} bot · ${n} move${n === 1 ? '' : 's'}`;
  ($('note') as HTMLTextAreaElement).value = '';
  document.querySelectorAll<HTMLInputElement>('input[name=felt]').forEach((r) => { r.checked = false; });
  $('savedCount').textContent = `${saved().length} games saved on this phone`;
  $<HTMLDialogElement>('end').showModal();
}
$('end').addEventListener('close', () => {
  if ($<HTMLDialogElement>('end').returnValue !== 'save') return;
  const felt = document.querySelector<HTMLInputElement>('input[name=felt]:checked')?.value;
  chess.setHeader('Result', result.score);
  const entry = {
    when: new Date().toISOString(), level: level() + 1, bot: LEVELS[level()].name, you, result: result.score, how: result.sub,
    feltHuman: felt ? +felt : null, note: ($('note') as HTMLTextAreaElement).value.trim(), keptMistakes: botStats().keptMistakes,
    speed: tokens.speed, pgn: chess.pgn(),
  };
  localStorage.setItem(RESULTS, JSON.stringify([...saved(), entry]));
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
$('copyAll').onclick = () => copyText(JSON.stringify({ ua: navigator.userAgent, results: saved(), tokens }, null, 1), $('copyAll'));

// ---- Controls ----
const levelSel = $<HTMLSelectElement>('level');
LEVELS.forEach((l, i) => levelSel.add(new Option(`${i + 1} · ${l.name}`, String(i))));
levelSel.value = localStorage.getItem('fireside.level') ?? '2';
const level = () => +levelSel.value;

function newGame(fen?: string) {
  game++; over = false; busy = false;
  localStorage.setItem('fireside.level', levelSel.value);
  const c = $<HTMLSelectElement>('color').value;
  you = c === 'r' ? (Math.random() < 0.5 ? 'w' : 'b') : (c as Color);
  chess = new Chess(fen);
  chess.setHeader('White', you === 'w' ? 'You' : `Bot ${level() + 1}`); chess.setHeader('Black', you === 'b' ? 'You' : `Bot ${level() + 1}`);
  const [base, inc] = $<HTMLSelectElement>('time').value.split('+').map(Number);
  Object.assign(clock, { on: base > 0, ms: { w: base * 1000, b: base * 1000 }, inc: (inc || 0) * 1000, side: null });
  $('clockTop').hidden = $('clockBottom').hidden = !clock.on;
  scene.reset(fen); scene.setSide(you); resetGameSounds(); botNewGame(level());
  if (chess.turn() !== you) botTurn(); else status('Your move');
}
$('new').onclick = () => newGame();
$('resign').onclick = () => { if (!over && chess.history().length) endGame('resign', you); };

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

// ---- Start ----
addEventListener('pointerdown', unlockAudio);
loadSounds().catch((e) => console.error('sounds', e));
status('Waking the bot…');
botReady.then(() => { if (chess.turn() === you && !chess.history().length) status('Your move'); }).catch((e) => status(`Bot failed to load: ${e}`));
scene.ready.then(() => newGame()).catch((e: unknown) => status(`The board failed to load: ${e}`));
if (import.meta.env.DEV) Object.assign(window, { __fc: { chess: () => chess, scene, newGame, state: () => ({ busy, over, you }) } });
