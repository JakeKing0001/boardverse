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
  /** A partita finita: mossa mostrata sulla scacchiera e scelta di un'altra. */
  ply?: number;
  onSelect?: (ply: number) => void;
}

/** Mosse giocate, con le lettere dei pezzi nella lingua scelta, e copia del PGN. */
export default function MoveList({ initialFen, moves, white, black, playedOn, result, ply, onSelect }: MoveListProps) {
  const { t } = usePieceContext();
  const rows = useMemo(() => getMoveRows(initialFen, moves), [initialFen, moves]);
  const listRef = useRef<HTMLOListElement>(null);

  useEffect(() => {
    const list = listRef.current;
    if (!list) return;
    const current = list.querySelector<HTMLElement>('[aria-current]');
    if (!current) {
      list.scrollTop = ply === 0 ? 0 : list.scrollHeight;
      return;
    }
    // Scorre solo l'elenco: la pagina resta ferma sulla scacchiera.
    const listBox = list.getBoundingClientRect();
    const box = current.getBoundingClientRect();
    if (box.top < listBox.top) list.scrollTop -= listBox.top - box.top;
    else if (box.bottom > listBox.bottom) list.scrollTop += box.bottom - listBox.bottom;
  }, [ply, rows]);

  // Se comincia il Nero, la prima riga non ha la mossa del Bianco.
  const offset = rows[0]?.white === null ? 0 : 1;
  const renderMove = (san: string | null, movePly: number, placeholder: string) => {
    if (!san) return <span className="font-semibold">{placeholder}</span>;
    const text = localizeSan(san, t.sanPieces);
    if (!onSelect) return <span className="font-semibold">{text}</span>;
    const isCurrent = movePly === ply;
    return (
      <button
        type="button"
        aria-current={isCurrent ? 'step' : undefined}
        onClick={() => onSelect(movePly)}
        className={`min-h-9 rounded px-1.5 text-left font-semibold ${isCurrent ? 'bg-[var(--bv-primary)] text-[var(--bv-on-primary)]' : 'hover:underline'}`}
      >
        {text}
      </button>
    );
  };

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
            <li key={index} className="grid grid-cols-[2.25rem_1fr_1fr] items-center gap-1 rounded px-1 py-0.5 odd:bg-[var(--bv-surface-muted)]">
              <span className="text-[var(--bv-muted)]">{row.number}.</span>
              {renderMove(row.white, index * 2 + offset, '…')}
              {renderMove(row.black, index * 2 + offset + 1, '')}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
