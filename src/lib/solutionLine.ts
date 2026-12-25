import { Chess, type Move } from 'chess.js';
import { parseUciMove } from './stockfish';

export interface SolutionLine {
  /** Posizione dopo l'ultima mossa. */
  position: Chess;
  moves: Move[];
  isMate: boolean;
}

/** Nullo se la posizione non è valida o una mossa non è legale. */
export function readSolution(fen: string, uciMoves: string[]): SolutionLine | null {
  try {
    const position = new Chess(fen);
    const moves = uciMoves.map((uci) => position.move(parseUciMove(uci)!));
    return { position, moves, isMate: position.isCheckmate() };
  } catch {
    return null;
  }
}

/** Mosse numerate, come `1. Dg8+ Txg8 2. Cf7#`; `1…` se comincia il Nero. */
export function numberMoves(moves: { color: 'w' | 'b' }[], sans: string[]): string {
  let number = 1;
  return moves.map(({ color }, index) => {
    const prefix = color === 'w' ? `${number}. ` : index === 0 ? `${number}… ` : '';
    if (color === 'b') number += 1;
    return prefix + sans[index];
  }).join(' ');
}
