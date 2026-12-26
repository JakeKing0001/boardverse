"use client";

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { getLeaderboard, type Leaderboard, type LeaderboardRow } from '../../../services/players';
import { formatText } from '../../lib/formatText';
import { TIME_CATEGORIES, type TimeCategory } from '../../lib/timeCategory';
import Avatar from './Avatar';
import NavBar from './NavBar';
import PageBand from './PageBand';
import { usePieceContext } from './PieceContext';
import SiteFooter from './SiteFooter';

const RANGE: Record<TimeCategory, string> = { quick: 'quickRange', standard: 'standardRange', daily: 'dailyRange' };

/** Una classifica Elo per tipo di partita: tutti i profili pubblici, oppure solo gli amici. */
export default function LeaderboardPage({ initialCategory }: { initialCategory: TimeCategory }) {
  const { t, user, allUsers } = usePieceContext();
  const [category, setCategory] = useState(initialCategory);
  const [onlyFriends, setOnlyFriends] = useState(false);
  const [leaderboard, setLeaderboard] = useState<Leaderboard | null>(null);
  const [hasError, setHasError] = useState(false);
  const userId = user?.id;

  const load = useCallback(() => {
    let active = true;
    setLeaderboard(null);
    setHasError(false);
    getLeaderboard(category, onlyFriends)
      .then((data) => { if (active) setLeaderboard(data); })
      .catch((error) => {
        console.error('Unable to load the leaderboard:', error);
        if (active) setHasError(true);
      });
    return () => { active = false; };
  }, [category, onlyFriends]);

  useEffect(() => (userId ? load() : undefined), [load, userId]);

  const renderRow = (row: LeaderboardRow) => {
    const isMe = row.id === userId;
    return (
      <tr key={row.id} aria-current={isMe ? 'true' : undefined} className={`border-t border-[var(--bv-line)] ${isMe ? 'bg-[var(--bv-surface-muted)] font-bold' : ''}`}>
        <td className="py-3 pl-3 pr-3 sm:pl-6 sm:pr-4">
          <span className={`rank-square ${row.position <= 3 ? `rank-square-${row.position}` : ''}`}>{row.position}</span>
        </td>
        <th scope="row" className="max-w-0 py-3 text-left font-semibold">
          <Link href={`/player/${row.id}`} className="flex items-center gap-3 underline-offset-4 hover:underline">
            <Avatar src={allUsers.find(({ id }) => id === row.id)?.avatar} name={row.username} size={36} className="h-9 w-9 shrink-0 rounded-lg object-cover" />
            <span className="truncate">{row.username}{isMe && ` (${t.you.toLowerCase()})`}</span>
          </Link>
        </th>
        <td className="py-3 pl-3 text-right text-lg font-bold tabular-nums max-[359px]:pr-4">{row.rating}</td>
        <td className="whitespace-nowrap py-3 pl-3 pr-4 text-right tabular-nums text-[var(--bv-muted)] max-[359px]:hidden sm:pr-6">
          {row.wins}<span aria-hidden="true">/</span>{row.draws}<span aria-hidden="true">/</span>{row.losses}
        </td>
      </tr>
    );
  };

  const missingNote = !leaderboard || leaderboard.me ? null
    : leaderboard.hasPlayed ? t.leaderboardNotPublic : t.leaderboardNotPlayed;
  // Chi è oltre il centesimo posto trova la propria riga in fondo.
  const ownRow = leaderboard?.me && !leaderboard.players.some(({ id }) => id === userId) ? leaderboard.me : null;

  return (
    <div className="bv-page">
      <div className="bv-nav-slot on-band">
        <NavBar current={5} />
      </div>

      <main className="bv-page-with-nav min-h-screen">
        <PageBand title={t.leaderboard} lead={user ? t.leaderboardIntro : t.leaderboardLogin} piece="Q">
          {!user && <Link href="/login" className="bv-button-primary mt-5">{t.signin}</Link>}
        </PageBand>
        <div className="bv-shell max-w-3xl py-8 sm:py-10">

          {user && (
            <>
              <div className="bv-tabs">
                {TIME_CATEGORIES.map((id) => (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={category === id}
                    onClick={() => setCategory(id)}
                    className="flex-1 px-2 py-2.5"
                  >
                    {t[id]}
                  </button>
                ))}
              </div>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-x-6">
                <p className="text-[var(--bv-muted)]">{t[RANGE[category]]}</p>
                <label className="flex min-h-11 cursor-pointer items-center gap-2 font-semibold">
                  <input
                    type="checkbox"
                    checked={onlyFriends}
                    onChange={(event) => setOnlyFriends(event.target.checked)}
                    className="h-5 w-5 accent-[var(--bv-primary)]"
                  />
                  {t.leaderboardOnlyFriends}
                </label>
              </div>
              {hasError && (
                <div className="mt-6">
                  <p role="alert" className="font-semibold text-[var(--bv-danger)]">{t.leaderboardError}</p>
                  <button type="button" onClick={load} className="bv-button-ghost mt-3">{t.retry}</button>
                </div>
              )}
              {!hasError && !leaderboard && <p role="status" className="mt-6">{t.loading}</p>}
              {missingNote && <p className="mt-6">{missingNote}</p>}
              {leaderboard && leaderboard.players.length === 0 && (
                <p className="mt-6 text-[var(--bv-muted)]">{t.leaderboardEmpty}</p>
              )}
              {leaderboard && leaderboard.players.length > 0 && (
                <div className="bv-glass mt-6 overflow-hidden rounded-xl">
                  <table className="w-full table-auto">
                    <caption className="sr-only">{t.leaderboard}</caption>
                    <thead className="text-sm text-[var(--bv-muted)]">
                      <tr>
                        <th scope="col" className="py-3 pl-3 pr-3 text-center font-semibold sm:pl-6 sm:pr-4"><abbr title={t.statsRanking} className="no-underline">#</abbr></th>
                        <th scope="col" className="w-full py-3 text-left font-semibold">{t.playerTitle}</th>
                        <th scope="col" className="py-3 pl-3 text-right font-semibold max-[359px]:pr-4">Elo</th>
                        <th scope="col" className="py-3 pl-3 pr-4 text-right font-semibold max-[359px]:hidden sm:pr-6">
                          <abbr title={`${t.wins}/${t.draws}/${t.losses}`} className="no-underline">{t.leaderboardRecord}</abbr>
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {leaderboard.players.map(renderRow)}
                      {ownRow && renderRow(ownRow)}
                    </tbody>
                  </table>
                </div>
              )}
              {leaderboard && leaderboard.total > leaderboard.players.length && (
                <p className="mt-3 text-sm text-[var(--bv-muted)]">
                  {formatText(t.leaderboardShown, { n: leaderboard.players.length, total: leaderboard.total })}
                </p>
              )}
            </>
          )}
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
