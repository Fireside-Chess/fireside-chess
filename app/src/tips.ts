// The 24 coaching tips (coaching-spec "Tip rules") and how they are picked, kept and retired ("Picking and
// retiring tips"). Fixed templates filled with the player's own numbers. Pure: state in, state out.
import type { Stats, Game } from './stats.ts';
import type { Fact, Tag, Phase } from './facts.ts';

export type Group = 'material' | 'tactics' | 'time' | 'phases' | 'openings' | 'strengths';
const ORDER: Group[] = ['material', 'tactics', 'time', 'phases', 'openings', 'strengths']; // ties go to the earlier group
const GROUP: Record<string, Group> = { M: 'material', T: 'tactics', C: 'time', P: 'phases', O: 'openings', S: 'strengths' };
export type Tip = {
  id: string; group: Group; strength: boolean; title: string;
  on: boolean;                      // the trigger holds now (gates already passed, or the tip isn't listed)
  value: number;                    // the stat it watches; for weaknesses, higher is worse
  show: (v: number) => string;      // that stat in words, for progress notes
  score: number;                    // ranks candidates: roughly win % the pattern costs per game times how often
  says: string; action: string;
  about?: string;                   // review tip: "the same pattern as your tip about {about}"
  example?: (f: Fact) => boolean;   // a move of yours that shows the pattern
  practice?: boolean;               // offers a link to Practice
};
export type Ctx = { s: Stats; games: Game[] };

const pc = (x: number) => `${Math.round(x * 100)}%`;
const serious = (f: Fact) => f.label === 'mistake' || f.label === 'blunder';
const colourName = (c: 'w' | 'b') => (c === 'w' ? 'White' : 'Black');
const PHASE_ACTION: Record<Phase, string> = {
  opening: 'Develop a new piece each move and castle by move 10.',
  middlegame: 'When nothing is attacked, improve your worst-placed piece.',
  endgame: 'Bring your king to the centre as soon as the queens are off.',
};
const MOTIF_ACTION: Record<string, string> = {
  fork: 'Check every square your knights and queen can reach.',
  'pin or skewer': 'Look along each line from your long-range pieces to the enemy king and queen.',
  'discovered attack': 'Ask what moving each piece would uncover.',
};
const MOTIF_NAME: Record<string, string> = { fork: 'fork', 'pin or skewer': 'pin or skewer', 'discovered attack': 'discovered attack' };
// The time control to suggest: add an increment, or double the base if there already is one.
function suggest(control: string) {
  const [base, inc] = control.split('+').map(Number), min = (s: number) => `${s / 60}`;
  return { current: `${min(base)}+${inc}`, suggested: inc ? `${min(base * 2)}+${inc}` : `${min(base)}+2` };
}

// Every tip whose gates pass, with `on` saying whether its trigger holds now.
// ponytail: `score` is a rough cost per game, not a measured one; fine for ranking at most 3 tips.
export function tipsFor({ s, games }: Ctx): Tip[] {
  const n = s.clean, out: Tip[] = [];
  if (s.games < 5) return out;
  const tag = (t: Tag) => s.tags[t] ?? { games: 0, count: 0, cost: 0 };
  const cost = (t: Tag) => (n ? (tag(t).cost / n) * (tag(t).games / n) : 0);
  const inGames = (v: number) => `${Math.round(v * n)} games in ${n}`;
  const level = (() => { const ls = games.flatMap((g) => (g.r.level ? [g.r.level] : [])); return ls.sort((a, b) => ls.filter((x) => x === b).length - ls.filter((x) => x === a).length)[0] ?? 3; })();

  // ---- Material safety: 10 games, the pattern in 30% of them and at least 3 times ----
  const shareTip = (id: string, t: Tag, title: string, about: string, says: (g: number) => string, action: string) => {
    if (n < 10) return;
    const x = tag(t), v = x.games / n;
    out.push({ id, group: 'material', strength: false, title, on: v >= 0.3 && x.count >= 3, value: v, show: inGames, score: cost(t),
      says: says(x.games), action, about, example: (f) => f.tag === t });
  };
  shareTip('M1', 'hung_moved_piece', 'Loose moved piece', 'pieces moved where they can be taken',
    (g) => `In ${g} of your last ${n} games you lost material by moving a piece to a square where it could be taken.`,
    'Before you let go of a piece, look at every enemy piece that can reach its new square.');
  shareTip('M2', 'hung_left_behind', 'Defender walked away', 'pieces left unguarded',
    (g) => `You lost material in ${g} of your last ${n} games by moving a piece that was guarding another.`,
    'Before each move, check what your moved piece stops guarding.');
  if (n >= 10 && s.free) {
    const missed = s.free - s.taken;
    out.push({ id: 'M3', group: 'material', strength: false, title: 'Free material left', on: missed >= 3 && s.taken / s.free < 0.5,
      value: missed / s.free, show: (v) => `${pc(1 - v)} taken`, score: cost('missed_capture'),
      says: `Your opponents left material free ${s.free} times in your last ${n} games, and you took it ${s.taken} times.`,
      action: "Start each move by asking what your opponent's last move left unguarded.", about: 'free material', example: (f) => !!f.free && !f.took });
  }
  shareTip('M4', 'allowed_fork', 'Forks', 'forks', (g) => `Forks cost you material in ${g} of your last ${n} games.`,
    'Look for any square where one enemy piece could attack two of yours, and cover it before it is used.');
  if (n >= 10) {
    const x = tag('back_rank');
    out.push({ id: 'M5', group: 'material', strength: false, title: 'Back rank', on: x.games >= 3, value: x.games / n, show: inGames, score: cost('back_rank'),
      says: `Your back rank was the weak point in ${x.games} of your last ${n} games.`,
      action: 'Once rooks and queens are active, give your king an escape square with a quiet pawn move such as h3.', about: 'your back rank', example: (f) => f.tag === 'back_rank' });
    out.push({ id: 'M6', group: 'material', strength: false, title: 'Mate allowed', on: s.allowedMateLosses >= 3, value: s.losses ? s.allowedMateLosses / s.losses : 0,
      show: (v) => `${pc(v)} of losses`, score: cost('allowed_mate'),
      says: `${s.allowedMateLosses} of your last ${s.losses} losses ended in a mate you could have stopped a move earlier.`,
      action: 'When an enemy queen or rook moves toward your king, look at every check they have next.', about: 'mates you could have stopped', example: (f) => f.tag === 'allowed_mate' });
  }

  // ---- Tactics: at least 8 chances ----
  if (s.chances >= 8) {
    const rate = s.found / s.chances, t1 = n ? (s.missedCost / n) * (s.missedGames / n) : 0;
    out.push({ id: 'T1', group: 'tactics', strength: false, title: 'Chances missed', on: rate < 0.4, value: 1 - rate, show: (v) => `${pc(1 - v)} found`, score: t1,
      says: `You had a clear winning move ${s.chances} times in your last ${n} games and found it ${s.found} times.`,
      action: 'Spend ten minutes a day on positions from your own games in Practice.', about: 'winning moves you missed', example: (f) => !!f.chance && !f.found, practice: true });
    const [motif, count] = Object.entries(s.byMotif).filter(([m]) => MOTIF_ACTION[m]).sort((a, b) => b[1] - a[1])[0] ?? [];
    if (motif) out.push({ id: `T2:${motif}`, group: 'tactics', strength: false, title: 'One motif you miss', on: count! / s.missed >= 0.4,
      value: count! / s.missed, show: (v) => `${pc(v)} of misses`, score: t1 * (count! / s.missed),
      says: `Most of the chances you missed were ${MOTIF_NAME[motif]}s, ${count} of ${s.missed}.`, action: MOTIF_ACTION[motif],
      about: `${MOTIF_NAME[motif]}s`, example: (f) => f.chance === motif && !f.found, practice: true });
    out.push({ id: 'T3', group: 'tactics', strength: false, title: 'Mate on the board', on: s.mates.missed >= 3, value: s.mates.missed, show: (v) => `${v} times`, score: cost('missed_mate'),
      says: `You had a mate in 3 or fewer ${s.mates.missed} times and played something else.`,
      action: 'Look at all your checks first, even the ones that seem to lose material.', about: 'mates on the board', example: (f) => f.tag === 'missed_mate', practice: true });
  }

  // ---- Time: 5 timed games and at least 30 moves in low time ----
  const t = s.time;
  if (t.games >= 5 && t.lowMoves >= 30 && t.control) {
    const { current, suggested } = suggest(t.control), low = t.lowAccuracy ?? 0, normal = t.normalAccuracy ?? 0;
    out.push({ id: 'C1', group: 'time', strength: false, title: 'Low time', on: low <= normal * (2 / 3), value: normal - low, show: (v) => `${Math.round(v)} points lower`, score: (normal - low) / 3,
      says: `Your accuracy falls from ${normal} to ${low} when you have under ${t.lowThreshold} seconds.`,
      action: `Try ${suggested} instead of ${current} for a week.`, about: 'playing in low time', example: (f) => serious(f) && f.left != null && f.left < t.lowThreshold * 1000 });
    out.push({ id: 'C2', group: 'time', strength: false, title: 'Losses on time', on: t.losses >= 3 && t.losses >= s.losses / 5, value: t.losses, show: (v) => `${v} losses`, score: n ? (t.losses / n) * 30 : 0,
      says: `${t.losses} of your last ${s.losses} losses were on time, ${t.notLost} of them in positions that were not lost.`, action: 'Aim to have half your time left at move 20.' });
    out.push({ id: 'C3', group: 'time', strength: false, title: 'Slow start', on: (t.openingShare ?? 0) >= 0.35, value: t.openingShare ?? 0, show: pc, score: 2,
      says: `You spend ${pc(t.openingShare ?? 0)} of your time on the first 10 moves.`,
      action: 'Play the opening moves you know at a steady pace, and save your thinking for the first new position.' });
    out.push({ id: 'C4', group: 'time', strength: false, title: 'Quick mistakes', on: t.fast >= 3 && t.fast / Math.max(1, t.mistakes) >= 0.3, value: t.fast / Math.max(1, t.mistakes),
      show: (v) => `${pc(v)} of mistakes`, score: n ? (t.fast / n) * 20 : 0,
      says: `${t.fast} of your mistakes came on moves played in under 3 seconds with time to spare.`,
      action: "Before every capture or check, pause for one breath and look at your opponent's reply.", about: 'quick mistakes',
      example: (f) => serious(f) && (f.spent ?? Infinity) < 3000 && (f.left ?? 0) > 120000 });
  }

  // ---- Phases: 10 games (and 150 moves in a phase to judge it) ----
  if (n >= 10) {
    const phases = (['opening', 'middlegame', 'endgame'] as Phase[]).filter((p) => s.phase[p].moves >= 150 && s.phase[p].accuracy != null && s.accuracy != null);
    const gap = (p: Phase) => s.accuracy! - s.phase[p].accuracy!;
    const weakest = phases.sort((a, b) => gap(b) - gap(a))[0];
    if (weakest) out.push({ id: `P1:${weakest}`, group: 'phases', strength: false, title: 'Weakest phase', on: gap(weakest) >= 8, value: gap(weakest),
      show: (v) => `${Math.round(v)} points below`, score: gap(weakest) / 2,
      says: `Your ${weakest} accuracy is ${s.phase[weakest].accuracy}, against ${s.accuracy} across your games.`, action: PHASE_ACTION[weakest],
      about: `your ${weakest}`, example: (f) => f.phase === weakest && serious(f) });
    out.push({ id: 'P2', group: 'phases', strength: false, title: 'Winning games slip', on: s.leadLost >= 3 && s.leadLost >= s.leads / 3, value: s.leads ? s.leadLost / s.leads : 0,
      show: (v) => `${pc(1 - v)} converted`, score: (s.leadLost / n) * 10,
      says: `You were clearly winning in ${s.leads} games and won ${s.leads - s.leadLost} of them.`,
      action: "When ahead, trade pieces rather than pawns, and check your opponent's threats before each attack." });
    if (s.firstError != null) out.push({ id: 'P3', group: 'phases', strength: false, title: 'Early trouble', on: s.firstError <= 12, value: 40 - s.firstError,
      show: (v) => `move ${Math.round(40 - v)}`, score: 5,
      says: `Your first serious mistake comes at move ${Math.round(s.firstError)} on average.`,
      action: 'For the next 10 games, finish developing and castle before you start anything sharp.', about: 'early mistakes', example: (f) => serious(f) && f.move <= 12 });
    const ke = tag('king_exposed').games;
    out.push({ id: 'P4', group: 'phases', strength: false, title: 'King left open', on: ke >= 3, value: ke / n, show: inGames, score: cost('king_exposed'),
      says: `Pawn moves in front of your king led to trouble in ${ke} of your last ${n} games.`,
      action: 'Leave the three pawns in front of your king alone unless you are attacking with them.', about: 'pawns in front of your king', example: (f) => !!f.exposed });
  }

  // ---- Openings: 5 games in that opening and colour ----
  for (const o of s.openings.filter((o) => o.games >= 5)) {
    const id = `${o.family}:${o.colour}`;
    out.push({ id: `O1:${id}`, group: 'openings', strength: false, title: 'Hard opening', on: o.score <= 0.3 && (s.score ?? 0) - o.score >= 0.15,
      value: 1 - o.score, show: (v) => `${pc(1 - v)} scored`, score: ((s.score ?? 0) - o.score) * 10 * (o.games / Math.max(1, s.games)),
      says: `With ${colourName(o.colour)} in the ${o.family}, you have scored ${pc(o.score)} from ${o.games} games.`,
      action: `Replay the first 10 moves of your last loss in it, then try it three times against the bot at level ${level}.` });
    out.push({ id: `S4:${id}`, group: 'strengths', strength: true, title: 'A good opening', on: o.score >= 0.65, value: o.score, show: pc, score: o.score * 10,
      says: `The ${o.family} suits you with ${colourName(o.colour)}, ${pc(o.score)} from ${o.games} games.`, action: 'Keep it, and learn one new line in it this month.' });
  }
  if (games.filter((g) => g.opening).length >= 5 && s.outOfBook != null && s.lossPerMove) {
    out.push({ id: 'O2', group: 'openings', strength: false, title: 'Lost after the book', on: s.outOfBook >= 2 * s.lossPerMove, value: s.outOfBook / s.lossPerMove,
      show: (v) => `${v.toFixed(1)}× your usual loss`, score: s.outOfBook * 2.5,
      says: `You play the known moves of your openings well, then give up ${Math.round(s.outOfBook * 5)}% in the five moves after.`,
      action: 'When the moves you know run out, take an extra minute to choose a plan before you move.' });
  }
  if (s.games >= 5 && s.accuracy != null) {
    out.push({ id: 'O3', group: 'openings', strength: false, title: 'Many openings', on: s.whiteFirst.length >= 6 && (s.phase.opening.accuracy ?? 100) < s.accuracy,
      value: s.whiteFirst.length, show: (v) => `${v} first moves`, score: 2,
      says: `You have played ${s.whiteFirst.length} different openings with White in your last ${s.games} games.`, action: 'Choose one first move with White and keep it for 10 games.' });
  }

  // ---- Strengths: 10 games ----
  if (n >= 10) {
    const phases = (['opening', 'middlegame', 'endgame'] as Phase[]).filter((p) => s.phase[p].moves >= 150 && s.phase[p].accuracy != null && s.accuracy != null);
    const best = phases.sort((a, b) => s.phase[b].accuracy! - s.phase[a].accuracy!)[0];
    if (best) {
      const lead = s.phase[best].accuracy! - s.accuracy!;
      out.push({ id: `S1:${best}`, group: 'strengths', strength: true, title: 'Strong phase', on: lead >= 8, value: lead, show: (v) => `${Math.round(v)} points above`, score: lead,
        says: `Your ${best} is the strongest part of your game, at ${s.phase[best].accuracy} accuracy.`,
        action: best === 'endgame' ? 'Steer toward it: trade down when level.' : 'Steer toward it: choose sharper lines that reach it early.' });
    }
    out.push({ id: 'S2', group: 'strengths', strength: true, title: 'Comebacks', on: s.comebacks >= 3, value: s.comebacks, show: (v) => `${v} games`, score: s.comebacks * 3,
      says: `You saved ${s.comebacks} games from a lost position. You keep finding chances.`, action: 'When behind, keep pieces on the board and set problems rather than trading.' });
    if (s.chances >= 8) out.push({ id: 'S3', group: 'strengths', strength: true, title: 'Sharp eye', on: s.found / s.chances >= 0.7, value: s.found / s.chances, show: pc, score: (s.found / s.chances) * 20,
      says: `You found ${s.found} of ${s.chances} winning tactics.`, action: `Try the bot one level up, at ${Math.min(8, level + 1)}.` });
  }
  return out;
}

// ---- Picking, keeping and retiring (state lives in localStorage; this is pure) ----
export type Shown = { id: string; title: string; since: string; at: number; value0: number; offAt?: number };
export type TipState = { shown: Shown[]; hidden: Record<string, string>; notes: { id: string; text: string; until: string }[]; changed?: string };
export const emptyState = (): TipState => ({ shown: [], hidden: {}, notes: [] });
const DAY = 864e5;
const groupOf = (id: string) => GROUP[id[0]];

// `games` counts eligible games so far, so "10 games since" can be measured.
export function pickTips(tips: Tip[], st: TipState, now: Date, games: number) {
  const t = now.getTime(), iso = now.toISOString(), later = (days: number) => new Date(t + days * DAY).toISOString();
  const byId = new Map(tips.map((x) => [x.id, x]));
  const hidden = Object.fromEntries(Object.entries(st.hidden).filter(([, until]) => Date.parse(until) > t));
  const notes = st.notes.filter((n) => Date.parse(n.until) > t);
  let changed = st.changed;
  // Note when a shown tip's trigger went false, so "false for 10 straight games" can be told.
  let shown: Shown[] = st.shown.filter((e) => !hidden[e.id]).map((e) => ({ ...e, offAt: byId.get(e.id)?.on ? undefined : e.offAt ?? games }));

  if (!changed || t - Date.parse(changed) >= DAY || !shown.length) { // the shown set changes at most once a day
    const keep: Shown[] = [];
    for (const e of shown) {
      const tip = byId.get(e.id), age = t - Date.parse(e.since), strength = groupOf(e.id) === 'strengths';
      if (!strength) {
        const improved = tip && tip.value <= e.value0 * (2 / 3), offLong = e.offAt != null && games - e.offAt >= 10;
        if (improved || offLong) {
          notes.push({ id: e.id, until: later(7), text: tip ? `${e.title}: ${tip.show(e.value0)} before, ${tip.show(tip.value)} now.` : `${e.title}: it has stopped showing up in your games.` });
          hidden[e.id] = later(14); changed = iso; continue; // rests, so it doesn't come straight back
        }
        if (age >= 30 * DAY && tip && tip.value >= e.value0) { hidden[e.id] = later(14); changed = iso; continue; } // stuck: step aside
      } else if (!tip?.on && age >= 14 * DAY && games - e.at >= 10) { changed = iso; continue; }
      keep.push(e);
    }
    shown = keep;
    const groups = new Set(shown.map((e) => groupOf(e.id)));
    const free = tips.filter((x) => x.on && !hidden[x.id] && !shown.some((e) => e.id === x.id))
      .sort((a, b) => b.score - a.score || ORDER.indexOf(a.group) - ORDER.indexOf(b.group));
    for (const x of free) {
      const weak = shown.filter((e) => groupOf(e.id) !== 'strengths').length, strong = shown.length - weak;
      if (groups.has(x.group) || (x.strength ? strong >= 1 : weak >= 2)) continue; // one per group; 2 weaknesses, 1 strength
      shown.push({ id: x.id, title: x.title, since: iso, at: games, value0: x.value });
      groups.add(x.group); changed = iso;
    }
  }
  const state: TipState = { shown, hidden, notes, changed };
  const list = shown.flatMap((e) => byId.get(e.id) ?? []).sort((a, b) => +a.strength - +b.strength); // weaknesses first
  return { state, tips: list, notes: notes.map((n) => n.text) };
}

// "Not now": hidden for 14 days, and the slot can be filled straight away.
export function dismiss(st: TipState, id: string, now: Date): TipState {
  return { ...st, shown: st.shown.filter((e) => e.id !== id), hidden: { ...st.hidden, [id]: new Date(now.getTime() + 14 * DAY).toISOString() }, changed: undefined };
}

// The review tip: the first move of yours in this game that shows a shown weakness tip's pattern.
export function reviewTip(shown: Tip[], mine: Fact[]) {
  for (const f of mine) for (const tip of shown) if (!tip.strength && tip.about && tip.example?.(f))
    return { ply: f.ply, text: `Move ${f.move} is the same pattern as your tip about ${tip.about}.` };
  return null;
}
