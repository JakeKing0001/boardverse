/** Disegno di un pezzo in notazione FEN: maiuscolo bianco, minuscolo nero. */
export function pieceImageUrl(piece: string): string {
    const color = piece === piece.toUpperCase() ? 'w' : 'b';
    return `/pieces/${color}${piece.toLowerCase()}.svg`;
}
