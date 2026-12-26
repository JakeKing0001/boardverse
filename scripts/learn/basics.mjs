/** Esercizi della prima sezione: posizioni create a caso e tenute solo se le regole degli scacchi danno una risposta chiara. */
import { Chess } from 'chess.js';

const VALUES = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
const SQUARES = Array.from({ length: 64 }, (_, i) => 'abcdefgh'[i % 8] + (Math.floor(i / 8) + 1));

export function seededRandom(seed) {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const uci = (move) => `${move.from}${move.to}${move.promotion ?? ''}`;
const useful = (move) => !move.promotion || move.promotion === 'q';

/** Punti che chi muove può guadagnare continuando a catturare. */
export function captureGain(chess, depth = 5) {
  if (depth === 0) return 0;
  let best = 0;
  for (const move of chess.moves({ verbose: true })) {
    if (!move.captured && !move.promotion) continue;
    chess.move(move);
    const gain = (VALUES[move.captured] ?? 0) + (move.promotion ? VALUES[move.promotion] - 1 : 0) - captureGain(chess, depth - 1);
    chess.undo();
    if (gain > best) best = gain;
  }
  return best;
}

/** Punti di una mossa dopo la risposta migliore dell'avversario. */
function netGain(chess, move) {
  chess.move(move);
  const isMate = chess.isCheckmate();
  const net = (VALUES[move.captured] ?? 0) + (move.promotion ? VALUES[move.promotion] - 1 : 0) - captureGain(chess);
  chess.undo();
  return isMate ? 100 : net;
}

/** `puzzles` sono i problemi facili, `openings` quelli da cui prendere le posizioni per l'arrocco. */
export function createBasics(random, puzzles, openings) {
  const pick = (items) => items[Math.floor(random() * items.length)];
  const shuffle = (items) => items.map((item) => [random(), item]).sort((a, b) => a[0] - b[0]).map(([, item]) => item);
  const used = new Set();

  /** Riprova finché una posizione soddisfa le condizioni, senza ripetere quelle già usate. */
  const until = (create) => {
    for (let attempt = 0; attempt < 60000; attempt += 1) {
      const exercise = create();
      if (!exercise || used.has(exercise.f + exercise.ask)) continue;
      used.add(exercise.f + exercise.ask);
      return exercise;
    }
    throw new Error('nessuna posizione trovata');
  };

  const place = (pieces, turn = 'w') => {
    const chess = new Chess('8/8/8/8/8/8/8/8 w - - 0 1', { skipValidation: true });
    const free = shuffle(SQUARES);
    const squares = [];
    for (const [type, color] of pieces) {
      const index = free.findIndex((square) => type !== 'p' || (square[1] > '1' && square[1] < '8'));
      const [square] = free.splice(index, 1);
      chess.put({ type, color }, square);
      squares.push(square);
    }
    return { fen: `${chess.fen().split(' ')[0]} ${turn} - - 0 1`, squares };
  };

  /** Posizione legale con i due re e pezzi a caso. */
  const legalPosition = (white, black) => {
    const { fen, squares } = place([['k', 'w'], ['k', 'b'], ...white.map((type) => [type, 'w']), ...black.map((type) => [type, 'b'])]);
    try {
      const chess = new Chess(fen);
      if (chess.isAttacked(squares[1], 'w')) return null;
      return { fen, chess, king: squares[0], white: squares.slice(2, 2 + white.length), black: squares.slice(2 + white.length) };
    } catch {
      return null;
    }
  };
  const someOf = (types, min, max) => Array.from({ length: min + Math.floor(random() * (max - min + 1)) }, () => pick(types));

  /** Percorso più corto che tocca tutte le case, o nullo. */
  const shortestTour = (piece, fen, goals, avoid, limit) => {
    const forbidden = (current) => {
      if (!avoid) return new Set();
      const chess = new Chess(current, { skipValidation: true });
      const own = chess.board().flat().find((piece) => piece?.color === 'w' && piece.type !== 'p');
      if (own) chess.remove(own.square);
      return new Set(SQUARES.filter((square) => chess.isAttacked(square, 'b')));
    };
    let frontier = [{ fen, reached: '' }];
    const visited = new Set([`${fen.split(' ')[0]}|`]);
    for (let depth = 1; depth <= limit; depth += 1) {
      const next = [];
      for (const node of frontier) {
        const banned = forbidden(node.fen);
        for (const move of new Chess(node.fen, { skipValidation: true }).moves({ verbose: true }).filter(useful)) {
          // Si muove solo il pezzo dell'esercizio, i pedoni bianchi fanno da ostacolo.
          if (banned.has(move.to) || move.piece !== piece) continue;
          const reached = goals.includes(move.to) && !node.reached.includes(move.to)
            ? [...node.reached.split(' ').filter(Boolean), move.to].sort().join(' ') : node.reached;
          if (reached.split(' ').length === goals.length && reached) return depth;
          const after = move.after.replace(/ [wb] \S+ \S+ /, ' w - - ');
          const key = `${after.split(' ')[0]}|${reached}`;
          if (visited.has(key)) continue;
          visited.add(key);
          next.push({ fen: after, reached });
        }
      }
      frontier = next;
    }
    return null;
  };

  const tour = (piece, { goals = 1, walls = 0, min = 2, max = 4, enemies = null, avoid = false, ask = 'reach' }) => until(() => {
    const black = enemies ?? [];
    const { fen, squares } = place([[piece, 'w'], ...Array(walls).fill(['p', 'w']), ...black.map((type) => [type, 'b'])]);
    const targets = ask === 'captureAll'
      ? squares.slice(1 + walls)
      : shuffle(SQUARES.filter((square) => !squares.includes(square) && (piece !== 'p' || square === `${squares[0][0]}8`))).slice(0, goals);
    if (piece === 'p' && ask !== 'captureAll' && squares[0][1] !== '2' && random() < 0.6) return null;
    if (avoid && new Chess(fen, { skipValidation: true }).isAttacked(squares[0], 'b')) return null;
    const moves = shortestTour(piece, fen, targets, avoid, max);
    if (!moves || moves < min || (ask === 'captureAll' && moves !== targets.length)) return null;
    return { k: 'tour', f: fen, ask, goals: targets.join(' '), max: moves, ...(avoid && { avoid: true }) };
  });

  const tapMoves = (piece, walls = 0, enemies = 0) => until(() => {
    const { fen, squares } = place([[piece, 'w'], ...Array(walls).fill(['p', 'w']), ...Array(enemies).fill(['n', 'b'])]);
    const moves = new Chess(fen, { skipValidation: true }).moves({ square: squares[0], verbose: true }).filter(useful);
    if (moves.length < 2 || moves.length > 9 || (enemies && !moves.some((move) => move.captured))) return null;
    return { k: 'tap', f: fen, ask: 'whereTo', mark: squares[0], ok: moves.map((move) => move.to).join(' ') };
  });

  const ARMY = ['q', 'r', 'r', 'b', 'b', 'n', 'n', 'p', 'p', 'p'];

  const captureFree = () => until(() => {
    const position = legalPosition(someOf(ARMY, 2, 3), someOf(ARMY, 3, 5));
    if (!position || position.chess.isCheck()) return null;
    const moves = position.chess.moves({ verbose: true }).filter(useful);
    const captures = moves.filter((move) => move.captured).map((move) => [move, netGain(position.chess, move)]);
    const good = captures.filter(([, net]) => net > 0);
    if (good.length !== 1 || good[0][1] >= 100 || !captures.some(([, net]) => net < 0)) return null;
    if (moves.some((move) => !move.captured && netGain(position.chess, move) >= good[0][1])) return null;
    return { k: 'any', f: position.fen, ask: 'captureFree', ok: uci(good[0][0]) };
  });

  const captureBest = () => until(() => {
    const position = legalPosition(someOf(ARMY, 2, 3), someOf(ARMY, 3, 5));
    if (!position || position.chess.isCheck()) return null;
    const captures = position.chess.moves({ verbose: true }).filter((move) => useful(move) && move.captured)
      .map((move) => [move, netGain(position.chess, move)]).sort((a, b) => b[1] - a[1]);
    if (captures.length < 2 || captures[0][1] >= 100 || captures[1][1] < 1 || captures[0][1] - captures[1][1] < 2) return null;
    if (captures[0][1] !== VALUES[captures[0][0].captured]) return null;
    return { k: 'any', f: position.fen, ask: 'captureBest', ok: uci(captures[0][0]) };
  });

  const canCapture = () => until(() => {
    const position = legalPosition([pick(['q', 'r', 'b', 'n'])], someOf(ARMY, 4, 6));
    if (!position || position.chess.isCheck()) return null;
    const targets = position.chess.moves({ square: position.white[0], verbose: true }).filter((move) => move.captured);
    if (targets.length < 2) return null;
    return { k: 'tap', f: position.fen, ask: 'canCapture', mark: position.white[0], ok: targets.map((move) => move.to).join(' ') };
  });

  const whoLeads = () => until(() => {
    const position = legalPosition(someOf(ARMY, 2, 4), someOf(ARMY, 2, 4));
    if (!position) return null;
    const lead = position.chess.board().flat().reduce((sum, piece) => sum + (piece ? VALUES[piece.type] * (piece.color === 'w' ? 1 : -1) : 0), 0);
    if (Math.abs(lead) > 4 || (lead !== 0 && random() < 0.35)) return null;
    return { k: 'quiz', f: position.fen, ask: 'whoLeads', options: ['white', 'black', 'equal'], ok: lead > 0 ? 0 : lead < 0 ? 1 : 2 };
  });

  const savePiece = () => until(() => {
    const position = legalPosition(someOf(ARMY, 2, 3), someOf(ARMY, 2, 4));
    if (!position || position.chess.isCheck()) return null;
    const { chess, fen } = position;
    // Se toccasse al Nero, che cosa prenderebbe?
    let waiting;
    try {
      waiting = new Chess(fen.replace(' w ', ' b '));
    } catch {
      return null;
    }
    const threats = waiting.moves({ verbose: true }).filter((move) => move.captured && netGain(waiting, move) >= 2);
    const attacked = new Set(threats.map((move) => move.to));
    if (attacked.size !== 1) return null;
    const moves = chess.moves({ verbose: true }).filter(useful).map((move) => [move, netGain(chess, move)]);
    const safe = moves.filter(([, net]) => net >= 0);
    if (safe.length < 1 || safe.length > 7 || moves.length < 12 || moves.some(([, net]) => net >= 100)) return null;
    return { k: 'any', f: fen, ask: 'savePiece', mark: [...attacked][0], ok: safe.sort((a, b) => b[1] - a[1]).map(([move]) => uci(move)).join(' ') };
  });

  const undefended = () => until(() => {
    const position = legalPosition(someOf(ARMY, 1, 2), someOf(ARMY, 4, 6));
    if (!position) return null;
    const loose = position.black.filter((square) => !position.chess.attackers(square, 'b').length);
    if (loose.length < 1 || loose.length > 3 || position.black.length - loose.length < 2) return null;
    return { k: 'tap', f: position.fen, ask: 'undefended', ok: loose.join(' ') };
  });

  const isDefended = () => until(() => {
    const position = legalPosition(someOf(ARMY, 3, 5), someOf(ARMY, 1, 3));
    if (!position) return null;
    const mark = pick(position.white);
    const defended = position.chess.attackers(mark, 'w').length > 0;
    if (defended !== random() < 0.5) return null;
    return { k: 'quiz', f: position.fen, ask: 'isDefended', mark, options: ['yes', 'no'], ok: defended ? 0 : 1 };
  });

  const inCheck = () => until(() => {
    const position = legalPosition(someOf(ARMY, 2, 3), someOf(['q', 'r', 'b', 'n'], 2, 3));
    if (!position) return null;
    const isCheck = position.chess.isCheck();
    const lined = position.black.some((square) => square[0] === position.king[0] || square[1] === position.king[1]);
    if (isCheck !== random() < 0.5 || (!isCheck && !lined) || position.chess.isCheckmate()) return null;
    return { k: 'quiz', f: position.fen, ask: 'inCheck', mark: position.king, options: ['yes', 'no'], ok: isCheck ? 0 : 1 };
  });

  const giveCheck = () => until(() => {
    const position = legalPosition(someOf(['q', 'r', 'b', 'n'], 2, 3), someOf(ARMY, 2, 4));
    if (!position || position.chess.isCheck()) return null;
    const moves = position.chess.moves({ verbose: true }).filter(useful);
    const checks = moves.filter((move) => /[+#]/.test(move.san)).map((move) => [move, netGain(position.chess, move)]);
    const safe = checks.filter(([, net]) => net >= 0);
    if (!safe.length || safe.length > 4 || safe.length === checks.length) return null;
    return { k: 'any', f: position.fen, ask: 'giveCheck', ok: safe.map(([move]) => uci(move)).join(' ') };
  });

  const leaveCheck = () => until(() => {
    const position = legalPosition(someOf(ARMY, 2, 4), someOf(['q', 'r', 'b', 'n', 'p'], 2, 4));
    if (!position || !position.chess.isCheck()) return null;
    const moves = position.chess.moves({ verbose: true }).filter(useful).map((move) => [move, netGain(position.chess, move)]);
    const good = moves.filter(([, net]) => net >= 0);
    if (!good.length || good.length > 3 || moves.length < 3 || good.length === moves.length || moves.some(([, net]) => net >= 100)) return null;
    // Un terzo di volte si risolve parando o catturando, non solo spostando il re.
    if (good.every(([move]) => move.piece === 'k') && random() < 0.7) return null;
    return { k: 'any', f: position.fen, ask: 'leaveCheck', ok: good.sort((a, b) => b[1] - a[1]).map(([move]) => uci(move)).join(' ') };
  });

  const checkers = () => until(() => {
    const position = legalPosition(someOf(ARMY, 1, 3), someOf(['q', 'r', 'b', 'n', 'p'], 4, 5));
    if (!position || !position.chess.isCheck()) return null;
    return { k: 'tap', f: position.fen, ask: 'checkers', mark: position.king, ok: position.chess.attackers(position.king, 'b').join(' ') };
  });

  const checkOrMate = () => until(() => {
    const wanted = Math.floor(random() * 3);
    let chess;
    if (wanted === 1) {
      const puzzle = pick(puzzles.filter((candidate) => candidate.mate && candidate.c === 'w' && candidate.size < 16 && candidate.n === 1));
      chess = new Chess(puzzle.end);
    } else {
      const { fen } = place([['k', 'w'], ['k', 'b'], ...someOf(['q', 'r', 'q', 'b', 'n'], 1, 3).map((type) => [type, 'w']), ...someOf(['p', 'n', 'b'], 0, wanted === 0 ? 2 : 0).map((type) => [type, 'b'])], 'b');
      try {
        chess = new Chess(fen);
      } catch {
        return null;
      }
      const king = chess.board().flat().find((piece) => piece?.type === 'k' && piece.color === 'w').square;
      if (chess.isAttacked(king, 'b')) return null;
      if (wanted === 0 ? !chess.isCheck() || chess.isCheckmate() : !chess.isStalemate()) return null;
    }
    const mark = chess.board().flat().find((piece) => piece?.type === 'k' && piece.color === 'b').square;
    return { k: 'quiz', f: chess.fen(), ask: 'checkOrMate', mark, options: ['check', 'mate', 'stalemate'], ok: wanted };
  });

  const mateOne = (army) => until(() => {
    const position = legalPosition(army, someOf(['p', 'n', 'p'], 0, 2));
    if (!position || position.chess.isCheck()) return null;
    const mates = position.chess.moves({ verbose: true }).filter((move) => useful(move) && move.san.endsWith('#'));
    if (!mates.length || mates.length > 3) return null;
    return { k: 'any', f: position.fen, ask: 'mateOne', ok: mates.map(uci).join(' ') };
  });

  // La posizione è sempre quella iniziale: cambia la casa cercata.
  const names = shuffle(SQUARES);
  const nextSquare = () => ({ k: 'tap', f: new Chess().fen(), ask: 'findSquare', ok: names.pop() });

  const castling = (count) => {
    const found = [];
    for (const puzzle of shuffle(openings.filter((candidate) => candidate.T.includes('opening') && candidate.c === 'b' && !candidate.mate))) {
      if (found.length === count) break;
      // Prima della mossa sbagliata del Bianco: si chiede di arroccare.
      const chess = new Chess(puzzle.f);
      if (chess.turn() !== 'w' || chess.isCheck()) continue;
      const castles = chess.moves({ verbose: true }).filter((move) => /O-O/.test(move.san) && netGain(chess, move) >= 0);
      if (!castles.length || used.has(puzzle.f)) continue;
      used.add(puzzle.f);
      found.push({ k: 'any', f: puzzle.f, ask: 'castle', ok: castles.map(uci).join(' ') });
    }
    return found;
  };

  const OPENINGS = ['e4 e5', 'e4 e5 Nf3 Nc6', 'e4 c5', 'e4 e6 d4 d5', 'd4 d5', 'd4 Nf6 c4 e6', 'e4 e5 Nf3 Nf6', 'd4 d5 c4 e6', 'e4 c6 d4 d5', 'e4 d6 d4 Nf6', 'd4 d5 Nf3 Nf6', 'e4 e5 Nf3 d6', 'c4 e5', 'e4 e5 Nc3 Nf6', 'd4 Nf6 Nf3 g6', 'e4 g6 d4 Bg7'];
  const develop = () => until(() => {
    const chess = new Chess();
    for (const san of pick(OPENINGS).split(' ')) chess.move(san);
    const good = chess.moves({ verbose: true }).filter((move) => (
      'nb'.includes(move.piece) && move.from[1] === '1' && !'ah'.includes(move.to[0]) && move.to[1] !== '1' && netGain(chess, move) >= 0
    ));
    return { k: 'any', f: chess.fen(), ask: 'develop', ok: good.map(uci).join(' ') };
  });
  const firstMove = () => ({ k: 'any', f: new Chess().fen(), ask: 'firstMove', ok: 'e2e4 d2d4' });

  const enPassant = () => until(() => {
    const file = 1 + Math.floor(random() * 6);
    const side = random() < 0.5 ? -1 : 1;
    const { chess, fen } = legalPosition(someOf(['r', 'n', 'b', 'p'], 1, 3), someOf(['r', 'n', 'b', 'p'], 1, 3)) ?? {};
    if (!chess) return null;
    const [white, black] = [`${'abcdefgh'[file]}5`, `${'abcdefgh'[file + side]}7`];
    const path = [black, black[0] + 6, black[0] + 5, white];
    if (path.some((square) => chess.get(square))) return null;
    chess.put({ type: 'p', color: 'w' }, white);
    chess.put({ type: 'p', color: 'b' }, black);
    try {
      const before = new Chess(chess.fen().replace(' w ', ' b '));
      before.move({ from: black, to: `${black[0]}5` });
      const takes = before.moves({ verbose: true }).filter((move) => move.isEnPassant());
      if (!takes.length || before.isCheck() || fen === before.fen() || netGain(before, takes[0]) < 1) return null;
      return { k: 'any', f: before.fen(), ask: 'enPassant', ok: takes.map(uci).join(' ') };
    } catch {
      return null;
    }
  });

  const promote = () => until(() => {
    const position = legalPosition(someOf(['p', 'n', 'p'], 1, 2), someOf(['r', 'b', 'n', 'p'], 1, 2));
    if (!position || position.chess.isCheck()) return null;
    const queens = position.chess.moves({ verbose: true }).filter((move) => move.promotion === 'q');
    const good = queens.filter((move) => netGain(position.chess, move) >= 5);
    if (!good.length || good.length > 2) return null;
    return { k: 'any', f: position.fen, ask: 'promote', ok: good.map(uci).join(' ') };
  });

  return {
    tour, tapMoves, captureFree, captureBest, canCapture, whoLeads, savePiece, undefended, isDefended, inCheck, giveCheck,
    leaveCheck, checkers, checkOrMate, mateOne, nextSquare, castling, develop, firstMove, enPassant, promote, shuffle, pick,
  };
}
