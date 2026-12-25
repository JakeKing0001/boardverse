import { ChevronFirst, ChevronLast, ChevronLeft, ChevronRight } from 'lucide-react';
import { useEffect } from 'react';
import { localizeSan } from '../../lib/formatText';
import type { ReviewPosition } from '../../lib/gameRecord';
import { usePieceContext } from './PieceContext';

interface ReviewControlsProps {
  positions: ReviewPosition[];
  /** Mosse già giocate nella posizione mostrata: 0 è quella iniziale. */
  ply: number;
  onChange: (ply: number) => void;
}

/** Scorre una partita finita, con i pulsanti o con le frecce della tastiera. */
export default function ReviewControls({ positions, ply, onChange }: ReviewControlsProps) {
  const { t } = usePieceContext();
  const last = positions.length - 1;
  const shown = positions[ply];

  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      const target = event.target as HTMLElement | null;
      if (target?.closest('input, textarea, select') || document.querySelector('[role="dialog"]')) return;
      const next = event.key === 'ArrowLeft' ? ply - 1 : ply + 1;
      if (next >= 0 && next <= last) onChange(next);
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [last, onChange, ply]);

  const renderButton = (label: string, Icon: typeof ChevronLeft, target: number) => (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={target < 0 || target > last || target === ply}
      onClick={() => onChange(target)}
      className="bv-button-ghost !px-0"
    >
      <Icon aria-hidden="true" className="h-5 w-5" />
    </button>
  );

  return (
    <section aria-label={t.reviewMoves} className="board-review bv-glass rounded-xl p-2">
      <p role="status" className="mb-1.5 text-center text-base font-semibold tabular-nums">
        {shown?.san
          ? `${shown.number}${shown.color === 'w' ? '.' : '…'} ${localizeSan(shown.san, t.sanPieces)}`
          : t.reviewStart}
      </p>
      <div className="board-review-buttons">
        {renderButton(t.reviewFirst, ChevronFirst, 0)}
        {renderButton(t.reviewPrevious, ChevronLeft, ply - 1)}
        {renderButton(t.reviewNext, ChevronRight, ply + 1)}
        {renderButton(t.reviewLast, ChevronLast, last)}
      </div>
    </section>
  );
}
