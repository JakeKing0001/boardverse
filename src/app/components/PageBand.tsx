import type { ReactNode } from 'react';
import { pieceImageUrl } from '../../lib/pieceImages';
import { PIECE_SHADOWS, type PieceLetter } from '../../lib/pieceShadows';

interface PageBandProps {
  title: ReactNode;
  lead?: ReactNode;
  /** Il pezzo della pagina, in notazione FEN. */
  piece?: string;
  /** Al posto del pezzo: la foto di un profilo. */
  art?: ReactNode;
  /** Larghezza del contenuto sotto la testata, così i margini coincidono. */
  width?: string;
  children?: ReactNode;
}

/** Testata delle pagine: una traversa della scacchiera, con il pezzo della pagina sulla casa gialla. */
export default function PageBand({ title, lead, piece, art, width = 'max-w-3xl', children }: PageBandProps) {
  return (
    <header className="page-band on-band">
      <div className="page-band-art">
        <svg viewBox="0 0 100 100" aria-hidden="true">
          {[-400, -200, 200, 400, 600].map((x) => <rect key={x} x={x} width="100.5" height="100" className="page-band-square" />)}
          <rect width="100" height="100" className="tone-gold" />
          {piece && (
            <g transform="translate(11 9) scale(0.8)">
              <path d={PIECE_SHADOWS[piece.toLowerCase() as PieceLetter]} className="piece-shadow" />
              <image href={pieceImageUrl(piece)} width="100" height="100" />
            </g>
          )}
        </svg>
        {art}
      </div>
      <div className={`bv-shell ${width}`}>
        <h1 className="bv-page-title page-band-title">{title}</h1>
        {lead && <p className="bv-lead page-band-lead">{lead}</p>}
        {children}
      </div>
    </header>
  );
}
