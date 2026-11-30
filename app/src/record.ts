// One saved game (PRD "Game storage", coaching-spec "Per game"). Pure, so it is tested without a browser.
import { Chess } from 'chess.js';
import type { Analysis } from './review.ts';

export type Color = 'w' | 'b';
export type Mode = 'bot' | 'pass';
export type GameRecord = {
  id: string; v: 1;
  date: string;                 // start, ISO
  ended?: string;               // end, ISO; missing while the game is going
  mode: Mode;
  level?: number; bot?: string; // bot games: level 1-8 and its name
  player: Color | null;         // the device owner's side; null in pass and play when no side was picked
  analyse: boolean;             // false when the owner played no side
  timeControl: { base: number; inc: number } | null; // seconds; null = untimed
  result: '1-0' | '0-1' | '1/2-1/2' | '*';
  how: string;                  // checkmate, resignation, time, stalemate, repetition, insufficient material, fifty moves, abandoned; '' while going
  undos: number; hints: number;
  clocks: number[];             // ms left for the mover after each ply (timed games)
  pgn: string;                  // with [%clk] comments in timed games
  analysis?: Analysis;          // engine review, filled in after the game (review-screen.ts)
  feltHuman?: number | null; note?: string; keptMistakes?: number; speed?: number; // feel-prototype feedback
};

// The game's moves, verbose, from its PGN.
export const movesOf = (r: { pgn: string }) => { const g = new Chess(); g.loadPgn(r.pgn); return g.history({ verbose: true }); };

const clk = (ms: number) => {
  const s = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(s / 3600)}:${String(Math.floor(s / 60) % 60).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
};

// PGN of `game` with each ply's clock as a [%clk h:mm:ss] comment.
export function pgnWithClocks(game: Chess, clocks: number[]): string {
  if (!clocks.length) return game.pgn();
  const h = game.history({ verbose: true }), c = new Chess(h[0]?.before);
  for (const [k, v] of Object.entries(game.getHeaders())) c.setHeader(k, v);
  h.forEach((m, i) => { c.move(m.san); if (clocks[i] != null) c.setComment(`[%clk ${clk(clocks[i])}]`); });
  return c.pgn();
}

// How many plies one press of Undo takes back. Against the bot: your move and its reply, or just your
// move while it is still thinking; never the bot's opening move alone.
export function undoPlies(mode: Mode, turn: Color, you: Color, plies: number): number {
  if (mode === 'pass') return Math.min(1, plies);
  if (turn !== you) return Math.min(1, plies); // the last move was yours
  return plies >= 2 ? 2 : 0;                    // the last move was the bot's
}

// The result and how it ended, from the final position (resignation and time come from outside).
export function outcome(game: Chess, reason?: 'resignation' | 'time', loser?: Color): { result: GameRecord['result']; how: string; loser?: Color } {
  if (!reason && game.isCheckmate()) { reason = undefined; loser = game.turn(); }
  if (loser) return { result: loser === 'w' ? '0-1' : '1-0', how: reason ?? 'checkmate', loser };
  const how = game.isStalemate() ? 'stalemate' : game.isThreefoldRepetition() ? 'repetition' : game.isInsufficientMaterial() ? 'insufficient material' : 'fifty moves';
  return { result: '1/2-1/2', how };
}

// Imported files are untrusted: keep only records with an id and a PGN chess.js can read.
export function validRecords(data: unknown): GameRecord[] {
  if (!Array.isArray(data)) return [];
  return data.filter((r): r is GameRecord => {
    if (!r || typeof r !== 'object' || typeof r.id !== 'string' || typeof r.pgn !== 'string') return false;
    try { new Chess().loadPgn(r.pgn); return true; } catch { return false; }
  });
}
