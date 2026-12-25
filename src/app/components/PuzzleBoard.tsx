import type { Chess, Color, Square } from "chess.js";
import { pieceImageUrl } from "../../lib/pieceImages";
import { usePieceContext } from "./PieceContext";

const FILES = ["a", "b", "c", "d", "e", "f", "g", "h"] as const;

interface PuzzleBoardProps {
  position: Chess;
  /** Colore dei pezzi che si possono scegliere, nullo quando la scacchiera è ferma. */
  playable: Color | null;
  selected: Square | null;
  targets: Set<string>;
  lastMove: { from: Square; to: Square } | null;
  onSquare: (square: Square) => void;
}

/** Scacchiera piccola fatta di pulsanti, per i problemi: si muove scegliendo il pezzo e poi la casa. */
export default function PuzzleBoard({ position, playable, selected, targets, lastMove, onSquare }: PuzzleBoardProps) {
  const { t } = usePieceContext();

  return (
    <div className="puzzle-board">
      {position.board().flatMap((row, rowIndex) => row.map((cell, columnIndex) => {
        const square = `${FILES[columnIndex]}${8 - rowIndex}` as Square;
        const isTarget = targets.has(square);
        const isActionable = playable !== null && (isTarget || cell?.color === playable);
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
        ].filter(Boolean).join(" ");

        return (
          <button
            key={square}
            type="button"
            data-square={square}
            tabIndex={isActionable ? 0 : -1}
            aria-label={`${square}${pieceName}`}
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
          </button>
        );
      }))}
    </div>
  );
}
