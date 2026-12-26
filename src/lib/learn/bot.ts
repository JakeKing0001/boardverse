/** Avversario del corso: Stockfish dà un voto alle mosse e questo file aggiunge gli errori. */
export interface BotLevel {
  /** Mosse che Stockfish guarda in avanti. */
  depth: number;
  /** Errore massimo nel dare un voto a una mossa, in centesimi di pedone. */
  noise: number;
  /** Probabilità di giocare una mossa qualsiasi. */
  careless: number;
}

export interface RankedMove {
  uci: string;
  /** Voto per chi muove, in centesimi di pedone. */
  score: number;
}

/** Un livello per sezione, dal più debole. */
export const BOT_LEVELS: BotLevel[] = [
  { depth: 1, noise: 600, careless: 0.42 },
  { depth: 1, noise: 460, careless: 0.28 },
  { depth: 1, noise: 350, careless: 0.18 },
  { depth: 1, noise: 280, careless: 0.12 },
  { depth: 1, noise: 225, careless: 0.08 },
  { depth: 2, noise: 155, careless: 0.04 },
  { depth: 3, noise: 130, careless: 0.03 },
];

/** Sceglie una mossa. `random` dà numeri fra 0 e 1, così le prove si possono ripetere. */
export function pickBotMove(moves: RankedMove[], level: BotLevel, random: () => number = Math.random): string {
  if (random() < level.careless) return moves[Math.floor(random() * moves.length)].uci;
  const judged = moves.map(({ uci, score }) => ({ uci, score: score + (random() * 2 - 1) * level.noise }));
  return judged.reduce((best, move) => (move.score > best.score ? move : best)).uci;
}
