"use client";

import { ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { getFinishedGames } from '../../../services/games';
import { formatDuration } from '../../lib/formatText';
import { describeOutcome } from '../../lib/outcomeText';
import type { GameCursor, GameSummary } from '../../types/domain';
import Avatar from './Avatar';
import NavBar from './NavBar';
import PageBand from './PageBand';
import { chessboardUrl } from './OnlineGamePanel';
import { usePieceContext } from './PieceContext';
import SiteFooter from './SiteFooter';

/** Partite online finite: ognuna si riapre sulla scacchiera, con mosse e analisi. */
export default function MyGames() {
  const { t, user, allUsers, language } = usePieceContext();
  const [games, setGames] = useState<GameSummary[]>([]);
  const [nextCursor, setNextCursor] = useState<GameCursor | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const userId = user?.id;

  const loadGames = useCallback(async (before?: GameCursor | null) => {
    setStatus('loading');
    try {
      const page = await getFinishedGames(before);
      setGames((current) => (before ? [...current, ...page.games] : page.games));
      setNextCursor(page.nextCursor);
      setStatus('ready');
    } catch (error) {
      console.error('Unable to load finished games:', error);
      setStatus('error');
    }
  }, []);

  useEffect(() => {
    if (userId) void loadGames();
  }, [loadGames, userId]);

  const dateFormat = new Intl.DateTimeFormat(language, { dateStyle: 'medium', timeStyle: 'short' });
  const changeFormat = new Intl.NumberFormat(language, { signDisplay: 'exceptZero' });

  const renderGame = (game: GameSummary) => {
    const playedWhite = game.host_id === userId;
    const opponent = allUsers.find(({ id }) => id === (playedWhite ? game.guest_id : game.host_id));
    const opponentName = opponent?.username || (playedWhite ? t.black : t.white);
    const ownName = user?.username || (playedWhite ? t.white : t.black);
    const isDraw = game.result === 'draw';
    const hasWon = game.result === (playedWhite ? 'white' : 'black');
    const change = playedWhite ? game.host_rating_change : game.guest_rating_change;

    return (
      <li key={game.id}>
        <Link href={chessboardUrl(game)} className="flex items-center gap-3 px-4 py-4 hover:bg-[var(--bv-surface-muted)] sm:px-5">
          <Avatar src={opponent?.avatar} name={opponentName} size={44} className="h-11 w-11 shrink-0 rounded-lg object-cover" />
          <span className="min-w-0 flex-1">
            <span className="flex flex-wrap items-baseline gap-x-2">
              <strong className="truncate text-lg">{opponentName}</strong>
              <span className={`font-semibold ${isDraw ? 'text-[var(--bv-muted)]' : hasWon ? 'text-[var(--bv-primary)]' : 'text-[var(--bv-danger)]'}`}>
                {isDraw ? t.drawTitle : hasWon ? t.youWon : t.youLost}
              </span>
              {typeof change === 'number' && (
                <span className="tabular-nums text-[var(--bv-muted)]">
                  <span className="sr-only">{t.rating} </span>
                  {changeFormat.format(change)}
                </span>
              )}
            </span>
            {game.end_reason && game.result && (
              <span className="block">
                {describeOutcome(
                  t,
                  { result: game.result, reason: game.end_reason },
                  playedWhite ? ownName : opponentName,
                  playedWhite ? opponentName : ownName,
                )}
              </span>
            )}
            <span className="block text-sm text-[var(--bv-muted)]">
              {playedWhite ? t.playedWhite : t.playedBlack} · {formatDuration(game.time, t.dayLetter)} · {dateFormat.format(new Date(game.created_at))}
            </span>
          </span>
          <ChevronRight aria-hidden="true" className="h-5 w-5 shrink-0 text-[var(--bv-muted)]" />
        </Link>
      </li>
    );
  };

  return (
    <div className="bv-page">
      <div className="bv-nav-slot on-band">
        <NavBar current={-1} />
      </div>

      <main className="bv-page-with-nav min-h-screen pb-12">
        <PageBand title={t.myGames} lead={user ? t.myGamesIntro : t.myGamesLogin} piece="B">
          {!user && <Link href="/login" className="bv-button-primary mt-5">{t.signin}</Link>}
        </PageBand>
        <div className="bv-shell max-w-3xl py-8 sm:py-10">
          {user && games.length > 0 && (
            <ul aria-label={t.myGames} className="bv-glass divide-y divide-[var(--bv-line)] overflow-hidden rounded-xl">
              {games.map(renderGame)}
            </ul>
          )}
          {user && status === 'ready' && games.length === 0 && (
            <div className="bv-glass rounded-xl p-6">
              <p className="text-lg font-semibold">{t.myGamesEmpty}</p>
              <Link href="/online" className="bv-button-primary mt-4">{t.onlineMode}</Link>
            </div>
          )}
          {user && status === 'loading' && <p role="status" className="text-[var(--bv-muted)]">{t.loading}</p>}
          {user && status === 'error' && (
            <div className={games.length > 0 ? 'mt-8' : ''}>
              <p role="alert" className="font-semibold text-[var(--bv-danger)]">{t.gameSearchError}</p>
              <button type="button" onClick={() => loadGames(nextCursor)} className="bv-button-ghost mt-3">{t.retry}</button>
            </div>
          )}
          {user && status === 'ready' && nextCursor && (
            <button type="button" onClick={() => loadGames(nextCursor)} className="bv-button-ghost mt-5 w-full">{t.loadMore}</button>
          )}
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
