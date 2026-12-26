import type { Chess, Color, Square } from "chess.js";
import { pieceImageUrl } from "../../lib/pieceImages";
import { usePieceContext } from "./PieceContext";

const FILES = ["a", "b", "c", "d", "e", "f", "g", "h"] as const;

/** Segno su una casa: `label` lo descrive a chi usa un lettore di schermo. */
export interface SquareMark {
  kind: "star" | "focus" | "hint" | "found" | "star is-hint";
  label?: string;
}

interface PuzzleBoardProps {
  position: Chess;
  /** Colore dei pezzi che si possono scegliere, nullo quando la scacchiera è ferma. */
  playable: Color | null;
  selected: Square | null;
  targets: Set<string>;
  lastMove: { from: Square; to: Square } | null;
  onSquare: (square: Square) => void;
  /** Il Nero sta in basso. */
  isFlipped?: boolean;
  marks?: Partial<Record<Square, SquareMark>>;
  /** Mostra lettere e numeri sui bordi. */
  hasCoordinates?: boolean;
  /** Si può toccare qualsiasi casa, non solo i pezzi. */
  isTapping?: boolean;
}

/** Scacchiera piccola fatta di pulsanti, per i problemi: si muove scegliendo il pezzo e poi la casa. */
export default function PuzzleBoard({
  position, playable, selected, targets, lastMove, onSquare, isFlipped = false, marks = {}, hasCoordinates = false, isTapping = false,
}: PuzzleBoardProps) {
  const { t } = usePieceContext();
  const order = [0, 1, 2, 3, 4, 5, 6, 7];
  if (isFlipped) order.reverse();
  const board = position.board();

  return (
    <div className="puzzle-board">
      {order.flatMap((rowIndex, line) => order.map((columnIndex, place) => {
        const cell = board[rowIndex][columnIndex];
        const square = `${FILES[columnIndex]}${8 - rowIndex}` as Square;
        const mark = marks[square];
        const isTarget = targets.has(square);
        const isActionable = isTapping || (playable !== null && (isTarget || cell?.color === playable));
        const pieceName = cell
          ? `, ${t[`piece_${cell.type}`]} (${cell.color === "w" ? t.white : t.black})`
          : "";
        const className = [
          "puzzle-square",
          (rowIndex + columnIndex) % 2 === 1 && "is-dark",
          isActionable && "is-actionable",
          isTarget && "is-target",
          isTarget && cell && "is-occupied",
          selected === square && "is-selected",
          (lastMove?.from === square || lastMove?.to === square) && "is-last-move",
          mark && `is-${mark.kind}`,
        ].filter(Boolean).join(" ");

        return (
          <button
            key={square}
            type="button"
            data-square={square}
            tabIndex={isActionable ? 0 : -1}
            aria-label={`${square}${pieceName}${mark?.label ? `, ${mark.label}` : ""}`}
            aria-pressed={selected === square}
            className={className}
            onClick={() => onSquare(square)}
          >
            {cell && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={pieceImageUrl(cell.color === "w" ? cell.type.toUpperCase() : cell.type)}
                alt=""
                draggable={false}
              />
            )}
            {hasCoordinates && place === 0 && <span aria-hidden="true" className="puzzle-rank">{square[1]}</span>}
            {hasCoordinates && line === 7 && <span aria-hidden="true" className="puzzle-file">{square[0]}</span>}
          </button>
        );
      }))}
    </div>
  );
}
