import type { Evaluation } from './analysis';
import { extractUciMove, readScore } from './stockfish';

// La versione è nel percorso perché il browser conserva questi file a lungo.
const ENGINE_URL = '/stockfish/19.0.2/stockfish-19-lite-single.js';
// Se il file .wasm non si carica, il motore tace senza segnalare l'errore.
const SILENCE_LIMIT_MS = 30_000;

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

function search(fen: string, depth: number): Promise<Evaluation & { best: string }> {
  const engine = loadStockfish();

  return new Promise((resolve, reject) => {
    let score: Pick<Evaluation, 'pawns' | 'mate'> = { pawns: null, mate: null };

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
      score = readScore(data, fen) ?? score;
      if (!data.startsWith('bestmove')) {
        silence = setTimeout(onSilence, SILENCE_LIMIT_MS);
        return;
      }
      const best = extractUciMove(data);
      if (best) resolve({ ...score, best });
      else fail(`Stockfish non ha trovato una mossa: ${data}`);
    };

    engine.postMessage(`position fen ${fen}`);
    engine.postMessage(`go depth ${depth}`);
  });
}

/** Valuta una posizione. Il motore ne calcola una alla volta, nell'ordine in cui arrivano. */
export function askStockfish(fen: string, depth: number, signal: AbortSignal) {
  const answer = queue.then(() => {
    signal.throwIfAborted();
    return search(fen, depth);
  });
  queue = answer.catch(() => undefined);
  return answer;
}
