import { Search } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  evaluateFinished,
  flagMoves,
  getPlayedMoves,
  getPositions,
  VERDICTS,
  type Evaluation,
  type FlaggedMove,
  type Verdict,
} from '../../lib/analysis';
import type { ReplayableMove } from '../../lib/chessState';
import { formatText, localizeSan } from '../../lib/formatText';
import { fetchStockfishData } from '../stockFishUtils';
import { usePieceContext } from './PieceContext';

const ANALYSIS_DEPTH = 12;
// Il motore è un servizio esterno: accetta 5 richieste ogni 10 secondi.
const REQUEST_INTERVAL_MS = 2_500;
const CACHED_RESPONSE_MS = 150;
const ATTEMPTS = 3;
const FAILURES_BEFORE_STOPPING = 2;

const pause = (milliseconds: number) => new Promise((resolve) => {
  setTimeout(resolve, milliseconds);
});

const VERDICT_COLORS: Record<Verdict, string> = {
  blunder: 'text-[var(--bv-danger)]',
  mistake: 'text-amber-700 dark:text-amber-300',
  inaccuracy: 'text-sky-700 dark:text-sky-300',
};

interface GameAnalysisProps {
  initialFen: string;
  moves: ReplayableMove[];
  /** Mossa mostrata sulla scacchiera, null per la posizione finale. */
  reviewed: FlaggedMove | null;
  onReview: (move: FlaggedMove | null) => void;
}

/** Analisi a partita finita: Stockfish valuta le posizioni e segna gli errori. */
export default function GameAnalysis({ initialFen, moves, reviewed, onReview }: GameAnalysisProps) {
  const { t, language } = usePieceContext();
  const [status, setStatus] = useState<'idle' | 'running' | 'done' | 'error'>('idle');
  const [evaluations, setEvaluations] = useState<(Evaluation | null)[]>([]);
  const [progress, setProgress] = useState(0);
  const controllerRef = useRef<AbortController | null>(null);
  const total = moves.length + 1;

  useEffect(() => () => controllerRef.current?.abort(), []);

  const start = async () => {
    const controller = new AbortController();
    controllerRef.current = controller;
    const positions = getPositions(initialFen, moves);
    const results: (Evaluation | null)[] = positions.map(evaluateFinished);
    let failures = 0;
    setProgress(0);
    setStatus('running');

    for (const [index, position] of positions.entries()) {
      for (let attempt = 0; !results[index] && attempt < ATTEMPTS; attempt += 1) {
        const startedAt = Date.now();
        let delay = 1_000;
        try {
          const data = await fetchStockfishData(position, ANALYSIS_DEPTH, controller.signal);
          if (data.source === 'stockfish') {
            results[index] = { pawns: data.evaluation, mate: data.mate, best: data.move };
            const elapsed = Date.now() - startedAt;
            delay = elapsed < CACHED_RESPONSE_MS ? 0 : REQUEST_INTERVAL_MS - elapsed;
          } else if (data.retryAfter) {
            // La mossa di riserva arriva senza valutazione: qui non serve.
            delay = data.retryAfter * 1_000;
          }
        } catch (error) {
          if (!controller.signal.aborted) console.warn('Posizione non valutata:', error);
        }
        if (delay > 0) await pause(delay);
        if (controller.signal.aborted) return;
      }
      failures = results[index] ? 0 : failures + 1;
      if (failures >= FAILURES_BEFORE_STOPPING) {
        setStatus('error');
        return;
      }
      setProgress(index + 1);
    }
    setEvaluations(results);
    setStatus('done');
  };

  const cancel = () => {
    controllerRef.current?.abort();
    setStatus('idle');
  };

  const flagged = useMemo(
    () => (status === 'done' ? flagMoves(getPlayedMoves(initialFen, moves), evaluations) : []),
    [evaluations, initialFen, moves, status],
  );
  const missing = moves.filter((_, index) => !evaluations[index] || !evaluations[index + 1]).length;
  const count = (color: 'w' | 'b', verdict: Verdict) => (
    flagged.filter((move) => move.color === color && move.verdict === verdict).length
  );
  const formatEvaluation = ({ pawns, mate }: Evaluation) => (mate !== null
    ? `${mate < 0 ? '-' : '+'}M${Math.abs(mate)}`
    : new Intl.NumberFormat(language, {
      signDisplay: 'exceptZero', minimumFractionDigits: 1, maximumFractionDigits: 1,
    }).format(pawns ?? 0));

  return (
    <section aria-labelledby="analysis-title" className="bv-glass w-full rounded-xl p-3">
      <h2 id="analysis-title" className="text-base font-bold">{t.analysis}</h2>

      {(status === 'idle' || status === 'error') && (
        <>
          <p role="status" className="mt-1 text-sm text-[var(--bv-muted)]">
            {status === 'error' ? t.analysisError : t.analysisNote}
          </p>
          <button type="button" onClick={start} className="bv-button-primary mt-3 w-full text-sm">
            <Search aria-hidden="true" className="h-4 w-4" />
            {status === 'error' ? t.retry : t.analysisStart}
          </button>
        </>
      )}

      {status === 'running' && (
        <>
          <p className="mt-1 text-sm tabular-nums">{formatText(t.analysisProgress, { n: progress, total })}</p>
          <progress aria-label={t.analysis} value={progress} max={total} className="mt-2 h-2 w-full accent-[var(--bv-primary)]" />
          <button type="button" onClick={cancel} className="bv-button-ghost mt-3 w-full text-sm">{t.cancel}</button>
        </>
      )}

      {status === 'done' && (
        <>
          <table className="mt-2 w-full text-sm tabular-nums">
            <thead className="text-[var(--bv-muted)]">
              <tr>
                <td />
                <th scope="col" className="px-1 text-right font-semibold">{t.white}</th>
                <th scope="col" className="pl-1 text-right font-semibold">{t.black}</th>
              </tr>
            </thead>
            <tbody>
              {VERDICTS.map((verdict) => (
                <tr key={verdict}>
                  <th scope="row" className={`py-0.5 text-left font-semibold ${VERDICT_COLORS[verdict]}`}>{t[`${verdict}Plural`]}</th>
                  <td className="px-1 text-right font-bold">{count('w', verdict)}</td>
                  <td className="pl-1 text-right font-bold">{count('b', verdict)}</td>
                </tr>
              ))}
            </tbody>
          </table>

          {missing > 0 && (
            <p className="mt-2 text-sm text-[var(--bv-muted)]">{formatText(t.analysisMissing, { n: missing })}</p>
          )}

          {flagged.length > 0 && (
            <>
              <p className="mt-2 text-sm text-[var(--bv-muted)]">{t.analysisLegend}</p>
              <ol aria-label={t.analysis} className="mt-2 max-h-56 overflow-y-auto xl:max-h-72">
                {flagged.map((move) => {
                  const isReviewed = reviewed?.fenBefore === move.fenBefore;
                  return (
                    <li key={move.fenBefore}>
                      <button
                        type="button"
                        aria-pressed={isReviewed}
                        onClick={() => onReview(isReviewed ? null : move)}
                        className={`w-full rounded-md px-2 py-2 text-left text-sm hover:bg-[var(--bv-surface-muted)] ${isReviewed ? 'bg-[var(--bv-surface-muted)] ring-1 ring-inset ring-[var(--bv-primary)]' : ''}`}
                      >
                        <span className="block text-base font-bold">
                          {move.number}{move.color === 'w' ? '.' : '…'} {localizeSan(move.san, t.sanPieces)}{' '}
                          <span className={`ml-1 text-sm font-semibold ${VERDICT_COLORS[move.verdict]}`}>{t[move.verdict]}</span>
                        </span>
                        <span className="block">{formatText(t.analysisBest, { move: localizeSan(move.bestSan, t.sanPieces) })}</span>
                        <span className="block tabular-nums text-[var(--bv-muted)]">
                          {formatEvaluation(move.before)} → {formatEvaluation(move.after)}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ol>
            </>
          )}
          {reviewed && (
            <button type="button" onClick={() => onReview(null)} className="bv-button-ghost mt-2 w-full text-sm">
              {t.analysisBack}
            </button>
          )}
        </>
      )}
    </section>
  );
}
