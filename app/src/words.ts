// Moves in plain words: read out after every move (ui-kit "Keyboard and screen reader play") and the one-sentence
// "why" on the review move card, from the move's motif tag (facts.ts). Pure, so it is tested without a browser.
import { Chess, type Move } from 'chess.js';
import type { Fact } from './facts.ts';

export const PIECE: Record<string, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
const SIDE = { w: 'white', b: 'black' } as const;

// "white knight to f3, check", "black pawn takes bishop on e4", "white castles kingside, checkmate".
export function moveWords(m: Pick<Move, 'color' | 'piece' | 'to' | 'san' | 'captured' | 'promotion' | 'flags'>): string {
  const end = m.san.endsWith('#') ? ', checkmate' : m.san.endsWith('+') ? ', check' : '';
  if (m.flags.includes('k') || m.flags.includes('q')) return `${SIDE[m.color]} castles ${m.flags.includes('k') ? 'king' : 'queen'}side${end}`;
  const what = m.captured ? `takes ${PIECE[m.captured]} on ${m.to}${m.flags.includes('e') ? ' en passant' : ''}` : `to ${m.to}`;
  return `${SIDE[m.color]} ${PIECE[m.piece]} ${what}${m.promotion ? `, becomes a ${PIECE[m.promotion]}` : ''}${end}`;
}

// What went wrong with a move, in one sentence. reply: the engine's best answer (uci) in the position after it.
// mine: the move was the player's own ("Your queen…"), else the side's colour ("White's queen…").
export function whyWords(f: Fact, m: Pick<Move, 'piece' | 'to' | 'after' | 'color'>, reply: string | undefined, mine: boolean): string | null {
  const whose = mine ? 'Your' : `${SIDE[m.color][0].toUpperCase()}${SIDE[m.color].slice(1)}'s`;
  let r: Move | null = null;
  if (reply) try { r = new Chess(m.after).move({ from: reply.slice(0, 2), to: reply.slice(2, 4), promotion: reply[4] }); } catch { r = null; }
  switch (f.tag) {
    case 'allowed_mate': return 'This let the other side force mate.';
    case 'missed_mate': return 'There was a forced mate here.';
    case 'hung_moved_piece': return `${whose} ${PIECE[m.piece]} on ${m.to} could simply be taken.`;
    case 'hung_left_behind': return r?.captured ? `${whose} ${PIECE[m.piece]} moved and left the ${PIECE[r.captured]} on ${r.to} undefended.` : null;
    case 'allowed_fork': return r ? `It allowed a fork: the ${PIECE[r.piece]} on ${r.to} attacks two pieces at once.` : null;
    case 'allowed_pin_skewer': return r ? `It allowed a pin or skewer by the ${PIECE[r.piece]} on ${r.to}.` : null;
    case 'missed_capture': return 'There was free material to take.';
    case 'back_rank': return 'It left the back rank open to a mate threat.';
    case 'king_exposed': return 'The pawn move opened up the king.';
  }
  if (f.chance && !f.found) return f.chance === 'other' ? 'There was a winning move here.'
    : f.chance === 'free material' ? 'There was material to win here.' : `There was a winning ${f.chance} here.`;
  return null;
}
