import { pieceImageUrl } from '../../lib/pieceImages';

/** Scacchiera in miniatura ferma: è un'anteprima, la posizione si gioca aprendo la pagina. */
export default function MiniBoard({ fen, className = '' }: { fen: string; className?: string }) {
  const pieces = fen.split(' ')[0].split('/').flatMap((row, rank) => {
    let file = 0;
    return [...row].flatMap((symbol) => {
      if (/\d/.test(symbol)) {
        file += Number(symbol);
        return [];
      }
      file += 1;
      return [{ symbol, rank, file: file - 1 }];
    });
  });

  return (
    <span aria-hidden="true" className={`mini-board ${className}`}>
      {pieces.map(({ symbol, rank, file }) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={`${file}${rank}`}
          src={pieceImageUrl(symbol)}
          alt=""
          draggable={false}
          style={{ left: `${file * 12.5}%`, top: `${rank * 12.5}%` }}
        />
      ))}
    </span>
  );
}
