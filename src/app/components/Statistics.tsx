"use client";

import { useEffect, useMemo, useState, type ComponentType } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import {
  Activity,
  BarChart3,
  CircleEqual,
  Clock3,
  Flame,
  Gamepad2,
  RefreshCw,
  Sparkles,
  Target,
  TrendingUp,
  Trophy,
} from 'lucide-react';
import { formatText } from '../../lib/formatText';
import NavBar from './NavBar';
import { usePieceContext } from './PieceContext';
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

interface PerformancePoint {
  name: string;
  value: number;
  color: string;
}

interface WeeklyPoint {
  day: string;
  partite: number;
}

const chartLoading = () => <div className="h-[280px] animate-pulse rounded-2xl bg-slate-500/10" />;

const ProgressChart = dynamic(
  () => import('./charts/StatisticsCharts').then((module) => module.ProgressChart),
  { ssr: false, loading: chartLoading },
) as ComponentType<{ data: ProgressPoint[]; darkMode: boolean; matchesLabel: string; winsLabel: string }>;

const PerformancePieChart = dynamic(
  () => import('./charts/StatisticsCharts').then((module) => module.PerformancePieChart),
  { ssr: false, loading: chartLoading },
) as ComponentType<{ data: PerformancePoint[]; darkMode: boolean; emptyLabel: string }>;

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

  const performanceData = useMemo<PerformancePoint[]>(
    () => [
      { name: t.wins || 'Vittorie', value: stats.wins, color: darkMode ? '#74cfa6' : '#17704f' },
      { name: t.losses || 'Sconfitte', value: stats.losses, color: darkMode ? '#fb7185' : '#e11d48' },
      { name: t.draws || 'Pareggi', value: stats.draws, color: darkMode ? '#fbbf24' : '#d97706' },
    ],
    [darkMode, stats.draws, stats.losses, stats.wins, t.draws, t.losses, t.wins],
  );

  const winRate = stats.matchesPlayed > 0
    ? Math.round((stats.wins / stats.matchesPlayed) * 100)
    : 0;

  return (
    <div className="bv-page">
      <div className="bv-nav-slot">
        <NavBar current={2} />
      </div>

      <main
        className="bv-page-with-nav min-h-screen px-4 pb-10 text-[var(--bv-text)] sm:px-6"
      >
        <div className="mx-auto max-w-6xl py-10 sm:py-12">
          <header className="mb-8 flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h1 className="bv-page-title">{t.statistics}</h1>
              <p className="bv-lead mt-3">{t.statsIntro}</p>
              {user && <Link href="/games" className="bv-button-ghost mt-4">{t.myGames}</Link>}
            </div>
            {user && !isLoading && !error && (
              <table className="self-start text-base sm:self-auto">
                <caption className="pb-1 text-left text-[var(--bv-muted)]">{t.rating}</caption>
                <tbody>
                  {stats.ratings.map(({ category, rating, position, total }) => (
                    <tr key={category}>
                      <th scope="row" className="py-1 pr-5 text-left font-normal text-[var(--bv-muted)]">{t[category]}</th>
                      <td className="py-1 pr-5 text-right text-xl font-bold tabular-nums">{rating}</td>
                      <td className="py-1 text-right tabular-nums">
                        <Link
                          href={`/leaderboard?category=${category}`}
                          aria-label={position ? `${t.statsRanking}, ${t[category]}: ${position}/${total}` : `${t.leaderboard}, ${t[category]}`}
                          className="underline decoration-1 underline-offset-4"
                        >
                          {position ? `${position}/${total}` : t.leaderboard}
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </header>

          {!user ? (
            <LoginState darkMode={darkMode} />
          ) : isLoading ? (
            <StatisticsSkeleton darkMode={darkMode} />
          ) : error ? (
            <ErrorState message={t[error]} darkMode={darkMode} />
          ) : (
            <>
              <section className="mb-7 grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-label={t.statistics}>
                <StatCard
                  label={t.matchesPlayed || 'Partite giocate'}
                  value={stats.matchesPlayed.toLocaleString(locale)}
                  note={formatText(t.statsDrawsNote, { n: stats.draws })}
                  icon={Gamepad2}
                  accent="sky"
                  darkMode={darkMode}
                />
                <StatCard
                  label={t.wins || 'Vittorie'}
                  value={stats.wins.toLocaleString(locale)}
                  note={formatText(t.statsLossesNote, { n: stats.losses })}
                  icon={Trophy}
                  accent="emerald"
                  darkMode={darkMode}
                />
                <StatCard
                  label={t.statsWinRate}
                  value={`${winRate}%`}
                  note={t.statsWinRateNote}
                  icon={TrendingUp}
                  accent="amber"
                  darkMode={darkMode}
                />
                <StatCard
                  label={t.statsXp}
                  value={stats.experiencePoints.toLocaleString(locale)}
                  note={formatText(t.statsChallengesNote, { n: stats.challengesCompleted })}
                  icon={Sparkles}
                  accent="emerald"
                  darkMode={darkMode}
                />
              </section>

              <section className="mb-7 grid gap-6 lg:grid-cols-[1.35fr_1fr]">
                <ChartCard
                  title={t.statsSixMonths}
                  description={t.statsSixMonthsNote}
                  icon={BarChart3}
                  darkMode={darkMode}
                >
                  <ProgressChart data={progressData} darkMode={darkMode} matchesLabel={t.matchesPlayed} winsLabel={t.wins} />
                </ChartCard>

                <ChartCard
                  title={t.statsResults}
                  description={t.statsResultsNote}
                  icon={Target}
                  darkMode={darkMode}
                >
                  <PerformancePieChart data={performanceData} darkMode={darkMode} emptyLabel={t.statsNoData} />
                  <div className="mt-2 flex flex-wrap justify-center gap-4">
                    {performanceData.map((item) => (
                      <div key={item.name} className="flex items-center gap-2 text-sm">
                        <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: item.color }} />
                        <span>{item.name}</span>
                        <strong>{item.value}</strong>
                      </div>
                    ))}
                  </div>
                </ChartCard>
              </section>

              <section className="mb-7 grid gap-6 lg:grid-cols-[1.5fr_1fr]">
                <ChartCard
                  title={t.statsSevenDays}
                  description={t.statsSevenDaysNote}
                  icon={Activity}
                  darkMode={darkMode}
                >
                  <WeeklyActivityChart data={weeklyData} darkMode={darkMode} matchesLabel={t.matchesPlayed} />
                </ChartCard>

                <div className="grid gap-4 sm:grid-cols-3 lg:grid-cols-1">
                  <InsightCard
                    icon={Flame}
                    title={t.statsStreak}
                    value={String(stats.currentWinStreak)}
                    note={formatText(t.statsStreakNote, { n: stats.bestWinStreak })}
                    darkMode={darkMode}
                  />
                  <InsightCard
                    icon={Clock3}
                    title={t.statsDuration}
                    value={formatDuration(stats.averageGameDurationSeconds)}
                    note={t.statsDurationNote}
                    darkMode={darkMode}
                  />
                  <InsightCard
                    icon={CircleEqual}
                    title={t.challenge}
                    value={stats.challengesCompleted.toLocaleString(locale)}
                    note={t.statsSolvedNote}
                    darkMode={darkMode}
                  />
                </div>
              </section>

              {stats.matchesPlayed === 0 && stats.challengesCompleted === 0 && (
                <div className={`rounded-3xl border p-6 text-center ${darkMode ? 'border-emerald-400/20 bg-emerald-400/5' : 'border-emerald-200 bg-emerald-50'}`}>
                  <Target className="mx-auto mb-3 h-9 w-9 text-emerald-500" />
                  <h2 className="text-xl font-black">{t.statsEmptyTitle}</h2>
                  <p className={`mt-2 ${darkMode ? 'text-slate-300' : 'text-slate-600'}`}>{t.statsEmptyBody}</p>
                  <Link href="/challenge" className="bv-button-primary mt-4">
                    {t.challenge}
                  </Link>
                </div>
              )}
            </>
          )}
        </div>
      </main>
    </div>
  );
}

type Accent = 'sky' | 'emerald' | 'amber';

const accentClasses: Record<Accent, { icon: string; value: string }> = {
  sky: { icon: 'bg-sky-500/10 text-sky-500', value: 'text-sky-600 dark:text-sky-300' },
  emerald: { icon: 'bg-emerald-500/10 text-emerald-500', value: 'text-emerald-700 dark:text-emerald-300' },
  amber: { icon: 'bg-amber-500/10 text-amber-500', value: 'text-amber-700 dark:text-amber-300' },
};

function StatCard({
  label,
  value,
  note,
  icon: Icon,
  accent,
  darkMode,
}: {
  label: string;
  value: string;
  note: string;
  icon: typeof Gamepad2;
  accent: Accent;
  darkMode: boolean;
}) {
  const colors = accentClasses[accent];
  return (
    <article className={`bv-glass-soft bv-card rounded-3xl border p-5 shadow-sm ${darkMode ? 'border-white/10 bg-slate-900/80' : 'border-[var(--bv-line)] bg-white'}`}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className={`text-sm font-semibold ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}>{label}</p>
          <p className={`mt-2 text-3xl font-black tabular-nums ${colors.value}`}>{value}</p>
          <p className={`mt-1 text-xs ${darkMode ? 'text-slate-500' : 'text-slate-500'}`}>{note}</p>
        </div>
        <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-2xl ${colors.icon}`}>
          <Icon className="h-5 w-5" />
        </span>
      </div>
    </article>
  );
}

function ChartCard({
  title,
  description,
  icon: Icon,
  darkMode,
  children,
}: {
  title: string;
  description: string;
  icon: typeof Activity;
  darkMode: boolean;
  children: React.ReactNode;
}) {
  return (
    <article className={`bv-glass-soft bv-card rounded-3xl border p-5 shadow-sm sm:p-6 ${darkMode ? 'border-white/10 bg-slate-900/80' : 'border-[var(--bv-line)] bg-white'}`}>
      <div className="mb-5 flex items-start gap-3">
        <span className={`grid h-10 w-10 place-items-center rounded-xl ${darkMode ? 'bg-emerald-400/10 text-emerald-300' : 'bg-emerald-100 text-emerald-700'}`}>
          <Icon className="h-5 w-5" />
        </span>
        <div>
          <h2 className="font-black sm:text-lg">{title}</h2>
          <p className={`text-sm ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}>{description}</p>
        </div>
      </div>
      {children}
    </article>
  );
}

function InsightCard({
  icon: Icon,
  title,
  value,
  note,
  darkMode,
}: {
  icon: typeof Flame;
  title: string;
  value: string;
  note: string;
  darkMode: boolean;
}) {
  return (
    <article className={`bv-glass-soft bv-card flex items-center gap-4 rounded-3xl border p-5 ${darkMode ? 'border-white/10 bg-slate-900/80' : 'border-[var(--bv-line)] bg-white'}`}>
      <span className={`grid h-12 w-12 shrink-0 place-items-center rounded-2xl ${darkMode ? 'bg-amber-400/10 text-amber-300' : 'bg-amber-100 text-amber-700'}`}>
        <Icon className="h-6 w-6" />
      </span>
      <div>
        <p className={`text-sm font-semibold ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}>{title}</p>
        <p className="mt-0.5 text-xl font-black tabular-nums">{value}</p>
        <p className={`text-xs ${darkMode ? 'text-slate-500' : 'text-slate-500'}`}>{note}</p>
      </div>
    </article>
  );
}

function LoginState({ darkMode }: { darkMode: boolean }) {
  const { t } = usePieceContext();
  return (
    <div className={`rounded-3xl border p-10 text-center ${darkMode ? 'border-white/10 bg-slate-900/80' : 'border-[var(--bv-line)] bg-white'}`}>
      <BarChart3 className="mx-auto mb-4 h-12 w-12 text-emerald-500" />
      <h2 className="text-2xl font-black">{t.statsLoginTitle}</h2>
      <p className={`mx-auto mt-2 max-w-md ${darkMode ? 'text-slate-300' : 'text-slate-600'}`}>{t.statsLoginBody}</p>
      <Link href="/login" className="bv-button-primary mt-5 px-6">{t.signin}</Link>
    </div>
  );
}

function ErrorState({ message, darkMode }: { message: string; darkMode: boolean }) {
  const { t } = usePieceContext();
  return (
    <div className={`rounded-3xl border p-10 text-center ${darkMode ? 'border-rose-400/20 bg-rose-400/5' : 'border-rose-100 bg-white/85'}`}>
      <RefreshCw className="mx-auto mb-4 h-10 w-10 text-rose-500" />
      <p className="font-semibold text-rose-500">{message}</p>
      <button type="button" onClick={() => window.location.reload()} className="bv-button-primary mt-5">{t.retry}</button>
    </div>
  );
}

function StatisticsSkeleton({ darkMode }: { darkMode: boolean }) {
  return (
    <div className="space-y-6" aria-label="Caricamento statistiche">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <div key={index} className={`h-36 animate-pulse rounded-3xl border ${darkMode ? 'border-white/10 bg-slate-900' : 'border-[var(--bv-line)] bg-white'}`} />
        ))}
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        {Array.from({ length: 2 }).map((_, index) => (
          <div key={index} className={`h-96 animate-pulse rounded-3xl border ${darkMode ? 'border-white/10 bg-slate-900' : 'border-[var(--bv-line)] bg-white'}`} />
        ))}
      </div>
    </div>
  );
}

function formatDuration(totalSeconds: number) {
  if (!totalSeconds) return '0:00';
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}
