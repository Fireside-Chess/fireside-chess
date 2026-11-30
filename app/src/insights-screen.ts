// The Insights screen (PRD "Insights", coaching-spec "Stats"): the ledger sheet. Accuracy with its trend, up to
// three tips as margin notes, then the detail (phases, the clock, style, openings) and every stat as a ledger row.
import { insights, styleLine, type Filter, type Stats } from './stats.ts';
import type { GameRecord } from './record.ts';
import type { Tag } from './facts.ts';
import type { Book } from './openings.ts';
import type { Tip } from './tips.ts';

const $ = <E extends HTMLElement>(id: string) => document.getElementById(id) as E;
const TAGS: Record<Exclude<Tag, 'other'>, string> = {
  allowed_mate: 'Mates allowed', missed_mate: 'Mates missed', hung_moved_piece: 'Moved piece left loose',
  hung_left_behind: 'Piece left unguarded', allowed_fork: 'Forks allowed', allowed_pin_skewer: 'Pins and skewers allowed',
  missed_capture: 'Free material not taken', back_rank: 'Back-rank trouble', king_exposed: 'King opened up',
};
const pct = (x: number | null) => (x == null ? '–' : `${Math.round(x * 100)}%`);
const num = (x: number | null, d = 1) => (x == null ? '–' : x.toFixed(d));

// Up or down ink arrow against the 20 games before, when there are enough of them.
function trend(now: number | null, before: number | null | undefined, step: number) {
  if (now == null || before == null || Math.abs(now - before) < step) return '';
  return now > before ? '↑' : '↓';
}
function rows(s: Stats, b: Stats | null): [string, string, string?][] {
  const out: [string, string, string?][] = [['Games', `${s.games}${s.clean < s.games ? ` (${s.games - s.clean} with undo or hints)` : ''}`]];
  if (s.accuracy != null) out.push(['Accuracy', String(s.accuracy), trend(s.accuracy, b?.accuracy, 2)]);
  if (s.clean) {
    out.push(['Inaccuracies per game', num(s.perGame.inaccuracy), trend(s.perGame.inaccuracy, b?.perGame.inaccuracy, 0.2)]);
    out.push(['Mistakes per game', num(s.perGame.mistake), trend(s.perGame.mistake, b?.perGame.mistake, 0.2)]);
    out.push(['Blunders per game', num(s.perGame.blunder), trend(s.perGame.blunder, b?.perGame.blunder, 0.2)]);
  }
  if (s.firstError != null) out.push(['First serious mistake', `move ${Math.round(s.firstError)}`]);
  if (s.chances) out.push(['Winning moves found', `${s.found} of ${s.chances}`, trend(s.found / s.chances, b?.chances ? b.found / b.chances : null, 0.1)]);
  if (s.free) out.push(['Free material taken', `${s.taken} of ${s.free}`]);
  for (const [t, label] of Object.entries(TAGS)) { const x = s.tags[t as Tag]; if (x) out.push([label, `${x.games} game${x.games === 1 ? '' : 's'}`]); }
  if (s.leads) out.push(['Winning positions converted', `${s.leads - s.leadLost} of ${s.leads}`]);
  if (s.comebacks) out.push(['Comebacks from a lost position', String(s.comebacks)]);
  if (s.time.games) {
    if (s.time.lowMoves) out.push([`Accuracy under ${s.time.lowThreshold} s`, `${s.time.lowAccuracy} (otherwise ${s.time.normalAccuracy})`]);
    out.push(['Losses on time', `${s.time.losses} of ${s.losses}`]);
    out.push(['Time on the first 10 moves', pct(s.time.openingShare)]);
    if (s.time.mistakes) out.push(['Quick mistakes (under 3 s)', `${s.time.fast} of ${s.time.mistakes}`]);
  }
  if (s.outOfBook != null && s.lossPerMove) out.push(['Win % lost per move after the book', `${num(s.outOfBook)} (usually ${num(s.lossPerMove)})`]);
  const top = (xs: [string, number][]) => xs[0]?.[0];
  if (top(s.whiteFirst)) out.push(['First move with White', `${top(s.whiteFirst)}${s.whiteFirst.length > 1 ? ` (${s.whiteFirst.length} tried)` : ''}`]);
  if (top(s.vsE4)) out.push(['Against 1.e4', top(s.vsE4)!]);
  if (top(s.vsD4)) out.push(['Against 1.d4', top(s.vsD4)!]);
  out.push(['Castling', s.castleAvg == null ? 'not yet' : `move ${Math.round(s.castleAvg)} on average`]);
  out.push(['Queen out before move 6', pct(s.earlyQueen)]);
  if (s.white.games) out.push(['Score with White', `${pct(s.white.score)} of ${s.white.games}`]);
  if (s.black.games) out.push(['Score with Black', `${pct(s.black.score)} of ${s.black.games}`]);
  out.push(['Average length', `${Math.round(s.length ?? 0)} moves`], ['Games reaching an endgame', pct(s.endgameShare)]);
  return out;
}

// Accuracy per game, oldest to newest; tap a point to review that game.
function graph(games: { r: GameRecord; accuracy: number | null }[], onReview: (r: GameRecord) => void) {
  const svg = document.getElementById("insGraph")!, pts = games.filter((g) => g.accuracy != null).reverse();
  svg.textContent = '';
  svg.toggleAttribute('hidden', pts.length < 2); // SVG elements have no .hidden property
  const ns = 'http://www.w3.org/2000/svg', x = (k: number) => 8 + (196 * k) / Math.max(1, pts.length - 1), y = (a: number) => 64 - a * 0.58;
  const line = document.createElementNS(ns, 'polyline');
  line.setAttribute('points', pts.map((g, k) => `${x(k)},${y(g.accuracy!)}`).join(' '));
  svg.append(line);
  pts.forEach((g, k) => {
    const c = document.createElementNS(ns, 'circle');
    Object.entries({ cx: x(k), cy: y(g.accuracy!), r: k === pts.length - 1 ? 3.5 : 2.6, tabindex: 0, role: 'button', class: k === pts.length - 1 ? 'last' : '' }).forEach(([a, v]) => c.setAttribute(a, String(v)));
    const label = `${new Date(g.r.date).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}: accuracy ${g.accuracy}. Review this game`;
    c.setAttribute('aria-label', label);
    const t = document.createElementNS(ns, 'title'); t.textContent = label; c.append(t);
    c.addEventListener('click', () => onReview(g.r));
    c.addEventListener('keydown', (e) => { if ((e as KeyboardEvent).key === 'Enter') onReview(g.r); });
    svg.append(c);
  });
}

// An enamel gauge in a brass bezel: a needle over 0 to 100, the figure below (Review and Insights).
export function gauge(host: HTMLElement, pct: number | null, label: string, alarm = false) {
  const cx = 50, cy = 37, R = 32, at = (p: number, r: number) => { const a = Math.PI * (1 - p / 100); return `${(cx + r * Math.cos(a)).toFixed(1)} ${(cy - r * Math.sin(a)).toFixed(1)}`; };
  let ticks = '';
  for (let i = 0; i <= 10; i++) ticks += `<path d="M${at(i * 10, R)} L${at(i * 10, R - (i % 5 ? 4 : 7))}" stroke-width="${i % 5 ? 0.8 : 1.4}"/>`;
  host.className = `gauge${alarm ? ' alarm' : ''}`;
  host.setAttribute('role', 'img'); host.ariaLabel = `${label}: ${pct == null ? 'not known yet' : `${pct}% accuracy`}`;
  host.innerHTML = `<svg viewBox="0 0 100 78" aria-hidden="true"><path class="arc" d="M${at(0, R)} A${R} ${R} 0 0 1 ${at(100, R)}"/><g class="ticks">${ticks}</g>`
    + (pct == null ? '' : `<path class="needle" d="M${cx} ${cy} L${at(pct, R - 12)}"/>`) + `<circle class="hub" cx="${cx}" cy="${cy}" r="3.4"/></svg>`
    + `<b>${pct ?? '–'}<small>%</small></b><span>${label}</span>`;
}

type Hooks = { review: (r: GameRecord) => void; dismiss: (id: string) => void; practise: () => void };
// Tips come from every game (the filter only changes the ledger), so they stay put while you browse.
// Each is a margin note with a brass clip: a red dot for something to work on, a gilt star for a strength.
function renderTips(tips: Tip[], notes: string[], hooks: Hooks) {
  const box = $('insTips');
  box.textContent = '';
  $('insNotesHead').hidden = !tips.length && !notes.length;
  for (const t of tips) {
    const card = Object.assign(document.createElement('article'), { className: `paper card note${t.strength ? ' strength' : ''}` });
    const row = Object.assign(document.createElement('div'), { className: 'row' });
    if (t.practice) { const p = Object.assign(document.createElement('button'), { type: 'button', className: 'brass', textContent: 'practise this' }); p.onclick = hooks.practise; row.append(p); }
    const not = Object.assign(document.createElement('button'), { type: 'button', className: 'ghost', textContent: 'not now' });
    not.onclick = () => hooks.dismiss(t.id);
    row.append(not);
    const act = Object.assign(document.createElement('p'), { className: 'act' });
    act.append(Object.assign(document.createElement('i'), { textContent: 'Try this: ' }), t.action);
    card.append(Object.assign(document.createElement('p'), { className: 'kicker', textContent: t.strength ? 'keep doing this' : 'to work on' }),
      Object.assign(document.createElement('h3'), { textContent: t.title }), Object.assign(document.createElement('p'), { textContent: t.says }), act, row);
    box.append(card);
  }
  for (const n of notes) box.append(Object.assign(document.createElement('p'), { className: 'progress', textContent: n }));
}

// Accuracy by phase as brass bars; the weakest phase in red ink when it trails the best by 8 points or more.
function renderPhases(s: Stats) {
  const box = $('insPhases'), ps = (['opening', 'middlegame', 'endgame'] as const).filter((p) => s.phase[p].moves && s.phase[p].accuracy != null);
  const accs = ps.map((p) => s.phase[p].accuracy!), lo = Math.min(...accs), hi = Math.max(...accs);
  box.textContent = '';
  $('insPhase').hidden = !ps.length;
  for (const p of ps) {
    const a = s.phase[p].accuracy!, row = Object.assign(document.createElement('div'), { className: `bar${a === lo && hi - lo >= 8 ? ' weak' : ''}` });
    row.innerHTML = `<span>${p[0].toUpperCase()}${p.slice(1)}</span><span class="track"><span class="fill"></span><span class="slider"></span></span><b>${a}%</b>`;
    row.style.setProperty('--v', `${a}%`);
    box.append(row);
  }
}

export function renderInsights(rs: GameRecord[], filter: Filter, book: Book, coaching: { tips: Tip[]; notes: string[] }, hooks: Hooks) {
  renderTips(coaching.tips, coaching.notes, hooks);
  const onReview = hooks.review;
  const { games, now, before } = insights(rs, filter, book);
  $('insSub').textContent = games.length ? `your last ${games.length} game${games.length === 1 ? '' : 's'}` : 'no analysed games yet';
  $('insNote').textContent = !games.length ? 'Finish an analysed game to see your stats.'
    : games.length < 5 ? `Play ${5 - games.length} more game${games.length === 4 ? '' : 's'} for your first tips.` : '';
  gauge($('insGauge'), now.accuracy, 'accuracy');
  // The trend: against the 20 games before when there are enough, else the older half of these games against the newer.
  const accs = games.map((g) => g.accuracy).filter((a): a is number => a != null), half = Math.floor(accs.length / 2);
  const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
  const delta = before?.accuracy != null && now.accuracy != null ? now.accuracy - before.accuracy : half >= 2 ? Math.round(mean(accs.slice(0, half)) - mean(accs.slice(-half))) : null;
  const tr = $('insTrend');
  tr.textContent = delta == null ? 'a few more games to tell' : Math.abs(delta) < 2 ? 'holding steady'
    : `${delta > 0 ? 'up' : 'down'} ${Math.abs(delta)} point${Math.abs(delta) === 1 ? '' : 's'} ${before ? 'on the 20 before' : `over ${accs.length} games`}`;
  tr.className = delta != null && delta >= 2 ? 'up' : delta != null && delta <= -2 ? 'down' : '';
  graph(games, onReview);
  for (const id of ['insDetailHead', 'insPhase', 'insClock', 'insStyleCard', 'insOpenings', 'insLedgerCard']) $(id).hidden = !games.length;
  if (!games.length) return;

  renderPhases(now);
  // Under the clock (timed games only): accuracy with time to spare against accuracy when short of it.
  const t = now.time, timed = !!(t.games && t.lowMoves && t.lowAccuracy != null && t.normalAccuracy != null);
  $('insClock').hidden = !timed;
  if (timed) {
    const box = $('insClockGauges'); box.textContent = '';
    const a = document.createElement('div'), b = document.createElement('div'); box.append(a, b);
    gauge(a, t.normalAccuracy, 'time to spare'); gauge(b, t.lowAccuracy, `under ${t.lowThreshold} s`, t.lowAccuracy! < t.normalAccuracy! - 5);
    $('insClockNote').textContent = t.lowAccuracy! < t.normalAccuracy! - 5 ? `You lose ${t.normalAccuracy! - t.lowAccuracy!} points of accuracy once the clock runs low.` : 'The clock isn’t costing you much.';
  }
  // Style: a brass knob on a Solid-to-Attacking rule, from how often you check, capture or push at the king next to your opponents.
  const line = styleLine(now);
  $('insStyleCard').hidden = !line;
  $('insStyle').textContent = line ?? '';
  const at = Math.max(0, Math.min(100, (((now.aggression ?? 1) - 0.6) / 0.8) * 100));
  $('insScale').style.setProperty('--v', `${at}%`);
  $('insScale').setAttribute('role', 'img'); $('insScale').ariaLabel = `Style: ${at < 40 ? 'on the solid side' : at > 60 ? 'on the attacking side' : 'balanced'}`;
  // Openings by colour.
  const ob = $('insOpeningRows'); ob.textContent = '';
  $('insOpenings').hidden = !now.openings.length;
  for (const o of now.openings.slice(0, 5)) {
    const tr2 = document.createElement('tr'), th = Object.assign(document.createElement('th'), { scope: 'row', textContent: `${o.family} ` });
    th.append(Object.assign(document.createElement('small'), { textContent: `as ${o.colour === 'w' ? 'white' : 'black'}` }));
    tr2.append(th, Object.assign(document.createElement('td'), { textContent: String(o.games) }),
      Object.assign(document.createElement('td'), { textContent: pct(o.score), className: o.score < 0.4 ? 'low' : '' }));
    ob.append(tr2);
  }
  const tb = $('insLedger');
  tb.textContent = '';
  for (const [label, value, arrow] of rows(now, before)) {
    const tr3 = document.createElement('tr');
    tr3.append(Object.assign(document.createElement('th'), { scope: 'row', textContent: label }), Object.assign(document.createElement('td'), { textContent: value }),
      Object.assign(document.createElement('td'), { className: 'trend', textContent: arrow ?? '', ariaLabel: arrow === '↑' ? 'up' : arrow === '↓' ? 'down' : '' }));
    tb.append(tr3);
  }
}
