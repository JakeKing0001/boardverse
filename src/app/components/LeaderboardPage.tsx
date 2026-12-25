"use client";

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { getLeaderboard, type Leaderboard, type LeaderboardRow } from '../../../services/players';
import { formatText } from '../../lib/formatText';
import NavBar from './NavBar';
import { usePieceContext } from './PieceContext';

/** Classifica Elo di tutti i giocatori con profilo pubblico, oppure solo tra amici. */
export default function LeaderboardPage() {
  const { t, user, allUsers } = usePieceContext();
  const [onlyFriends, setOnlyFriends] = useState(false);
  const [leaderboard, setLeaderboard] = useState<Leaderboard | null>(null);
  const [hasError, setHasError] = useState(false);
  const userId = user?.id;

  const load = useCallback(() => {
    let active = true;
    setLeaderboard(null);
    setHasError(false);
    getLeaderboard(onlyFriends)
      .then((data) => { if (active) setLeaderboard(data); })
      .catch((error) => {
        console.error('Unable to load the leaderboard:', error);
        if (active) setHasError(true);
      });
    return () => { active = false; };
  }, [onlyFriends]);

  useEffect(() => (userId ? load() : undefined), [load, userId]);

  const renderRow = (row: LeaderboardRow) => {
    const isMe = row.id === userId;
    return (
      <tr key={row.id} aria-current={isMe ? 'true' : undefined} className={`border-t border-[var(--bv-line)] ${isMe ? 'bg-[var(--bv-surface-muted)] font-bold' : ''}`}>
        <td className="w-12 py-3 pl-4 text-lg tabular-nums sm:w-16 sm:pl-6">{row.position}</td>
        <th scope="row" className="max-w-0 py-3 text-left font-semibold">
          <Link href={`/player/${row.id}`} className="flex items-center gap-3 underline-offset-4 hover:underline">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={allUsers.find(({ id }) => id === row.id)?.avatar || '/default_avatar.png'}
              alt=""
              className="h-9 w-9 shrink-0 rounded-full object-cover"
            />
            <span className="truncate">{row.username}{isMe && ` (${t.you.toLowerCase()})`}</span>
          </Link>
        </th>
        <td className="py-3 pl-3 text-right text-lg font-bold tabular-nums">{row.rating}</td>
        <td className="whitespace-nowrap py-3 pl-3 pr-4 text-right tabular-nums text-[var(--bv-muted)] sm:pr-6">
          {row.wins}<span aria-hidden="true">/</span>{row.draws}<span aria-hidden="true">/</span>{row.losses}
        </td>
      </tr>
    );
  };

  const renderTab = (friendsOnly: boolean, label: string) => (
    <button
      type="button"
      aria-pressed={onlyFriends === friendsOnly}
      onClick={() => setOnlyFriends(friendsOnly)}
      className={`flex-1 py-3 font-semibold ${onlyFriends === friendsOnly ? 'border-b-2 border-[var(--bv-primary)]' : 'text-[var(--bv-muted)]'}`}
    >
      {label}
    </button>
  );

  const missingNote = !leaderboard || leaderboard.me ? null
    : leaderboard.hasPlayed ? t.leaderboardNotPublic : t.leaderboardNotPlayed;
  // Chi è oltre il centesimo posto trova la propria riga in fondo.
  const ownRow = leaderboard?.me && !leaderboard.players.some(({ id }) => id === userId) ? leaderboard.me : null;

  return (
    <div className="bv-page">
      <div className="bv-nav-slot">
        <NavBar current={5} />
      </div>

      <main className="bv-page-with-nav min-h-screen">
        <div className="bv-shell max-w-3xl py-10 sm:py-14">
          <h1 className="bv-page-title">{t.leaderboard}</h1>
          <p className="bv-lead mt-3">{user ? t.leaderboardIntro : t.leaderboardLogin}</p>
          {!user && <Link href="/login" className="bv-button-primary mt-6">{t.signin}</Link>}

          {user && (
            <>
              <div className="bv-tabs mt-8">
                {renderTab(false, t.leaderboardAll)}
                {renderTab(true, t.leaderboardFriends)}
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
                        <th scope="col" className="py-3 pl-4 text-left font-semibold sm:pl-6"><abbr title={t.statsRanking} className="no-underline">#</abbr></th>
                        <th scope="col" className="w-full py-3 text-left font-semibold">{t.playerTitle}</th>
                        <th scope="col" className="py-3 pl-3 text-right font-semibold">Elo</th>
                        <th scope="col" className="py-3 pl-3 pr-4 text-right font-semibold sm:pr-6">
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
    </div>
  );
}
