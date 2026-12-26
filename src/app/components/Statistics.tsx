"use client";

import { useEffect, useMemo, useState, type ComponentType, type ReactNode } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { formatText } from '../../lib/formatText';
import NavBar from './NavBar';
import PageBand from './PageBand';
import { usePieceContext } from './PieceContext';
import SiteFooter from './SiteFooter';
import {
  emptyStatistics,
  getStatistics,
  type UserStatistics,
} from '../../../services/statistics';

interface ProgressPoint {
  month: string;
  partite: number;
  vittorie: number;
}

interface WeeklyPoint {
  day: string;
  partite: number;
}

const chartLoading = () => <div className="bv-skeleton-block h-[280px] rounded-xl" />;

const ProgressChart = dynamic(
  () => import('./charts/StatisticsCharts').then((module) => module.ProgressChart),
  { ssr: false, loading: chartLoading },
) as ComponentType<{ data: ProgressPoint[]; darkMode: boolean; matchesLabel: string; winsLabel: string }>;

const WeeklyActivityChart = dynamic(
  () => import('./charts/StatisticsCharts').then((module) => module.WeeklyActivityChart),
  { ssr: false, loading: chartLoading },
) as ComponentType<{ data: WeeklyPoint[]; darkMode: boolean; matchesLabel: string }>;

export default function Statistics() {
  const { user, t, darkMode, language } = usePieceContext();
  const [stats, setStats] = useState<UserStatistics>(emptyStatistics);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) {
      setStats(emptyStatistics);
      setIsLoading(false);
      return;
    }

    let active = true;
    setIsLoading(true);
    setError(null);

    getStatistics()
      .then((data) => {
        if (active) setStats(data);
      })
      .catch(() => {
        if (active) setError('statsLoadError');
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [user]);

  const locale = language || 'it';
  const progressData = useMemo<ProgressPoint[]>(
    () =>
      stats.monthly.map((item) => ({
        month: new Intl.DateTimeFormat(locale, { month: 'short' }).format(
          new Date(`${item.period}-01T12:00:00`),
        ),
        partite: item.matches,
        vittorie: item.wins,
      })),
    [locale, stats.monthly],
  );

  const weeklyData = useMemo<WeeklyPoint[]>(
    () =>
      stats.weekly.map((item) => ({
        day: new Intl.DateTimeFormat(locale, { weekday: 'short' }).format(
          new Date(`${item.day}T12:00:00`),
        ),
        partite: item.matches,
      })),
    [locale, stats.weekly],
  );

  const number = new Intl.NumberFormat(locale);
  // Gli stessi colori delle linee in `charts/StatisticsCharts.tsx`.
  const matchesColor = darkMode ? '#d2966f' : '#a0694a';
  const winsColor = darkMode ? '#74cfa6' : '#17704f';
  const results = [
    { name: t.wins, value: stats.wins, color: winsColor },
    { name: t.draws, value: stats.draws, color: darkMode ? '#8b9b93' : '#9aa8a0' },
    { name: t.losses, value: stats.losses, color: matchesColor },
  ];
  const winRate = stats.matchesPlayed > 0
    ? Math.round((stats.wins / stats.matchesPlayed) * 100)
    : 0;

  const details = [
    { label: t.statsStreak, value: number.format(stats.currentWinStreak), note: formatText(t.statsStreakNote, { n: stats.bestWinStreak }) },
    { label: t.statsDuration, value: formatDuration(stats.averageGameDurationSeconds), note: t.statsDurationNote },
    { label: t.challenge, value: number.format(stats.challengesCompleted), note: t.statsSolvedNote },
    { label: t.statsXp, value: number.format(stats.experiencePoints), note: formatText(t.statsChallengesNote, { n: stats.challengesCompleted }) },
  ];

  return (
    <div className="bv-page">
      <div className="bv-nav-slot on-band">
        <NavBar current={2} />
      </div>

      <main
        className="bv-page-with-nav min-h-screen pb-10 text-[var(--bv-text)]"
      >
        <PageBand title={t.statistics} lead={t.statsIntro} piece="B" width="">
          {user && <Link href="/games" className="bv-button-ghost mt-5">{t.myGames}</Link>}
        </PageBand>
        <div className="bv-shell py-8 sm:py-10">
          {!user ? (
            <LoginState />
          ) : isLoading ? (
            <StatisticsSkeleton />
          ) : error ? (
            <ErrorState message={t[error]} />
          ) : (
            <>
              <h2 className="mb-3 text-xl font-bold">{t.rating}</h2>
              <dl className="bv-figures">
                {stats.ratings.map(({ category, rating, position, total }) => (
                  <div key={category}>
                    <dt className="font-semibold text-[var(--bv-muted)]">{t[category]}</dt>
                    <dd className="mt-1 text-2xl font-bold tabular-nums min-[400px]:text-3xl sm:text-4xl">{rating}</dd>
                    <dd className="mt-1">
                      <Link
                        href={`/leaderboard?category=${category}`}
                        aria-label={position ? `${t.statsRanking}, ${t[category]}: ${position}/${total}` : `${t.leaderboard}, ${t[category]}`}
                        className="tabular-nums underline decoration-1 underline-offset-4"
                      >
                        {position ? `${position}/${total}` : t.leaderboard}
                      </Link>
                    </dd>
                  </div>
                ))}
              </dl>

              <section aria-labelledby="stats-results" className="bv-glass mt-6 rounded-xl p-5 sm:p-6">
                <h2 id="stats-results" className="text-xl font-bold">{t.statsResults}</h2>
                <p className="mt-1 text-[var(--bv-muted)]">
                  {t.matchesPlayed}: {number.format(stats.matchesPlayed)}
                </p>
                {/* I numeri sono scritti sotto: per i lettori di schermo la barra è un doppione. */}
                <div aria-hidden="true" className="result-bar mt-4">
                  {results.map(({ name, value, color }) => value > 0 && (
                    <span key={name} style={{ flexGrow: value, backgroundColor: color }} />
                  ))}
                </div>
                <dl className="mt-4 grid gap-x-5 min-[360px]:grid-cols-2 gap-y-4 sm:grid-cols-4">
                  {results.map(({ name, value, color }) => (
                    <div key={name}>
                      <dt className="flex items-center gap-2 text-[var(--bv-muted)]">
                        <span aria-hidden="true" className="h-3 w-3 rounded-sm" style={{ backgroundColor: color }} />
                        {name}
                      </dt>
                      <dd className="text-2xl font-bold tabular-nums">{number.format(value)}</dd>
                    </div>
                  ))}
                  <div>
                    <dt className="text-[var(--bv-muted)]">{t.statsWinRate}</dt>
                    <dd className="text-2xl font-bold tabular-nums">{winRate}%</dd>
                  </div>
                </dl>
              </section>

              <div className="mt-6 grid gap-6 lg:grid-cols-[1.35fr_1fr]">
                <ChartCard title={t.statsSixMonths} description={t.statsSixMonthsNote}>
                  <ul className="mb-3 flex flex-wrap gap-x-5 gap-y-1">
                    {[{ name: t.matchesPlayed, color: matchesColor }, { name: t.wins, color: winsColor }].map(({ name, color }) => (
                      <li key={name} className="flex items-center gap-2">
                        <span aria-hidden="true" className="h-1 w-5 rounded-sm" style={{ backgroundColor: color }} />
                        {name}
                      </li>
                    ))}
                  </ul>
                  <ProgressChart data={progressData} darkMode={darkMode} matchesLabel={t.matchesPlayed} winsLabel={t.wins} />
                </ChartCard>
                <ChartCard title={t.statsSevenDays} description={t.statsSevenDaysNote}>
                  <WeeklyActivityChart data={weeklyData} darkMode={darkMode} matchesLabel={t.matchesPlayed} />
                </ChartCard>
              </div>

              <dl className="bv-figures bv-figures-4 mt-6">
                {details.map(({ label, value, note }) => (
                  <div key={label}>
                    <dt className="font-semibold text-[var(--bv-muted)]">{label}</dt>
                    <dd className="mt-1 text-2xl font-bold tabular-nums">{value}</dd>
                    <dd className="mt-1 text-sm text-[var(--bv-muted)]">{note}</dd>
                  </div>
                ))}
              </dl>

              {stats.matchesPlayed === 0 && stats.challengesCompleted === 0 && (
                <div className="bv-glass mt-6 rounded-xl p-6">
                  <h2 className="text-xl font-bold">{t.statsEmptyTitle}</h2>
                  <p className="mt-2 text-[var(--bv-muted)]">{t.statsEmptyBody}</p>
                  <Link href="/challenge" className="bv-button-primary mt-4">
                    {t.challenge}
                  </Link>
                </div>
              )}
            </>
          )}
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}

function ChartCard({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return (
    <section className="bv-glass rounded-xl p-5 sm:p-6">
      <h2 className="text-xl font-bold">{title}</h2>
      <p className="mb-5 mt-1 text-[var(--bv-muted)]">{description}</p>
      {children}
    </section>
  );
}

function LoginState() {
  const { t } = usePieceContext();
  return (
    <section className="bv-glass rounded-xl p-6 sm:p-8">
      <h2 className="text-2xl font-bold">{t.statsLoginTitle}</h2>
      <p className="mt-2 max-w-prose text-[var(--bv-muted)]">{t.statsLoginBody}</p>
      <Link href="/login" className="bv-button-primary mt-5 px-6">{t.signin}</Link>
    </section>
  );
}

function ErrorState({ message }: { message: string }) {
  const { t } = usePieceContext();
  return (
    <section className="bv-glass rounded-xl p-6 sm:p-8">
      <p role="alert" className="font-semibold text-[var(--bv-danger)]">{message}</p>
      <button type="button" onClick={() => window.location.reload()} className="bv-button-primary mt-5">{t.retry}</button>
    </section>
  );
}

function StatisticsSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true">
      {['h-32', 'h-52', 'h-80'].map((height) => <div key={height} className={`bv-skeleton-block rounded-xl ${height}`} />)}
    </div>
  );
}

function formatDuration(totalSeconds: number) {
  if (!totalSeconds) return '0:00';
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}
