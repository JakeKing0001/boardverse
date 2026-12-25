import { Chess } from "chess.js";
import type { GameEndReason, GameSummary } from "../types/domain";
import { replayStoredMoves, STANDARD_START_FEN, type ReplayableMove } from "./chessState";

export interface TimedMove extends ReplayableMove {
  created_at?: string;
}

export interface GameOutcome {
  result: "white" | "black" | "draw";
  reason: GameEndReason;
}

export interface GameClocks {
  white: number;
  black: number;
  turn: "w" | "b";
  /** Istante da cui corre il tempo di chi deve muovere; null se l'orologio è fermo. */
  runningSince: number | null;
}

export interface MoveRow {
  number: number;
  white: string | null;
  black: string | null;
}

/** Una posizione della partita, con la mossa che l'ha creata (assente all'inizio). */
export interface ReviewPosition {
  fen: string;
  isCheck: boolean;
  number?: number;
  color?: "w" | "b";
  san?: string;
  from?: string;
  to?: string;
}

/** Rigioca le mosse fino alla prima non valida, così una riga errata non svuota l'elenco. */
function replay(initialFen: string, moves: ReplayableMove[]): Chess {
  const chess = new Chess(initialFen);
  for (const move of moves) {
    try {
      chess.move({
        from: move.from_sq,
        to: move.to_sq,
        promotion: move.promotion || undefined,
      });
    } catch {
      break;
    }
  }
  return chess;
}

/** Righe dell'elenco mosse: numero, mossa del Bianco, mossa del Nero. */
export function getMoveRows(initialFen: string, moves: ReplayableMove[]): MoveRow[] {
  const rows: MoveRow[] = [];
  for (const move of replay(initialFen, moves).history({ verbose: true })) {
    const number = Number(move.before.split(" ")[5]);
    if (move.color === "w") {
      rows.push({ number, white: move.san, black: null });
    } else if (rows.at(-1)?.number === number) {
      rows[rows.length - 1].black = move.san;
    } else {
      rows.push({ number, white: null, black: move.san });
    }
  }
  return rows;
}

/** Posizioni da scorrere a partita finita: quella iniziale e una dopo ogni mossa. */
export function getReviewPositions(initialFen: string, moves: ReplayableMove[]): ReviewPosition[] {
  return [
    { fen: initialFen, isCheck: new Chess(initialFen).isCheck() },
    ...replay(initialFen, moves).history({ verbose: true }).map((move) => ({
      fen: move.after,
      isCheck: /[+#]$/.test(move.san),
      number: Number(move.before.split(" ")[5]),
      color: move.color,
      san: move.san,
      from: move.from,
      to: move.to,
    })),
  ];
}

export function getPgn(
  initialFen: string,
  moves: ReplayableMove[],
  headers: { white?: string; black?: string; date?: Date; result?: GameOutcome["result"] | null } = {},
): string {
  const chess = replay(initialFen, moves);
  const date = headers.date ?? new Date();
  chess.setHeader("Event", "BoardVerse");
  chess.setHeader("Site", "BoardVerse");
  chess.setHeader("Date", [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("."));
  chess.setHeader("White", headers.white || "?");
  chess.setHeader("Black", headers.black || "?");
  if (headers.result) {
    chess.setHeader("Result", { white: "1-0", black: "0-1", draw: "1/2-1/2" }[headers.result]);
  }
  return chess.pgn();
}

/** Esito deciso dalla posizione: matto, stallo, ripetizione, materiale, 50 mosse. */
export function getPositionOutcome(
  initialFen: string,
  moves: ReplayableMove[],
): GameOutcome | null {
  let position;
  try {
    position = replayStoredMoves(initialFen, moves);
  } catch {
    return null;
  }
  if (position.isCheckmate) {
    return { result: position.turn === "w" ? "black" : "white", reason: "checkmate" };
  }
  return position.drawReason ? { result: "draw", reason: position.drawReason } : null;
}

export function getOnlineOutcome(
  game: Pick<GameSummary, "status" | "result" | "end_reason">,
  moves: ReplayableMove[],
): GameOutcome | null {
  const fromPosition = getPositionOutcome(STANDARD_START_FEN, moves);
  if (game.status !== "complete" || !game.result) return fromPosition;
  if (game.end_reason) return { result: game.result, reason: game.end_reason };
  // Partite chiuse prima che il database salvasse il motivo.
  if (fromPosition?.result === game.result) return fromPosition;
  return { result: game.result, reason: game.result === "draw" ? "agreement" : "timeout" };
}

/**
 * Tempo rimasto ai due giocatori, ricavato dagli orari delle mosse salvate:
 * ricaricare la pagina non restituisce tempo. L'orologio parte dopo la prima
 * mossa del Bianco. Con `endedAt` la partita è finita e i tempi restano fermi.
 */
export function getClocks(
  initialSeconds: number,
  moves: TimedMove[],
  endedAt?: string | null,
): GameClocks {
  const turn = moves.length % 2 === 0 ? "w" : "b";
  const spent = { w: 0, b: 0 };
  let previous: number | null = null;
  for (const [index, move] of moves.entries()) {
    const playedAt = move.created_at ? Date.parse(move.created_at) : Number.NaN;
    if (Number.isNaN(playedAt)) continue;
    if (previous !== null) {
      spent[index % 2 === 0 ? "w" : "b"] += Math.max(0, playedAt - previous);
    }
    previous = playedAt;
  }
  if (endedAt && previous !== null) {
    spent[turn] += Math.max(0, Date.parse(endedAt) - previous);
    previous = null;
  }
  return {
    white: Math.max(0, initialSeconds - Math.floor(spent.w / 1000)),
    black: Math.max(0, initialSeconds - Math.floor(spent.b / 1000)),
    turn,
    runningSince: previous,
  };
}

/** Unisce le mosse già note con quelle arrivate da un'altra fonte, senza doppioni. */
export function mergeMoves<T extends { id?: number; ply?: number }>(current: T[], incoming: T[]): T[] {
  const byKey = new Map<string, T>();
  for (const move of [...current, ...incoming]) {
    byKey.set(move.ply !== undefined ? `ply-${move.ply}` : `id-${move.id}`, move);
  }
  if (byKey.size === current.length) return current;
  return [...byKey.values()].sort((left, right) => (left.ply ?? 0) - (right.ply ?? 0));
}
