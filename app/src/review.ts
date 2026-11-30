// Review maths (PRD "Review", coaching-spec "Per move"). Pure, so it is tested without a browser.

// Engine view of each position, from White's side. cp has one entry per position (moves + 1 when complete);
// best[i] and cp2[i] are the top move from position i and the second line's score ('' / null when there is none).
export type Analysis = { cp: number[]; best: string[]; cp2: (number | null)[] };
export type Label = 'best' | 'good' | 'inaccuracy' | 'mistake' | 'blunder';
export const MATE = 10000; // a mate in n scores MATE - n (bot.ts `score`)

// Win chance for the side the score is from, 0 to 100 (the usual logistic curve).
export const winPct = (cp: number) => 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * Math.max(-1500, Math.min(1500, cp)))) - 1);

export const labelOf = (lost: number, isBest: boolean): Label =>
  isBest ? 'best' : lost < 10 ? 'good' : lost < 20 ? 'inaccuracy' : lost < 30 ? 'mistake' : 'blunder';

// One entry per move: win % the mover lost and its label, or null while that move is not analysed yet.
export function moveLabels(a: Analysis, moves: { lan: string; color: 'w' | 'b' }[]) {
  return moves.map((m, i) => {
    if (a.cp[i + 1] == null) return null;
    const s = m.color === 'w' ? 1 : -1, lost = Math.max(0, winPct(s * a.cp[i]) - winPct(s * a.cp[i + 1]));
    return { lost, label: labelOf(lost, m.lan === a.best[i]) };
  });
}

// Game accuracy 0-100 from the win % lost on each move (the common online formula), or null with no moves.
export function accuracy(lost: number[]): number | null {
  if (!lost.length) return null;
  const each = lost.map((l) => Math.min(100, Math.max(0, 103.1668 * Math.exp(-0.04354 * l) - 3.1669)));
  return Math.round(each.reduce((a, b) => a + b, 0) / each.length);
}

// "+1.2", "-0.4", "M3" (White mates in 3), "-M2" (Black mates in 2), "#" (mate on the board).
export function evalText(cp: number): string {
  if (Math.abs(cp) > MATE - 500) { const n = MATE - Math.abs(cp); return n === 0 ? '#' : `${cp < 0 ? '-' : ''}M${n}`; }
  return `${cp > 0 ? '+' : ''}${(cp / 100).toFixed(1)}`;
}
