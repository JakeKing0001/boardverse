import { pieceImageUrl } from '../../lib/pieceImages';
import { PIECE_SHADOWS, type PieceLetter } from '../../lib/pieceShadows';

export type TileTone = 'gold' | 'green' | 'light' | 'dark' | 'ink';

export interface SceneSquare {
  /** Notazione FEN: maiuscolo bianco, minuscolo nero. */
  piece?: string;
  tone: TileTone;
  /** Pezzo coricato sulla casa, come il re di chi ha perso. */
  isFallen?: boolean;
}

interface PieceSceneProps {
  squares: SceneSquare[];
  className?: string;
  /** Descrizione per i lettori di schermo; senza, il disegno è solo decorativo. */
  label?: string;
}

/** Una fila di case con i loro pezzi e l'ombra lunga del logo, che passa da una casa all'altra. */
export default function PieceScene({ squares, className = '', label }: PieceSceneProps) {
  const a11y = label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true };
  return (
    <svg viewBox={`0 0 ${squares.length * 100} 100`} className={`piece-scene ${className}`} {...a11y}>
      {squares.map(({ tone }, index) => (
        <rect key={index} x={index * 100} width="100" height="100" className={`tone-${tone}`} />
      ))}
      {squares.map(({ piece, isFallen }, index) => piece && (
        <g key={index} transform={`translate(${index * 100 + 13} 12) scale(0.74)`}>
          {!isFallen && <path d={PIECE_SHADOWS[piece.toLowerCase() as PieceLetter]} className="piece-shadow" />}
          <image href={pieceImageUrl(piece)} width="100" height="100" transform={isFallen ? 'rotate(-90 50 50) translate(-12 0)' : undefined} />
        </g>
      ))}
    </svg>
  );
}
