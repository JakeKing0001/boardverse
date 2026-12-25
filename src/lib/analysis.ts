import { Chess } from 'chess.js';
import type { ReplayableMove } from './chessState';
import { parseUciMove } from './stockfish';

/** Valutazione di Stockfish vista dal Bianco: in pedoni oppure mosse al matto. */
export interface Evaluation {
  pawns: number | null;
  mate: number | null;
  /** Mossa migliore in notazione UCI. */
  best: string | null;
}

export const VERDICTS = ['blunder', 'mistake', 'inaccuracy'] as const;
export type Verdict = (typeof VERDICTS)[number];

export interface PlayedMove {
  /** Posto della mossa nella partita, da 1. */
  ply: number;
  number: number;
  color: 'w' | 'b';
  san: string;
  from: string;
  to: string;
  uci: string;
  fenBefore: string;
}

export interface FlaggedMove extends PlayedMove {
  verdict: Verdict;
  bestSan: string;
  bestFrom: string;
  bestTo: string;
  before: Evaluation;
  after: Evaluation;
}

// Probabilità di vittoria persa con la mossa, in punti percentuali.
const THRESHOLDS: Record<Verdict, number> = { blunder: 15, mistake: 10, inaccuracy: 5 };

export function getPlayedMoves(initialFen: string, moves: ReplayableMove[]): PlayedMove[] {
  const chess = new Chess(initialFen);
  return moves.map((move, index) => {
    const played = chess.move({ from: move.from_sq, to: move.to_sq, promotion: move.promotion || undefined });
    return {
      ply: index + 1,
      number: Number(played.before.split(' ')[5]),
      color: played.color,
      san: played.san,
      from: played.from,
      to: played.to,
      uci: `${played.from}${played.to}${played.promotion ?? ''}`,
      fenBefore: played.before,
    };
  });
}

/** Posizioni da valutare: una prima di ogni mossa, più quella finale. */
export function getPositions(initialFen: string, moves: ReplayableMove[]): string[] {
  const chess = new Chess(initialFen);
  const positions = [chess.fen()];
  for (const move of moves) {
    chess.move({ from: move.from_sq, to: move.to_sq, promotion: move.promotion || undefined });
    positions.push(chess.fen());
  }
  return positions;
}

/** Una posizione già conclusa non ha bisogno del motore. */
export function evaluateFinished(fen: string): Evaluation | null {
  const chess = new Chess(fen);
  if (chess.isCheckmate()) return { pawns: null, mate: chess.turn() === 'w' ? -1 : 1, best: null };
  return chess.isGameOver() ? { pawns: 0, mate: null, best: null } : null;
}

/** Probabilità di vittoria del Bianco (0-100), con la curva usata da Lichess. */
export function winChance({ pawns, mate }: Evaluation): number {
  const centipawns = mate !== null
    ? Math.sign(mate) * 1_000
    : Math.min(1_000, Math.max(-1_000, (pawns ?? 0) * 100));
  return 100 / (1 + Math.exp(-0.00368208 * centipawns));
}

/** Confronta ogni mossa con quella migliore. */
export function flagMoves(played: PlayedMove[], evaluations: Evaluation[]): FlaggedMove[] {
  return played.flatMap((move, index) => {
    const before = evaluations[index];
    const after = evaluations[index + 1];
    const best = before.best ? parseUciMove(before.best) : null;
    if (!best || before.best === move.uci) return [];

    const change = winChance(before) - winChance(after);
    const loss = move.color === 'w' ? change : -change;
    const verdict = VERDICTS.find((name) => loss >= THRESHOLDS[name]);
    if (!verdict) return [];

    return [{
      ...move,
      verdict,
      bestSan: new Chess(move.fenBefore).move(best).san,
      bestFrom: best.from,
      bestTo: best.to,
      before,
      after,
    }];
  });
}
