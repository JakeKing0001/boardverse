/**
 * Legge la raccolta di problemi di Lichess (CC0) e ricava da ogni problema quello che serve per
 * scegliere e spiegare gli esercizi. Uso: node features.mjs problemi.csv uscita.ndjson
 */
import { createReadStream, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { Chess } from 'chess.js';

const VALUES = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
const WORKERS = 8;

const material = (chess, color) => chess.board().flat()
  .reduce((sum, piece) => sum + (piece ? VALUES[piece.type] * (piece.color === color ? 1 : -1) : 0), 0);

const step = (from, to) => [Math.sign(to.charCodeAt(0) - from.charCodeAt(0)), Math.sign(to[1] - from[1])];

/** Un pezzo amico spinge da dietro lungo la stessa linea della mossa. */
function hasBattery(chess, move) {
  if (!'qrb'.includes(move.piece)) return false;
  const [dx, dy] = step(move.from, move.to);
  const lined = dx === 0 || dy === 0 ? 'rq' : 'bq';
  let [x, y] = [move.to.charCodeAt(0) - dx, Number(move.to[1]) - dy];
  while (x >= 97 && x <= 104 && y >= 1 && y <= 8) {
    const piece = chess.get(String.fromCharCode(x) + y);
    if (piece) return piece.color === move.color && lined.includes(piece.type);
    x -= dx;
    y -= dy;
  }
  return false;
}

/** Pezzi avversari attaccati insieme dal pezzo appena mosso: solo quelli che conviene prendere. */
function forkTargets(chess, move) {
  const enemy = move.color === 'w' ? 'b' : 'w';
  return chess.board().flat().filter((piece) => (
    piece?.color === enemy && piece.type !== 'p'
    && chess.attackers(piece.square, move.color).includes(move.to)
    && (piece.type === 'k' || VALUES[piece.type] > VALUES[move.piece] || !chess.attackers(piece.square, enemy).length)
  ));
}

function readPuzzle(line) {
  const [id, fen, uci, rating, deviation, popularity, plays, themes] = line.split(',');
  if (Number(rating) > 1750 || Number(rating) < 399 || Number(deviation) > 95) return null;
  if (Number(popularity) < 86 || Number(plays) < 300) return null;

  const chess = new Chess(fen);
  const color = fen.split(' ')[1] === 'w' ? 'b' : 'w';
  const before = material(chess, color);
  const played = [];
  let fork = null;
  for (const text of uci.split(' ')) {
    const move = chess.move({ from: text.slice(0, 2), to: text.slice(2, 4), promotion: text[4] });
    // La forchetta vale se poi quel pezzo cattura uno dei bersagli.
    if (fork?.open && move.color === color) {
      if (move.from === fork.square && fork.squares.includes(move.to)) fork.open = false;
      else fork = null;
    }
    if (!fork && move.color === color) {
      const targets = forkTargets(chess, move);
      if (targets.length > 1) {
        fork = { open: true, piece: move.piece, square: move.to, squares: targets.map(({ square }) => square), types: targets.map(({ type }) => type).sort((a, b) => 'kqrbn'.indexOf(a) - 'kqrbn'.indexOf(b)).join('') };
      }
    }
    played.push({ ...move, battery: move.color === color && played.length === 1 && hasBattery(chess, move), check: chess.isCheck() });
  }

  const mine = played.filter((move) => move.color === color);
  const [first, last] = [mine[0], mine.at(-1)];
  const start = new Chess(fen);
  start.move(played[0]);
  const file = first.to[0];
  const forward = color === 'w' ? 1 : -1;
  return {
    i: id, f: fen, m: uci, r: Number(rating), q: Number(plays), T: themes.split(' '), c: color, n: mine.length,
    p: first.piece, x: first.captured ?? '', back: (first.to[1] - first.from[1]) * forward < 0 && first.piece !== 'k',
    chk: first.check, castle: /[kq]/.test(first.flags), battery: first.battery,
    open: first.piece === 'r' && start.board().flat().every((piece) => !(piece?.type === 'p' && piece.color === color && piece.square[0] === file)),
    seventh: first.piece === 'r' && first.to[1] === (color === 'w' ? '7' : '2'),
    mate: chess.isCheckmate(), lp: last.promotion ?? last.piece, ls: last.to, promo: mine.some((move) => move.promotion),
    fork: fork && !fork.open ? [fork.piece, fork.square, fork.types] : null,
    g: material(chess, color) - before, lead: material(chess, color), size: start.board().flat().filter(Boolean).length, end: chess.fen(),
  };
}

if (isMainThread) {
  const [,, source, target] = process.argv;
  const shards = Array.from({ length: WORKERS }, () => []);
  let count = 0;
  for await (const line of createInterface({ input: createReadStream(source) })) {
    if (count) shards[count % WORKERS].push(line);
    count += 1;
  }
  // L'ultima riga può essere tagliata a metà.
  const results = await Promise.all(shards.map((lines) => new Promise((resolve, reject) => {
    new Worker(new URL(import.meta.url), { workerData: lines }).on('message', resolve).on('error', reject);
  })));
  const puzzles = results.flat();
  writeFileSync(target, puzzles.map((puzzle) => JSON.stringify(puzzle)).join('\n'));
  console.log(`${count} righe, ${puzzles.length} problemi utili`);
} else {
  const found = [];
  let broken = 0;
  for (const line of workerData) {
    try {
      const puzzle = readPuzzle(line);
      if (puzzle) found.push(puzzle);
    } catch {
      broken += 1;
    }
  }
  if (broken > 1) console.warn(`${broken} righe non leggibili`);
  parentPort.postMessage(found);
}
