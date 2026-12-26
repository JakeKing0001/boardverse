import React from 'react';
import { usePieceContext } from './PieceContext';
import PieceScene from './PieceScene';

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
          {promotionPieces.map((piece, index) => (
            <button
              key={piece}
              type="button"
              onClick={() => onPromotionComplete(piece)}
              className="promotion-choice"
            >
              <PieceScene
                squares={[{ piece: isWhite ? piece.toUpperCase() : piece, tone: index % 3 === 0 ? 'light' : 'dark' }]}
                className="w-full"
              />
              <span className="py-2 text-base font-bold first-letter:uppercase">{t[`piece_${piece}`]}</span>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
};

export default PromotionModal;
