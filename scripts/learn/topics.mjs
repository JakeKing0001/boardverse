import { Chess } from 'chess.js';

const has = (...themes) => (puzzle) => themes.some((theme) => puzzle.T.includes(theme));
const moves = (piece) => (puzzle) => puzzle.p === piece && !puzzle.mate && !puzzle.fork;
const mateBy = (piece) => (puzzle) => puzzle.mate && puzzle.lp === piece;
const forkBy = (piece) => (puzzle) => puzzle.fork?.[0] === piece;
const TACTICS = ['fork', 'pin', 'skewer', 'discoveredAttack', 'deflection', 'attraction', 'sacrifice', 'interference', 'clearance', 'intermezzo', 'capturingDefender', 'xRayAttack'];

/** Chi risolve ha un pezzo che non può muoversi senza scoprire il proprio re. */
function hasPinnedPiece({ f, m, c }) {
  const chess = new Chess(f);
  chess.move({ from: m.slice(0, 2), to: m.slice(2, 4), promotion: m[4]?.trim() || undefined });
  if (chess.isCheck()) return false;
  const king = chess.board().flat().find((piece) => piece?.type === 'k' && piece.color === c).square;
  const enemy = c === 'w' ? 'b' : 'w';
  return chess.board().flat().some((piece) => {
    if (piece?.color !== c || piece.type === 'k' || piece.type === 'p') return false;
    chess.remove(piece.square);
    const isPinned = chess.attackers(king, enemy).length > 0;
    chess.put(piece, piece.square);
    return isPinned;
  });
}

/** Per ogni argomento: quali problemi lo allenano e che partita lo chiude. */
export const TOPICS = {
  values: { pick: (p) => !p.mate && 'qr'.includes(p.x || '-') && p.g >= 3, match: 'keep' },
  hanging: { pick: has('hangingPiece'), match: 'keep' },
  forkN: { pick: forkBy('n'), match: 'keep' },
  forkP: { pick: forkBy('p'), match: 'keep' },
  forkQ: { pick: forkBy('q'), match: 'keep' },
  openPrinciples: { pick: (p) => has('opening')(p) && !p.mate && p.g > 0, match: 'opening' },
  development: { pick: (p) => has('opening')(p) && 'nb'.includes(p.p), match: 'opening' },
  traps: { pick: (p) => has('opening')(p) && p.mate, match: 'opening' },
  backRank: { pick: has('backRankMate'), match: 'mate' },
  pin: { pick: has('pin'), match: 'keep' },
  pinBreak: { pick: (p) => !p.mate && hasPinnedPiece(p), match: 'keep' },
  skewer: { pick: has('skewer'), match: 'keep' },
  discovered: { pick: has('discoveredAttack'), match: 'keep' },
  discCheck: { pick: has('discoveredCheck'), match: 'keep' },
  doubleCheck: { pick: has('doubleCheck'), match: 'keep' },
  promotion: { pick: (p) => p.promo, match: 'promote' },
  passedPawn: { pick: (p) => has('advancedPawn')(p) && !p.mate, match: 'promote' },
  exchanges: { pick: (p) => !p.mate && p.x && p.n > 1 && p.g > 0 && p.g < 4 && !p.fork, match: 'keep' },
  trade: { pick: (p) => has('endgame')(p) && !p.mate && p.x === p.p && p.g > 0, match: 'keep' },
  kingSafety: { pick: has('exposedKing', 'attackingF2F7'), match: 'keep' },
  castledKing: { pick: (p) => has('kingsideAttack')(p) && p.n > 1, match: 'mate' },
  sacrifice: { pick: has('sacrifice'), match: 'keep' },
  battery: { pick: (p) => p.battery, match: 'keep' },
  defense: { pick: has('defensiveMove'), match: 'keep' },
  backward: { pick: (p) => p.back, match: 'keep' },
  active: { pick: (p) => !p.x && !p.chk && !p.mate && 'nbrq'.includes(p.p) && !p.fork, match: 'keep' },
  forcing: { pick: (p) => p.chk && p.n > 1 && !p.mate, match: 'keep' },
  capDefender: { pick: has('capturingDefender'), match: 'keep' },
  trapped: { pick: has('trappedPiece'), match: 'keep' },
  deflection: { pick: has('deflection'), match: 'keep' },
  attraction: { pick: has('attraction'), match: 'keep' },
  interference: { pick: has('interference'), match: 'keep' },
  clearance: { pick: has('clearance'), match: 'keep' },
  intermezzo: { pick: has('intermezzo'), match: 'keep' },
  xray: { pick: has('xRayAttack'), match: 'keep' },
  quiet: { pick: has('quietMove'), match: 'keep' },
  combination: { pick: (p) => p.n > 2 && !p.mate && TACTICS.filter((theme) => p.T.includes(theme)).length > 1, match: 'keep' },
  advantage: { pick: (p) => !p.mate && p.n > 2 && has('advantage')(p), match: 'mate' },
  comeback: { pick: (p) => p.lead - p.g < -2, match: 'keep' },
  openFile: { pick: (p) => p.open && !p.mate, match: 'keep' },
  seventh: { pick: (p) => p.seventh, match: 'keep' },
  bishopPower: { pick: moves('b'), match: 'keep' },
  knightPower: { pick: moves('n'), match: 'keep' },
  rookPower: { pick: moves('r'), match: 'keep' },
  queenPower: { pick: moves('q'), match: 'keep' },
  pawnPower: { pick: (p) => moves('p')(p) && !p.T.includes('endgame'), match: 'keep' },
  kingActive: { pick: (p) => p.p === 'k' && has('endgame')(p) && !p.T.includes('pawnEndgame'), match: 'keep' },
  mateQ: { pick: (p) => mateBy('q')(p) && !p.T.includes('backRankMate'), match: 'mate' },
  mateR: { pick: (p) => mateBy('r')(p) && !p.T.includes('backRankMate'), match: 'mate' },
  mateB: { pick: mateBy('b'), match: 'mate' },
  mateN: { pick: (p) => mateBy('n')(p) && !p.T.includes('smotheredMate'), match: 'mate' },
  mateRN: { pick: has('anastasiaMate', 'arabianMate', 'hookMate', 'vukovicMate'), match: 'mate' },
  mateBR: { pick: has('operaMate', 'pillsburysMate', 'morphysMate'), match: 'mate' },
  mateBB: { pick: has('doubleBishopMate', 'bodenMate', 'balestraMate'), match: 'mate' },
  smothered: { pick: has('smotheredMate'), match: 'mate' },
  nets: { pick: (p) => p.mate && p.n > 1 && has('exposedKing', 'quietMove', 'queensideAttack')(p), match: 'mate' },
  mateIn2: { pick: has('mateIn2'), match: 'mate' },
  mateIn3: { pick: has('mateIn3'), match: 'mate' },
  mateIn4: { pick: has('mateIn4'), match: 'mate' },
  basicMates: { pick: (p) => p.mate && has('endgame')(p) && p.size < 13 && p.n > 1, match: 'mate' },
  pawnRace: { pick: has('pawnEndgame'), match: 'promote' },
  opposition: { pick: (p) => has('pawnEndgame')(p) && p.p === 'k', match: 'promote' },
  rookEnding: { pick: has('rookEndgame'), match: 'promote' },
  queenEnding: { pick: has('queenEndgame'), match: 'promote' },
  bishopEnding: { pick: has('bishopEndgame'), match: 'promote' },
  knightEnding: { pick: has('knightEndgame'), match: 'promote' },
  queenRookEnding: { pick: has('queenRookEndgame'), match: 'mate' },
  zugzwang: { pick: has('zugzwang'), match: 'promote' },
  mix: { pick: () => true, match: 'game' },
};
