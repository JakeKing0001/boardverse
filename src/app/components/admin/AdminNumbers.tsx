import { useCallback, useEffect, useState } from 'react';
import { getSiteNumbers, type SiteNumbers } from '../../../../services/admin';
import { usePieceContext } from '../PieceContext';

const GROUPS: { title: string; note?: string; values: [label: string, name: keyof SiteNumbers][] }[] = [
  { title: 'adminMembers', values: [['numbersTotal', 'members'], ['numbersNew', 'newMembers'], ['numbersSuspended', 'suspended']] },
  { title: 'numbersActive', note: 'numbersActiveNote', values: [['numbersDay', 'activeDay'], ['numbersWeek', 'activeWeek'], ['numbersMonth', 'activeMonth']] },
  { title: 'numbersGames', values: [['numbersTotal', 'games'], ['numbersMonth', 'gamesMonth'], ['numbersRunning', 'gamesRunning']] },
  { title: 'numbersChallenges', values: [['numbersTotal', 'challengesSolved'], ['numbersDaily', 'dailySolvedMonth']] },
  { title: 'numbersEmails', note: 'numbersEmailsNote', values: [['numbersSent', 'emailsSent'], ['numbersFailed', 'emailsFailed'], ['numbersWaiting', 'emailsWaiting']] },
];

export default function AdminNumbers() {
  const { t, language } = usePieceContext();
  const [numbers, setNumbers] = useState<SiteNumbers | null>(null);
  const [hasFailed, setHasFailed] = useState(false);
  const format = new Intl.NumberFormat(language);

  const load = useCallback(async () => {
    setHasFailed(false);
    try {
      setNumbers(await getSiteNumbers());
    } catch (error) {
      console.error('Unable to load the numbers:', error);
      setHasFailed(true);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  if (hasFailed) {
    return (
      <div className="mt-6">
        <p role="alert" className="font-semibold text-[var(--bv-danger)]">{t.dataLoadError}</p>
        <button type="button" onClick={load} className="bv-button-ghost mt-3">{t.retry}</button>
      </div>
    );
  }
  if (!numbers) return <p role="status" className="mt-6 text-[var(--bv-muted)]">{t.loading}</p>;

  return (
    <div className="mt-8 space-y-9">
      {GROUPS.map(({ title, note, values }) => (
        <section key={title} aria-labelledby={`numbers-${title}`}>
          <h2 id={`numbers-${title}`} className="text-xl font-bold">{t[title]}</h2>
          <dl className="mt-3 grid grid-cols-2 sm:grid-cols-3 gap-x-6 gap-y-4">
            {values.map(([label, name]) => (
              <div key={name} className="flex flex-col-reverse justify-end">
                <dt className="text-sm text-[var(--bv-muted)]">{t[label]}</dt>
                <dd className="text-3xl font-bold tabular-nums">{format.format(numbers[name])}</dd>
              </div>
            ))}
          </dl>
          {note && <p className="mt-2 text-sm text-[var(--bv-muted)]">{t[note]}</p>}
        </section>
      ))}
    </div>
  );
}
