import { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { hideChallenge, listAllChallenges, type AdminChallenge, type ChallengeLanguage } from '../../../../services/admin';
import { formatText } from '../../../lib/formatText';
import { DIFFICULTY_LABELS } from '../challengeLabels';
import { usePieceContext } from '../PieceContext';
import ChallengeEditor from './ChallengeEditor';

export default function AdminChallenges() {
  const { t, language, setChallenges } = usePieceContext();
  const [challenges, setAllChallenges] = useState<AdminChallenge[] | null>(null);
  const [hasFailed, setHasFailed] = useState(false);
  const [edited, setEdited] = useState<AdminChallenge | 'new' | null>(null);

  const load = useCallback(async () => {
    try {
      setAllChallenges(await listAllChallenges());
      setHasFailed(false);
    } catch (error) {
      console.error('Unable to load the challenges:', error);
      setHasFailed(true);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const refresh = async () => {
    // Il catalogo già letto dalle altre pagine non vale più.
    setChallenges([]);
    await load();
  };

  const toggle = async (challenge: AdminChallenge) => {
    try {
      await hideChallenge(challenge.id, !challenge.hidden);
      toast.success(challenge.hidden ? t.challengeShown : t.challengeHidden);
      await refresh();
    } catch (error) {
      console.error('Unable to hide the challenge:', error);
      toast.error(t.adminActionError);
    }
  };

  if (edited) {
    return (
      <ChallengeEditor
        challenge={edited === 'new' ? null : edited}
        onClose={() => setEdited(null)}
        onSaved={() => { setEdited(null); void refresh(); }}
      />
    );
  }

  return (
    <section aria-label={t.challenge} className="mt-6">
      <button type="button" onClick={() => setEdited('new')} className="bv-button-primary">{t.editorNew}</button>
      {hasFailed && (
        <div className="mt-6">
          <p role="alert" className="font-semibold text-[var(--bv-danger)]">{t.dataLoadError}</p>
          <button type="button" onClick={load} className="bv-button-ghost mt-3">{t.retry}</button>
        </div>
      )}
      {!challenges && !hasFailed && <p role="status" className="mt-6 text-[var(--bv-muted)]">{t.loading}</p>}
      {challenges && (
        <ul aria-label={t.challenge} className="bv-glass mt-6 divide-y divide-[var(--bv-line)] rounded-xl">
          {challenges.map((challenge) => {
            const { title } = challenge.texts[language as ChallengeLanguage] ?? challenge.texts.it;
            return (
              <li key={challenge.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-5">
                <div className="min-w-0 break-words">
                  <h2 className={`font-bold ${challenge.hidden ? 'text-[var(--bv-muted)]' : ''}`}>{challenge.position ?? challenge.id}. {title}</h2>
                  <p className="text-sm text-[var(--bv-muted)]">
                    {[
                      formatText(t.mateIn, { n: (challenge.moves.length + 1) / 2 }),
                      t[DIFFICULTY_LABELS[challenge.difficulty]],
                      `Rating ${challenge.rating}`,
                      challenge.hidden && t.challengeIsHidden,
                    ].filter(Boolean).join(' · ')}
                  </p>
                </div>
                <div className="flex gap-2">
                  <button type="button" onClick={() => setEdited(challenge)} aria-label={`${t.edit} ${title}`} className="bv-button-ghost text-sm">{t.edit}</button>
                  <button type="button" onClick={() => toggle(challenge)} aria-label={`${challenge.hidden ? t.show : t.hide} ${title}`} className="bv-button-ghost text-sm">
                    {challenge.hidden ? t.show : t.hide}
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
