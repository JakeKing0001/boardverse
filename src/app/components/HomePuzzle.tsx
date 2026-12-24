"use client";

import { Chess, type Square } from "chess.js";
import { RotateCcw } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { formatText } from "../../lib/formatText";
import { pieceImageUrl } from "../../lib/pieceImages";
import { usePieceContext } from "./PieceContext";

// Prima sfida del catalogo: matto in 1, un'unica soluzione (Dxh8#).
const PUZZLE_FEN = "rnb1k2r/1p1ppp2/p1p2Q2/7p/4nb1p/3PPN2/PPP3PR/RNB1KB2 w Qkq - 2 13";
const FILES = ["a", "b", "c", "d", "e", "f", "g", "h"] as const;
const WRONG_MOVE_DELAY_MS = 900;

type Status = "idle" | "wrong" | "solved";

/** Traduce le lettere dei pezzi della notazione inglese (KQRBN) in quelle della lingua scelta. */
function localizeSan(san: string, letters: string) {
  return san.replace(/[KQRBN]/g, (letter) => letters["KQRBN".indexOf(letter)] ?? letter);
}

export default function HomePuzzle() {
  const { t } = usePieceContext();
  const [fen, setFen] = useState(PUZZLE_FEN);
  const [selected, setSelected] = useState<Square | null>(null);
  const [lastMove, setLastMove] = useState<{ from: Square; to: Square; san: string } | null>(null);
  const [status, setStatus] = useState<Status>("idle");

  const position = useMemo(() => new Chess(fen), [fen]);
  const waiting = fen !== PUZZLE_FEN;
  const targets = useMemo(
    () => new Set<string>(
      selected ? position.moves({ square: selected, verbose: true }).map((move) => move.to) : [],
    ),
    [position, selected],
  );

  const reset = () => {
    setFen(PUZZLE_FEN);
    setSelected(null);
    setLastMove(null);
    setStatus("idle");
  };

  useEffect(() => {
    if (status !== "wrong" || fen === PUZZLE_FEN) return;
    const timeout = window.setTimeout(() => {
      setFen(PUZZLE_FEN);
      setSelected(null);
    }, WRONG_MOVE_DELAY_MS);
    return () => window.clearTimeout(timeout);
  }, [fen, status]);

  const handleSquare = (square: Square) => {
    if (waiting) return;

    if (selected && targets.has(square)) {
      const next = new Chess(fen);
      const move = next.move({ from: selected, to: square, promotion: "q" });
      setLastMove({ from: move.from, to: move.to, san: move.san });
      setSelected(null);
      setFen(next.fen());
      setStatus(next.isCheckmate() ? "solved" : "wrong");
      return;
    }

    setSelected(position.get(square)?.color === "w" && square !== selected ? square : null);
  };

  const san = lastMove ? localizeSan(lastMove.san, t.sanPieces) : "";
  const message = status === "solved"
    ? formatText(t.homePuzzleSolved, { move: san })
    : status === "wrong"
      ? formatText(t.homePuzzleWrong, { move: san })
      : t.homePuzzleHint;

  return (
    <section aria-labelledby="home-puzzle-title" className="mx-auto w-full max-w-[30rem]">
      <h2 id="home-puzzle-title" className="mb-3 text-lg font-bold">
        {t.homePuzzleTitle}
      </h2>

      <div className="puzzle-board">
        {position.board().flatMap((row, rowIndex) => row.map((cell, columnIndex) => {
          const square = `${FILES[columnIndex]}${8 - rowIndex}` as Square;
          const isTarget = targets.has(square);
          const isActionable = !waiting && (isTarget || cell?.color === "w");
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
            waiting && (lastMove?.from === square || lastMove?.to === square) && "is-last-move",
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
              onClick={() => handleSquare(square)}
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

      <div className="mt-3 flex min-h-12 flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <p
          role="status"
          className={`text-base ${status === "solved" ? "font-bold text-[var(--bv-primary)]" : "text-[var(--bv-muted)]"}`}
        >
          {message}
        </p>
        {status === "solved" && (
          <div className="flex items-center gap-4 text-base font-bold">
            <button type="button" onClick={reset} className="inline-flex items-center gap-1.5 py-2">
              <RotateCcw aria-hidden="true" className="h-4 w-4" />
              {t.homePuzzleReset}
            </button>
            <Link href="/challenge" className="py-2 underline underline-offset-4">
              {t.homePuzzleMore}
            </Link>
          </div>
        )}
      </div>
    </section>
  );
}
