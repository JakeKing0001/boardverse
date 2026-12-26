import type { Chess, Color } from 'chess.js';
import type { MatchGoal } from './exercise';

const VALUES: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

/** Mosse da giocare negli obiettivi che finiscono prima del matto. */
export const GOAL_MOVES: Partial<Record<MatchGoal, number>> = { keep: 10, opening: 10 };
const KEEP_LEAD = 3;
const PROMOTE_LEAD = 4;
/** Nelle prime mosse un pedone in meno non conta. */
const OPENING_LEAD = -1;

export type MatchResult = 'playing' | 'won' | 'mated' | 'draw' | 'failed';

/** Punti di vantaggio di un colore. */
export function materialLead(chess: Chess, color: Color): number {
  return chess.board().flat().reduce((sum, piece) => (
    piece ? sum + VALUES[piece.type] * (piece.color === color ? 1 : -1) : sum
  ), 0);
}

export function readMatch(chess: Chess, me: Color, goal: MatchGoal): MatchResult {
  if (chess.isCheckmate()) return chess.turn() === me ? 'mated' : 'won';
  if (chess.isDraw() || chess.isStalemate()) return 'draw';
  // Gli obiettivi si controllano dopo la risposta dell'avversario.
  if (chess.turn() !== me) return 'playing';

  const mine = chess.history({ verbose: true }).filter((move) => move.color === me);
  const lead = materialLead(chess, me);
  if (goal === 'promote' && mine.some((move) => move.promotion) && lead >= PROMOTE_LEAD) return 'won';
  const limit = GOAL_MOVES[goal];
  if (!limit || mine.length < limit) return 'playing';
  if (goal === 'keep') return lead >= KEEP_LEAD ? 'won' : 'failed';
  const hasCastled = mine.some((move) => move.isKingsideCastle() || move.isQueensideCastle());
  return hasCastled && lead >= OPENING_LEAD ? 'won' : 'failed';
}
