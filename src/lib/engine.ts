import type { Evaluation } from './analysis';
import type { RankedMove } from './learn/bot';
import { extractUciMove, readScore } from './stockfish';

// La versione è nel percorso perché il browser conserva questi file a lungo.
const ENGINE_URL = '/stockfish/19.0.2/stockfish-19-lite-single.js';
// Se il file .wasm non si carica, il motore tace senza segnalare l'errore.
const SILENCE_LIMIT_MS = 30_000;
const ALL_MOVES = 256;
const MATE_SCORE = 10_000;

let worker: Worker | null = null;
let queue: Promise<unknown> = Promise.resolve();

/** Avvia Stockfish in un Web Worker, oppure restituisce quello già avviato. */
export function loadStockfish(): Worker {
  if (worker) return worker;
  const created = new Worker(ENGINE_URL);
  created.addEventListener('error', () => {
    if (worker === created) worker = null;
  });
  worker = created;
  return created;
}

/** Una ricerca: passa ogni riga del motore a `onLine` e restituisce la mossa scelta. */
function search(fen: string, depth: number, lines: number, onLine: (line: string) => void): Promise<string> {
  const engine = loadStockfish();

  return new Promise((resolve, reject) => {
    const fail = (reason: string) => {
      clearTimeout(silence);
      engine.terminate();
      if (worker === engine) worker = null;
      reject(new Error(reason));
    };
    const onSilence = () => fail('Stockfish non risponde');
    let silence = setTimeout(onSilence, SILENCE_LIMIT_MS);

    engine.onerror = () => fail('Stockfish non si è caricato');
    engine.onmessage = ({ data }: MessageEvent<string>) => {
      clearTimeout(silence);
      onLine(data);
      if (!data.startsWith('bestmove')) {
        silence = setTimeout(onSilence, SILENCE_LIMIT_MS);
        return;
      }
      const best = extractUciMove(data);
      if (best) resolve(best);
      else fail(`Stockfish non ha trovato una mossa: ${data}`);
    };

    engine.postMessage(`setoption name MultiPV value ${lines}`);
    engine.postMessage(`position fen ${fen}`);
    engine.postMessage(`go depth ${depth}`);
  });
}

/** Il motore cerca una posizione alla volta, nell'ordine in cui arrivano. */
function enqueue<Result>(signal: AbortSignal, start: () => Promise<Result>): Promise<Result> {
  const answer = queue.then(() => {
    signal.throwIfAborted();
    return start();
  });
  queue = answer.catch(() => undefined);
  return answer;
}

/** Valuta una posizione. */
export function askStockfish(fen: string, depth: number, signal: AbortSignal): Promise<Evaluation & { best: string }> {
  return enqueue(signal, async () => {
    let score: Pick<Evaluation, 'pawns' | 'mate'> = { pawns: null, mate: null };
    const best = await search(fen, depth, 1, (line) => { score = readScore(line, fen) ?? score; });
    return { ...score, best };
  });
}

/** Dà un voto a ogni mossa possibile, per l'avversario del corso. */
export function rankMoves(fen: string, depth: number, signal: AbortSignal): Promise<RankedMove[]> {
  return enqueue(signal, async () => {
    const moves = new Map<string, number>();
    await search(fen, depth, ALL_MOVES, (line) => {
      const match = line.match(/ score (cp|mate) (-?\d+) .*? pv (\S+)/);
      if (!match) return;
      const value = Number(match[2]);
      moves.set(match[3], match[1] === 'cp' ? value : Math.sign(value) * (MATE_SCORE - Math.abs(value)));
    });
    return [...moves].map(([uci, score]) => ({ uci, score }));
  });
}
