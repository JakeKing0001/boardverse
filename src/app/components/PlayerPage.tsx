"use client";

import { Ban, Flag } from 'lucide-react';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { sendFriendRequest } from '../../../services/friends';
import { getBlockedPlayers, unblockPlayer, type BlockedPlayer } from '../../../services/moderation';
import { getPlayerProfile, type PlayerGame, type PlayerProfile } from '../../../services/players';
import { formatDuration, formatText } from '../../lib/formatText';
import Avatar from './Avatar';
import BlockDialog from './BlockDialog';
import InviteDialog from './InviteDialog';
import NavBar from './NavBar';
import { useNotifications } from './Notifications';
import { usePieceContext } from './PieceContext';
import PresenceText from './PresenceText';
import ReportDialog from './ReportDialog';

const OWN_VISIBILITY: Record<string, string> = {
  public: 'ownProfilePublic',
  friends: 'ownProfileFriends',
  private: 'ownProfilePrivate',
};

/** Profilo di un giocatore, nei limiti delle sue impostazioni sulla privacy. */
export default function PlayerPage({ playerId }: { playerId: number }) {
  const { t, user, language, refreshSocial } = usePieceContext();
  const { inbox, answerRequest, refreshInbox } = useNotifications();
  const [player, setPlayer] = useState<PlayerProfile | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [blocked, setBlocked] = useState<BlockedPlayer | null>(null);
  const [openDialog, setOpenDialog] = useState<'invite' | 'report' | 'block' | null>(null);
  const userId = user?.id;

  const loadPlayer = useCallback(async () => {
    try {
      const profile = Number.isInteger(playerId) ? await getPlayerProfile(playerId) : null;
      // Chi ho bloccato non è più visibile, ma da qui si può sbloccare.
      setBlocked(profile ? null : (await getBlockedPlayers()).find(({ id }) => id === playerId) ?? null);
      setPlayer(profile);
      setStatus('ready');
    } catch (error) {
      console.error('Unable to load the player:', error);
      setStatus('error');
    }
  }, [playerId]);

  useEffect(() => {
    if (!userId) return;
    setStatus('loading');
    void loadPlayer();
  }, [loadPlayer, userId]);

  const askFriendship = async () => {
    try {
      const outcome = await sendFriendRequest(playerId);
      if (outcome === 'friends') await Promise.all([refreshSocial(), refreshInbox()]);
    } catch (error) {
      console.error('Unable to send the friend request:', error);
      toast.error(t.requestError);
    }
    await loadPlayer();
  };

  const acceptRequest = async () => {
    const request = inbox.requests.find(({ senderId }) => senderId === playerId);
    if (request) await answerRequest(request, true);
    await loadPlayer();
  };

  const unblock = async () => {
    try {
      await unblockPlayer(playerId);
      await Promise.all([loadPlayer(), refreshSocial()]);
    } catch (error) {
      console.error('Unable to unblock the player:', error);
      toast.error(t.unblockError);
    }
  };

  const dateFormat = new Intl.DateTimeFormat(language, { dateStyle: 'medium' });
  const changeFormat = new Intl.NumberFormat(language, { signDisplay: 'exceptZero' });

  const renderActions = ({ relation }: PlayerProfile) => {
    if (relation === 'self') return <Link href="/settingsProfile" className="bv-button-ghost">{t.settings}</Link>;
    if (relation === 'friend') return <button type="button" onClick={() => setOpenDialog('invite')} className="bv-button-primary">{t.inviteToPlay}</button>;
    if (relation === 'received') return <button type="button" onClick={acceptRequest} className="bv-button-primary">{t.acceptFriendship}</button>;
    if (relation === 'none') return <button type="button" onClick={askFriendship} className="bv-button-primary">{t.askFriendship}</button>;
    return <p className="text-[var(--bv-muted)]">{relation === 'sent' ? t.friendshipAsked : t.requestsClosed}</p>;
  };

  const renderGame = (game: PlayerGame) => (
    <li key={game.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-5 py-3.5">
      <span>
        <strong className={game.result === 'win' ? 'text-[var(--bv-primary)]' : game.result === 'loss' ? 'text-[var(--bv-danger)]' : 'text-[var(--bv-muted)]'}>
          {game.result === 'win' ? t.resultWin : game.result === 'loss' ? t.resultLoss : t.drawTitle}
        </strong>
        {' · '}
        {game.opponentId
          ? <Link href={`/player/${game.opponentId}`} className="font-semibold underline-offset-4 hover:underline">{game.opponentName}</Link>
          : t.hiddenPlayer}
        {game.ratingChange !== null && <span className="tabular-nums text-[var(--bv-muted)]"> {changeFormat.format(game.ratingChange)}</span>}
      </span>
      <span className="text-sm text-[var(--bv-muted)]">
        {game.playedWhite ? t.playedWhite : t.playedBlack} · {formatDuration(game.time, t.dayLetter)} · {dateFormat.format(new Date(game.playedAt))}
      </span>
    </li>
  );

  const closeDialog = () => setOpenDialog(null);

  const renderPlayer = (profile: PlayerProfile) => {
    const person = { id: profile.id, name: profile.username };
    const results = [
      { label: t.wins, value: profile.wins },
      { label: t.draws, value: profile.draws },
      { label: t.losses, value: profile.losses },
    ];
    return (
      <>
        <header className="flex flex-col gap-5 sm:flex-row sm:items-center">
          <Avatar src={profile.avatar} size={112} className="h-28 w-28 shrink-0 rounded-xl border border-[var(--bv-line)] object-cover" />
          <div className="min-w-0">
            <h1 className="bv-page-title break-words">{profile.username}</h1>
            {profile.fullName && <p className="mt-1 text-lg text-[var(--bv-muted)]">{profile.fullName}</p>}
            {profile.relation !== 'self' && <div className="mt-2"><PresenceText online={profile.online} lastSeen={profile.lastSeen} /></div>}
          </div>
        </header>

        {profile.relation === 'self' && (
          <p className="mt-6 text-[var(--bv-muted)]">{t[OWN_VISIBILITY[user?.profile_visibility ?? 'public']]}</p>
        )}
        <div className="mt-6">{renderActions(profile)}</div>

        <section aria-labelledby="player-ratings" className="mt-8">
          <h2 id="player-ratings" className="text-xl font-bold">{t.rating}</h2>
          <dl className="mt-3 grid max-w-lg grid-cols-3 gap-4">
            {profile.ratings.map(({ category, rating, position, total }) => (
              <div key={category}>
                <dt className="text-sm text-[var(--bv-muted)]">{t[category]}</dt>
                <dd className="text-2xl font-bold tabular-nums">{rating}</dd>
                {position && (
                  <dd>
                    <Link
                      href={`/leaderboard?category=${category}`}
                      aria-label={`${t.statsRanking}, ${t[category]}: ${position}/${total}`}
                      className="inline-block py-1 text-sm tabular-nums underline underline-offset-4"
                    >
                      {position}/{total}
                    </Link>
                  </dd>
                )}
              </div>
            ))}
          </dl>
        </section>

        <dl className="mt-6 grid max-w-lg grid-cols-3 gap-4">
          {results.map(({ label, value }) => (
            <div key={label}>
              <dt className="text-sm text-[var(--bv-muted)]">{label}</dt>
              <dd className="text-2xl font-bold tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>

        {(profile.bio || profile.location || profile.createdAt) && (
          <div className="mt-8 space-y-2">
            {profile.bio && <p className="whitespace-pre-line break-words leading-7">{profile.bio}</p>}
            {profile.location && <p className="text-[var(--bv-muted)]">{t.location}: {profile.location}</p>}
            {profile.createdAt && <p className="text-[var(--bv-muted)]">{t.memberSince}: {dateFormat.format(new Date(profile.createdAt))}</p>}
          </div>
        )}

        <section aria-labelledby="player-games" className="mt-10">
          <h2 id="player-games" className="text-xl font-bold">{t.recentOnlineGames}</h2>
          {profile.games === null && <p className="mt-2 text-[var(--bv-muted)]">{t.historyHidden}</p>}
          {profile.games?.length === 0 && <p className="mt-2 text-[var(--bv-muted)]">{t.myGamesEmpty}</p>}
          {profile.games && profile.games.length > 0 && (
            <ul className="bv-glass mt-4 divide-y divide-[var(--bv-line)] rounded-xl">{profile.games.map(renderGame)}</ul>
          )}
        </section>

        {profile.relation !== 'self' && (
          <div className="mt-10 flex flex-wrap gap-2 border-t border-[var(--bv-line)] pt-5">
            <button type="button" onClick={() => setOpenDialog('report')} className="bv-button-ghost text-sm">
              <Flag aria-hidden="true" className="h-4 w-4" />
              {t.report}
            </button>
            <button type="button" onClick={() => setOpenDialog('block')} className="bv-button-ghost text-sm">
              <Ban aria-hidden="true" className="h-4 w-4" />
              {t.block}
            </button>
          </div>
        )}

        {openDialog === 'invite' && <InviteDialog friend={person} onClose={closeDialog} />}
        {openDialog === 'report' && <ReportDialog player={person} onClose={closeDialog} />}
        {openDialog === 'block' && <BlockDialog player={person} onClose={closeDialog} onBlocked={loadPlayer} />}
      </>
    );
  };

  return (
    <div className="bv-page">
      <div className="bv-nav-slot">
        <NavBar current={-1} />
      </div>

      <main className="bv-page-with-nav min-h-screen">
        <div className="bv-shell max-w-3xl py-10 sm:py-14">
          {!user && (
            <>
              <h1 className="bv-page-title">{t.playerTitle}</h1>
              <p className="bv-lead mt-3">{t.playerLogin}</p>
              <Link href="/login" className="bv-button-primary mt-6">{t.signin}</Link>
            </>
          )}
          {user && status === 'loading' && <p role="status">{t.loading}</p>}
          {user && status === 'error' && (
            <>
              <p role="alert" className="font-semibold text-[var(--bv-danger)]">{t.playerError}</p>
              <button type="button" onClick={loadPlayer} className="bv-button-ghost mt-3">{t.retry}</button>
            </>
          )}
          {user && status === 'ready' && blocked && (
            <>
              <h1 className="bv-page-title">{formatText(t.blockDone, { name: blocked.name })}</h1>
              <p className="bv-lead mt-3">{t.blockedPlayerNote}</p>
              <button type="button" onClick={unblock} className="bv-button-ghost mt-6">{t.unblock}</button>
            </>
          )}
          {user && status === 'ready' && !blocked && (player ? renderPlayer(player) : (
            <>
              <h1 className="bv-page-title">{t.playerHidden}</h1>
              <p className="bv-lead mt-3">{t.playerHiddenNote}</p>
            </>
          ))}
        </div>
      </main>
    </div>
  );
}
