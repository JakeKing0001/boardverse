const PIECE_SET_URL = 'https://www.chess.com/chess-themes/pieces/neo/150';

/** URL dell'immagine di un pezzo in notazione FEN: maiuscolo bianco, minuscolo nero. */
export function pieceImageUrl(piece: string): string {
    const color = piece === piece.toUpperCase() ? 'w' : 'b';
    return `${PIECE_SET_URL}/${color}${piece.toLowerCase()}.png`;
}
