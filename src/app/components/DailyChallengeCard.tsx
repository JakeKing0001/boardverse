"use client";

import { CalendarCheck, CalendarDays, ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { getChallenge, localizeChallenge } from '../../../services/challenge';
import { getDailyChallenge, type DailyChallenge } from '../../../services/dailyChallenge';
import { getDailyStreak } from '../../lib/dailyStreak';
import { formatText } from '../../lib/formatText';
import { challengeHref } from './challengeHref';
import { usePieceContext } from './PieceContext';

/** Sfida del giorno, uguale per tutti, con i giorni di fila risolti. */
export default function DailyChallengeCard() {
  const { challenges, setChallenges, user, t, language } = usePieceContext();
  const [daily, setDaily] = useState<DailyChallenge | null>(null);
  const userId = user?.id;

  useEffect(() => {
    let active = true;
    getDailyChallenge()
      .then((current) => { if (active) setDaily(current); })
      .catch((error) => console.warn('Sfida del giorno non disponibile:', error));
    return () => { active = false; };
  }, [userId]);

  useEffect(() => {
    if (challenges.length > 0) return;
    let active = true;
    getChallenge()
      .then((catalog) => { if (active) setChallenges(catalog); })
      .catch((error) => console.warn('Catalogo delle sfide non disponibile:', error));
    return () => { active = false; };
  }, [challenges.length, setChallenges]);

  const challenge = challenges.find((candidate) => candidate.id === daily?.challengeId);
  if (!daily || !challenge) return null;

  const isSolved = daily.solvedDays.includes(daily.day);
  const streak = getDailyStreak(daily.solvedDays, daily.day);
  const Icon = isSolved ? CalendarCheck : CalendarDays;

  return (
    <Link href={challengeHref(challenge)} className="bv-row bv-glass rounded-2xl">
      <Icon aria-hidden="true" className="h-6 w-6 text-[var(--bv-primary)]" />
      <span>
        <span className="block text-sm text-[var(--bv-muted)]">{t.dailyTitle}</span>
        <span className="block text-lg font-bold">{localizeChallenge(challenge, language).title}</span>
        <span className="block text-base text-[var(--bv-muted)]">
          {isSolved ? t.dailySolved : formatText(t.mateIn, { n: challenge.number_moves })}
          {streak > 0 && ` · ${formatText(t.dailyStreak, { n: streak })}`}
        </span>
      </span>
      <ChevronRight aria-hidden="true" className="bv-row-arrow h-5 w-5" />
    </Link>
  );
}
