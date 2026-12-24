import { Copy } from 'lucide-react';
import { useEffect, useMemo, useRef } from 'react';
import toast from 'react-hot-toast';
import type { ReplayableMove } from '../../lib/chessState';
import { localizeSan } from '../../lib/formatText';
import { getMoveRows, getPgn, type GameOutcome } from '../../lib/gameRecord';
import { usePieceContext } from './PieceContext';

interface MoveListProps {
  initialFen: string;
  moves: ReplayableMove[];
  white?: string;
  black?: string;
  playedOn?: string;
  result?: GameOutcome['result'] | null;
}

/** Mosse giocate, con le lettere dei pezzi nella lingua scelta, e copia del PGN. */
export default function MoveList({ initialFen, moves, white, black, playedOn, result }: MoveListProps) {
  const { t } = usePieceContext();
  const rows = useMemo(() => getMoveRows(initialFen, moves), [initialFen, moves]);
  const listRef = useRef<HTMLOListElement>(null);

  useEffect(() => {
    if (listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight;
  }, [rows]);

  const copyPgn = async () => {
    try {
      await navigator.clipboard.writeText(getPgn(initialFen, moves, {
        white,
        black,
        result,
        date: playedOn ? new Date(playedOn) : undefined,
      }));
      toast.success(t.pgnCopied);
    } catch {
      toast.error(t.copyError);
    }
  };

  return (
    <section aria-labelledby="move-list-title" className="bv-glass w-full rounded-xl p-3">
      <div className="flex items-center justify-between gap-3">
        <h2 id="move-list-title" className="text-base font-bold">{t.moves}</h2>
        <button
          type="button"
          onClick={copyPgn}
          disabled={moves.length === 0}
          className="inline-flex min-h-9 items-center gap-1.5 rounded-md px-2 text-sm font-semibold text-[var(--bv-primary)] hover:underline disabled:cursor-not-allowed disabled:text-[var(--bv-muted)] disabled:no-underline"
        >
          <Copy aria-hidden="true" className="h-4 w-4" />
          {t.copyPgn}
        </button>
      </div>
      {rows.length === 0 ? (
        <p className="mt-1 text-sm text-[var(--bv-muted)]">{t.noMovesYet}</p>
      ) : (
        <ol
          ref={listRef}
          tabIndex={0}
          aria-labelledby="move-list-title"
          className="mt-2 max-h-40 overflow-y-auto text-base tabular-nums xl:max-h-72"
        >
          {rows.map((row, index) => (
            <li key={index} className="grid grid-cols-[2.25rem_1fr_1fr] gap-1 rounded px-1 py-0.5 odd:bg-[var(--bv-surface-muted)]">
              <span className="text-[var(--bv-muted)]">{row.number}.</span>
              <span className="font-semibold">{row.white ? localizeSan(row.white, t.sanPieces) : '…'}</span>
              <span className="font-semibold">{row.black ? localizeSan(row.black, t.sanPieces) : ''}</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
