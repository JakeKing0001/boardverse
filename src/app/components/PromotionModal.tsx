import React from 'react';
import { pieceImageUrl } from '../../lib/pieceImages';
import { usePieceContext } from './PieceContext';

interface PromotionModalProps {
  onPromotionComplete: (piece: string) => void;
  isWhite: boolean;
}

const promotionPieces = ['q', 'r', 'b', 'n'] as const;

const PromotionModal: React.FC<PromotionModalProps> = ({ onPromotionComplete, isWhite }) => {
  const { t } = usePieceContext();

  return (
    <div
      className="bv-modal-backdrop fixed inset-0 z-[1000] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="promotion-title"
    >
      <section className="bv-glass-strong w-full max-w-sm rounded-2xl p-5 text-[var(--bv-text)] shadow-2xl sm:p-6">
        <h2 id="promotion-title" className="text-2xl font-bold">{t.promotionTitle}</h2>

        <div className="mt-5 grid grid-cols-2 gap-3">
          {promotionPieces.map((piece) => (
            <button
              key={piece}
              type="button"
              onClick={() => onPromotionComplete(piece)}
              className="flex min-h-28 flex-col items-center justify-center gap-2 rounded-2xl border border-[var(--bv-line)] bg-[var(--bv-surface-muted)] transition-colors hover:border-[var(--bv-primary)]"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={pieceImageUrl(isWhite ? piece.toUpperCase() : piece)}
                alt=""
                width={62}
                height={62}
                className="h-14 w-14 object-contain"
              />
              <span className="text-base font-bold first-letter:uppercase">{t[`piece_${piece}`]}</span>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
};

export default PromotionModal;
