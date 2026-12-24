import { Lightbulb } from 'lucide-react';
import { useState } from 'react';
import { localizeChallenge, type ChessChallenge } from '../../../services/challenge';
import { formatText } from '../../lib/formatText';
import { usePieceContext } from './PieceContext';

/** Testo della sfida accanto alla scacchiera, con il suggerimento a richiesta. */
export default function ChallengePanel({ challenge }: { challenge: ChessChallenge }) {
  const { t, language } = usePieceContext();
  const [showHint, setShowHint] = useState(false);
  const { title, description, hint } = localizeChallenge(challenge, language);

  return (
    <section aria-labelledby="challenge-title" className="bv-glass w-full rounded-xl p-3">
      <p className="text-sm text-[var(--bv-muted)]">{formatText(t.mateIn, { n: challenge.number_moves })}</p>
      <h2 id="challenge-title" className="text-base font-bold">{title}</h2>
      <p className="mt-1 text-base">{description}</p>
      {hint && (
        <div role="status" className="mt-3">
          {showHint ? <p className="text-base font-semibold">{hint}</p> : (
            <button type="button" onClick={() => setShowHint(true)} className="bv-button-ghost w-full text-sm">
              <Lightbulb aria-hidden="true" className="h-4 w-4" />
              {t.challengeHint}
            </button>
          )}
        </div>
      )}
    </section>
  );
}
