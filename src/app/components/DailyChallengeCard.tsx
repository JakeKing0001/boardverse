"use client";

import { CalendarCheck, CalendarDays } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { getChallenge, localizeChallenge } from '../../../services/challenge';
import { getDailyChallenge, type DailyChallenge } from '../../../services/dailyChallenge';
import { getDailyStreak } from '../../lib/dailyStreak';
import { formatText } from '../../lib/formatText';
import { challengeHref } from './challengeHref';
import MiniBoard from './MiniBoard';
import { usePieceContext } from './PieceContext';

/** Sfida del giorno, uguale per tutti, con i giorni di fila risolti. */
export default function DailyChallengeCard() {
  const { challenges, setChallenges, user, t, language } = usePieceContext();
  const [daily, setDaily] = useState<DailyChallenge | null>(null);
  const [hasFailed, setHasFailed] = useState(false);
  const userId = user?.id;

  useEffect(() => {
    let active = true;
    getDailyChallenge()
      .then((current) => { if (active) setDaily(current); })
      .catch((error) => {
        console.warn('Sfida del giorno non disponibile:', error);
        if (active) setHasFailed(true);
      });
    return () => { active = false; };
  }, [userId]);

  useEffect(() => {
    if (challenges.length > 0) return;
    let active = true;
    getChallenge()
      .then((catalog) => { if (active) setChallenges(catalog); })
      .catch((error) => {
        console.warn('Catalogo delle sfide non disponibile:', error);
        if (active) setHasFailed(true);
      });
    return () => { active = false; };
  }, [challenges.length, setChallenges]);

  const challenge = challenges.find((candidate) => candidate.id === daily?.challengeId);
  // Il segnaposto tiene il posto della scheda, così la pagina non si sposta quando arriva.
  if (!hasFailed && (!daily || challenges.length === 0)) return <div aria-hidden="true" className="bv-skeleton-block board-card-loading" />;
  if (!daily || !challenge) return null;

  const isSolved = daily.solvedDays.includes(daily.day);
  const streak = getDailyStreak(daily.solvedDays, daily.day);
  const Icon = isSolved ? CalendarCheck : CalendarDays;

  return (
    <Link href={challengeHref(challenge)} className="board-card bv-glass bv-card">
      <MiniBoard fen={challenge.fen} className="board-card-board" />
      <span className="min-w-0">
        <span className="bv-eyebrow">
          <Icon aria-hidden="true" className="h-4 w-4 text-[var(--bv-primary)]" />
          {t.dailyTitle}
        </span>
        <span className="mt-1 block text-2xl font-bold tracking-tight">{localizeChallenge(challenge, language).title}</span>
        <span className="mt-1 block text-base text-[var(--bv-muted)]">
          {isSolved ? t.dailySolved : formatText(t.mateIn, { n: challenge.number_moves })}
          {streak > 0 && ` · ${formatText(t.dailyStreak, { n: streak })}`}
        </span>
      </span>
    </Link>
  );
}
