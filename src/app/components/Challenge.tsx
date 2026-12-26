"use client";

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  CheckCircle2,
  CircleHelp,
  LockKeyhole,
  Target,
} from 'lucide-react';
import { formatText } from '../../lib/formatText';
import { challengeHref } from './challengeHref';
import { DIFFICULTY_LABELS } from './challengeLabels';
import DailyChallengeCard from './DailyChallengeCard';
import MiniBoard from './MiniBoard';
import NavBar from './NavBar';
import PageBand from './PageBand';
import { usePieceContext } from './PieceContext';
import SiteFooter from './SiteFooter';
import {
  getChallenge,
  localizeChallenge,
  type ChallengeDifficulty,
  type ChessChallenge,
} from '../../../services/challenge';
import { getChallengeComplete } from '../../../services/challengeComplete';

type DifficultyFilter = 'all' | ChallengeDifficulty;

const difficultyDetails: Record<ChallengeDifficulty, { badge: string; dot: string }> = {
  beginner: {
    badge: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-400/15 dark:text-emerald-200',
    dot: 'bg-emerald-500',
  },
  intermediate: {
    badge: 'bg-sky-100 text-sky-800 dark:bg-sky-400/15 dark:text-sky-200',
    dot: 'bg-sky-500',
  },
  advanced: {
    badge: 'bg-amber-100 text-amber-800 dark:bg-amber-400/15 dark:text-amber-200',
    dot: 'bg-amber-500',
  },
  expert: {
    badge: 'bg-rose-100 text-rose-800 dark:bg-rose-400/15 dark:text-rose-200',
    dot: 'bg-rose-500',
  },
};

const filters: DifficultyFilter[] = ['all', 'beginner', 'intermediate', 'advanced', 'expert'];

export default function Challenge() {
  const {
    challenges,
    setChallenges,
    completedChallenges,
    setCompletedChallenges,
    user,
    t,
    darkMode,
    language,
  } = usePieceContext();
  const [filter, setFilter] = useState<DifficultyFilter>('all');
  const [isLoading, setIsLoading] = useState(challenges.length === 0);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (challenges.length > 0) {
      setIsLoading(false);
      return;
    }

    let active = true;
    setIsLoading(true);
    getChallenge()
      .then((catalog) => {
        if (active) setChallenges(catalog);
      })
      .catch(() => {
        if (active) setError('challengeLoadError');
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [challenges.length, setChallenges]);

  useEffect(() => {
    if (!user) {
      setCompletedChallenges([]);
      return;
    }

    let active = true;
    getChallengeComplete()
      .then((completed) => {
        if (active) setCompletedChallenges(completed);
      })
      .catch(() => {
        if (active) setError('challengeCompletedError');
      });

    return () => {
      active = false;
    };
  }, [setCompletedChallenges, user]);

  const completedIds = useMemo(
    () => new Set(completedChallenges.map((completed) => completed.challenge_id)),
    [completedChallenges],
  );

  const orderedChallenges = useMemo(
    () =>
      ([...challenges] as ChessChallenge[]).sort(
        (first, second) =>
          (first.sort_order ?? first.id) - (second.sort_order ?? second.id),
      ),
    [challenges],
  );

  const visibleChallenges = useMemo(
    () =>
      filter === 'all'
        ? orderedChallenges
        : orderedChallenges.filter((challenge) => challenge.difficulty === filter),
    [filter, orderedChallenges],
  );

  const completedCount = orderedChallenges.filter((challenge) => completedIds.has(challenge.id)).length;
  const progress = orderedChallenges.length
    ? Math.round((completedCount / orderedChallenges.length) * 100)
    : 0;
  const nextChallenge = orderedChallenges.find((challenge) => !completedIds.has(challenge.id));

  return (
    <div className="bv-page">
      <div className="bv-nav-slot on-band">
        <NavBar current={-1} />
      </div>

      <main
        className="bv-page-with-nav min-h-screen text-[var(--bv-text)]"
      >
        <PageBand title={t.challenge} lead={t.challengeDescription} piece="Q" width="">
          <div className="mt-5 w-full max-w-sm">
              <div className="mb-2 flex items-center justify-between text-base">
                <span className="font-semibold">{t.challengeProgress}</span>
                <span className="font-bold tabular-nums">{completedCount}/{orderedChallenges.length}</span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-[var(--bv-line)]">
                <div
                  role="progressbar"
                  aria-label={t.challengeProgress}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={progress}
                  className="h-full bg-[var(--bv-primary)] transition-[width] duration-500"
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>
        </PageBand>
        <div className="bv-shell py-8 sm:py-10">

          <div className="feature-grid mb-8">
            <DailyChallengeCard />
            {nextChallenge && !isLoading && (
              <Link href={challengeHref(nextChallenge)} className="board-card bv-glass bv-card">
                <MiniBoard fen={nextChallenge.fen} className="board-card-board" />
                <span className="min-w-0">
                  <span className="bv-eyebrow">
                    <Target aria-hidden="true" className="h-4 w-4 text-[var(--bv-primary)]" />
                    {t.challengeNext}
                  </span>
                  <span className="mt-1 block text-2xl font-bold tracking-tight">{localizeChallenge(nextChallenge, language).title}</span>
                  <span className="mt-1 block text-base text-[var(--bv-muted)]">{formatText(t.mateIn, { n: nextChallenge.number_moves })}</span>
                </span>
              </Link>
            )}
          </div>

          <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2 overflow-x-auto pb-1" role="group" aria-label={t.challengeFilter}>
              {filters.map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => setFilter(item)}
                  aria-pressed={filter === item}
                  className={`whitespace-nowrap rounded-xl border px-4 py-2 text-base font-semibold transition-colors ${
                    filter === item
                      ? 'border-[var(--bv-primary)] bg-[var(--bv-primary)] text-[var(--bv-on-primary)]'
                      : 'border-[var(--bv-line-strong)] bg-[var(--bv-surface)] text-[var(--bv-muted)] hover:text-[var(--bv-text)]'
                  }`}
                >
                  {item === 'all' ? t.filterAll : t[DIFFICULTY_LABELS[item]]}
                </button>
              ))}
            </div>
            <p className={`text-sm ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}>
              {formatText(t.challengeCount, { n: visibleChallenges.length })}
            </p>
          </div>

          {isLoading ? (
            <ChallengeSkeleton />
          ) : error && orderedChallenges.length === 0 ? (
            <div className={`rounded-3xl border p-10 text-center ${darkMode ? 'border-rose-400/20 bg-rose-400/5' : 'border-rose-100 bg-white/80'}`}>
              <CircleHelp className="mx-auto mb-4 h-10 w-10 text-rose-500" />
              <p className="font-semibold text-[var(--bv-danger)]">{t[error]}</p>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="bv-button-primary mt-5"
              >
                {t.retry}
              </button>
            </div>
          ) : (
            visibleChallenges.length > 0 ? (
              <div className="grid gap-5 lg:grid-cols-2">
                {visibleChallenges.map((challenge) => (
                  <ChallengeCard
                    key={challenge.id}
                    challenge={challenge}
                    isCompleted={completedIds.has(challenge.id)}
                  />
                ))}
              </div>
            ) : (
              <div className={`rounded-3xl border p-8 text-center ${darkMode ? 'border-white/10 bg-slate-900/80 text-slate-300' : 'border-white bg-white/80 text-slate-600'}`}>
                {t.challengeNone}
              </div>
            )
          )}

          {!user && !isLoading && (
            <div className={`mt-7 flex items-start gap-3 rounded-2xl border p-4 text-sm ${darkMode ? 'border-amber-300/20 bg-amber-300/5 text-amber-100' : 'border-amber-200 bg-amber-50 text-amber-900'}`}>
              <LockKeyhole className="mt-0.5 h-5 w-5 shrink-0" />
              <p>{t.challengeGuestNote}</p>
            </div>
          )}
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}

function ChallengeCard({
  challenge,
  isCompleted,
}: {
  challenge: ChessChallenge;
  isCompleted: boolean;
}) {
  const { t, language } = usePieceContext();
  const { title, description, theme } = localizeChallenge(challenge, language);
  const difficulty = difficultyDetails[challenge.difficulty] ?? difficultyDetails.beginner;

  return (
    <Link
      href={challengeHref(challenge)}
      className="puzzle-card bv-glass bv-card"
    >
      <MiniBoard fen={challenge.fen} className="puzzle-card-board" />
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className={`inline-flex items-center gap-2 rounded-md px-2.5 py-1 text-sm font-semibold ${difficulty.badge}`}>
          <span className={`h-1.5 w-1.5 rounded-full ${difficulty.dot}`} />
          {t[DIFFICULTY_LABELS[challenge.difficulty] ?? DIFFICULTY_LABELS.beginner]}
        </span>
          <span className="text-sm text-[var(--bv-muted)]">{theme}</span>
        {isCompleted && (
          <CheckCircle2 className="ml-auto h-6 w-6 text-[var(--bv-primary)]" aria-label={t.challengeDone} />
        )}
      </div>

        <h2 className="mt-2 text-xl font-bold tracking-tight">
        {challenge.sort_order ?? challenge.id}. {title}
      </h2>
        <p className="mt-1 line-clamp-3 flex-1 text-base leading-6 text-[var(--bv-muted)]">
        {description}
      </p>

        <div className="mt-3 flex flex-wrap items-baseline justify-between gap-x-4 text-base">
        <span className="font-semibold">{formatText(t.mateIn, { n: challenge.number_moves })}</span>
        <span className="tabular-nums text-[var(--bv-muted)]">Rating {challenge.rating}</span>
      </div>
      </div>
    </Link>
  );
}

function ChallengeSkeleton() {
  const { t } = usePieceContext();
  return (
    <div className="grid gap-5 lg:grid-cols-2" aria-label={t.loading}>
      {Array.from({ length: 6 }).map((_, index) => (
        <div key={index} className="bv-skeleton-block h-56 rounded-2xl" />
      ))}
    </div>
  );
}
