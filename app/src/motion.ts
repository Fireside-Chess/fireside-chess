// Motion planner (motion-spec.md "How it will be built"): turns one chess move into a
// timeline of segments plus sound cues. Pure, so it runs and is tested without a screen.
import { tokens as T } from './tokens.ts';

export type Vec = { x: number; z: number };
export type Path = 'carry' | 'hop' | 'slide' | 'drop' | 'down' | 'return' | 'toRow';
export type Who = 'mover' | 'captured' | 'rook' | 'pawnOut' | 'promo';
export type Seg = { who: Who; path: Path; from: Vec; to: Vec; t0: number; dur: number; peak: number; startY: number; endY: number; rev?: boolean };
export type SoundKind = 'place' | 'capture' | 'slide' | 'pickup' | 'check' | 'clock' | 'tap';
export type Cue = { at: number; kind: SoundKind; vol: number; piece: string; len?: number };
export type Plan = { segs: Seg[]; cues: Cue[]; contact: number; end: number };

// Subset of chess.js's verbose move.
export type MoveIn = { from: string; to: string; piece: string; color: 'w' | 'b'; flags: string; captured?: string; promotion?: string };
export type PlanOpts = {
  bot?: boolean;                               // bot / online move: slower, short pause first
  drag?: { x: number; y: number; z: number };  // piece released from a drag at this point
  fromY?: number;                              // piece already lifted (tap-selected) to this height
  check?: boolean; timed?: boolean;
  slot?: Vec; pawnSlot?: Vec;                  // captured-row spots for a captured piece / promoted pawn
  speed?: number;                              // overrides the Move speed setting (0 = Instant)
};

// Calm motion (motion-spec "Reduced motion"): set from Settings or the device; read by the planner and the scene.
export const pref = { calm: false };

// The captured row stands on the desk, this far below the board's playing surface.
export const DESK_Y = -0.48;

export const sq = (s: string): Vec => ({ x: s.charCodeAt(0) - 97 - 3.5, z: 3.5 - (Number(s[1]) - 1) });
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
export const minJerk = (t: number) => t * t * t * (10 - 15 * t + 6 * t * t);
const easeLift = (t: number) => 1 - Math.pow(1 - t, 3); // close to cubic-bezier(.2,.8,.3,1)

export function planMove(m: MoveIn, o: PlanOpts = {}): Plan {
  const k = (o.speed ?? T.speed) * (o.bot ? T.botSpeed : 1), d0 = o.bot ? T.botDelayMs : 0;
  const ms = (v: number) => v * k;
  const a = sq(m.from), b = sq(m.to);
  const cheb = Math.max(Math.abs(b.x - a.x), Math.abs(b.z - a.z)), dist = Math.hypot(b.x - a.x, b.z - a.z);
  const capture = m.flags.includes('c') || m.flags.includes('e');
  const castle = m.flags.includes('k') || m.flags.includes('q');
  const segs: Seg[] = [], cues: Cue[] = [];
  const seg = (who: Who, path: Path, from: Vec, to: Vec, t0: number, dur: number, peak = 0, startY = 0) =>
    segs.push({ who, path, from, to, t0, dur, peak, startY, endY: path === 'toRow' ? DESK_Y : 0 });

  if (o.timed) cues.push({ at: 0, kind: 'clock', vol: 0.35, piece: m.piece });

  // The mover.
  let path: Path, dur: number, peak: number;
  if (o.drag) { path = 'drop'; dur = ms(T.placeMs); peak = 0; }
  else if (pref.calm) { path = 'slide'; dur = Math.min(ms(1), 1) * 160; peak = 0; } // glides flat in 160 ms (0 at Instant)
  else if (m.piece === 'n') { path = 'hop'; dur = ms(T.knightMs); peak = T.knightPeak; }
  else if (castle) { path = 'carry'; dur = ms(380); peak = T.carryPeak; }
  else if (!capture && cheb <= 2) { path = 'slide'; dur = ms(T.slideBase + T.slidePerSq * cheb); peak = T.slideLift; }
  else { path = 'carry'; dur = ms(clamp(T.carryBase + T.carryPerSqrt * Math.sqrt(dist), T.carryMin, T.carryMax)); peak = Math.min(T.carryPeakMax, T.carryPeak + T.carryPeakPerSq * dist); }
  const from = o.drag ? { x: o.drag.x, z: o.drag.z } : a;
  seg('mover', path, from, b, d0, dur, peak, o.drag ? o.drag.y : o.fromY ?? 0);
  const contact = d0 + dur;
  if (path === 'slide') cues.push({ at: d0, kind: 'slide', vol: 1, piece: m.piece, len: dur });
  cues.push({ at: contact, kind: capture ? 'capture' : 'place', vol: 1, piece: m.piece });
  let end = contact + ms(T.settleMs);

  if (capture && m.captured) {
    // En passant: the captured pawn sits beside the attacker, on the attacker's start rank.
    const at = m.flags.includes('e') ? sq(m.to[0] + m.from[1]) : b;
    const t0 = Math.max(d0, contact - ms(T.captureLeadMs)), d = ms(T.captureRowMs);
    seg('captured', 'toRow', at, o.slot ?? at, t0, d, pref.calm ? 0 : T.captureRowPeak);
    cues.push({ at: t0 + d, kind: 'place', vol: 0.45, piece: m.captured });
    end = Math.max(end, t0 + d);
  }
  if (castle) {
    const r = m.color === 'w' ? '1' : '8', kside = m.flags.includes('k');
    const rf = sq((kside ? 'h' : 'a') + r), rt = sq((kside ? 'f' : 'd') + r);
    const t0 = contact + ms(T.castleRookDelay), d = ms(T.castleRookMs);
    seg('rook', pref.calm ? 'slide' : 'carry', rf, rt, t0, d, pref.calm ? 0 : T.castleRookPeak);
    cues.push({ at: t0 + d, kind: 'place', vol: 0.85, piece: 'r' });
    end = t0 + d + ms(T.settleMs);
  }
  if (m.promotion) {
    const t0 = contact + ms(T.settleMs);
    seg('pawnOut', 'toRow', b, o.pawnSlot ?? b, t0, ms(300), T.captureRowPeak);
    seg('promo', 'down', b, b, t0, ms(260), 0, 0.9);
    cues.push({ at: t0 + ms(260), kind: 'place', vol: 1, piece: m.promotion }, { at: t0 + ms(300), kind: 'tap', vol: 0.5, piece: m.promotion });
    end = Math.max(end, t0 + ms(300) + ms(T.settleMs));
  }
  if (o.check) cues.push({ at: contact + T.checkDelayMs, kind: 'check', vol: 1, piece: 'k' });
  return { segs, cues: cues.sort((x, y) => x.at - y.at), contact, end };
}

// Illegal or cancelled drop: low arc back home, quiet landing.
export function planReturn(drag: { x: number; y: number; z: number }, home: string, piece: string): Plan {
  const dur = T.returnMs * T.speed;
  return { segs: [{ who: 'mover', path: 'return', from: { x: drag.x, z: drag.z }, to: sq(home), t0: 0, dur, peak: 0.18, startY: drag.y, endY: 0 }],
    cues: [{ at: dur, kind: 'place', vol: 0.6, piece }], contact: dur, end: dur + T.settleMs * T.speed };
}

// Position of a segment at time t (ms since the plan started). y is height above the board.
export function sample(s: Seg, t: number) {
  const u0 = s.dur > 0 ? clamp((t - s.t0) / s.dur, 0, 1) : t >= s.t0 ? 1 : 0, u = s.rev ? 1 - u0 : u0, h = minJerk(u);
  let x = s.from.x + (s.to.x - s.from.x) * h, z = s.from.z + (s.to.z - s.from.z) * h, y = 0;
  if (s.path === 'carry' || s.path === 'hop' || s.path === 'slide') y = s.startY * (1 - u) ** 2; // already lifted: blend down
  switch (s.path) {
    case 'slide': y += s.peak * Math.sin(Math.PI * u); break;
    case 'hop': y += s.peak * 4 * u * (1 - u); break;
    case 'toRow': y = s.peak * 4 * u * (1 - u) + s.endY * h; break;
    case 'carry': {
      const rise = Math.min(T.hoverMs / s.dur, 0.3) || 0.3, fall = Math.min(T.placeMs / s.dur, 0.35) || 0.35;
      y += u < rise ? s.peak * easeLift(u / rise) : u > 1 - fall ? s.peak * (1 - ((u - 1 + fall) / fall) ** 2) : s.peak;
      break;
    }
    case 'drop': { const e = 1 - (1 - u) ** 2; x = s.from.x + (s.to.x - s.from.x) * e; z = s.from.z + (s.to.z - s.from.z) * e; y = s.startY * (1 - u * u); break; }
    case 'down': y = s.startY * (1 - u * u); break;
    case 'return': y = s.startY * (1 - u) + s.peak * Math.sin(Math.PI * u); break;
  }
  return { x, y, z, u };
}

// Undo (motion-spec "Undo and takeback"): the move's own plan played backward at 0.8x the time.
// Each piece lands where its forward segment started; same sounds at 70% volume.
export function reversePlan(p: Plan, k = 0.8): Plan {
  const segs = p.segs.map((s) => ({ ...s, t0: (p.end - s.t0 - s.dur) * k, dur: s.dur * k, rev: true }));
  const cues: Cue[] = [];
  for (const s of segs) {
    if (s.path === 'slide') cues.push({ at: s.t0, kind: 'slide', vol: 0.7, piece: 'p', len: s.dur });
    if (s.who !== 'promo') cues.push({ at: s.t0 + s.dur, kind: 'place', vol: 0.7, piece: 'p' });
  }
  const end = Math.max(0, ...segs.map((s) => s.t0 + s.dur)) + (k ? T.settleMs * T.speed : 0); // k = 0: instant, no settle
  return { segs, cues: cues.sort((a, b) => a.at - b.at), contact: end, end };
}

// Pass-and-play camera walk (motion-spec "Two-player turning camera"): at u in 0..1, how far round
// the half turn it is, how many degrees it has risen and how much it has pulled back.
export function orbitAt(u: number) {
  u = clamp(u, 0, 1);
  const bump = Math.sin(Math.PI * u);
  return { turn: (1 - Math.cos(Math.PI * u)) / 2, riseDeg: 10 * bump, pull: 0.06 * bump };
}

// Premove targets: where the piece could go once the opponent has moved, by geometry alone (any square
// on its lines, pawn diagonals always). The real move is checked when it is played.
export function premoveTargets(square: string, piece: string, color: 'w' | 'b'): string[] {
  const f = square.charCodeAt(0) - 97, r = Number(square[1]) - 1, out: string[] = [];
  const add = (df: number, dr: number) => { const x = f + df, y = r + dr; if (x >= 0 && x < 8 && y >= 0 && y < 8) out.push(String.fromCharCode(97 + x) + (y + 1)); };
  const rays = (dirs: number[][]) => dirs.forEach(([a, b]) => { for (let i = 1; i < 8; i++) add(a * i, b * i); });
  const diag = [[1, 1], [1, -1], [-1, 1], [-1, -1]], line = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const fwd = color === 'w' ? 1 : -1;
  switch (piece) {
    case 'p': add(0, fwd); if (r === (color === 'w' ? 1 : 6)) add(0, 2 * fwd); add(1, fwd); add(-1, fwd); break;
    case 'n': [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]].forEach(([a, b]) => add(a, b)); break;
    case 'b': rays(diag); break;
    case 'r': rays(line); break;
    case 'q': rays([...diag, ...line]); break;
    case 'k':
      [...diag, ...line].forEach(([a, b]) => add(a, b));
      if (square === (color === 'w' ? 'e1' : 'e8')) { add(2, 0); add(-2, 0); }
      break;
  }
  return out;
}
