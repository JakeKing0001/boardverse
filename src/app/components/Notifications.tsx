"use client";

import { usePathname, useRouter } from 'next/navigation';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import toast from 'react-hot-toast';
import { supabase } from '../../../lib/supabase';
import { countOpenReports } from '../../../services/admin';
import { answerFriendRequest } from '../../../services/friends';
import { answerGameInvite } from '../../../services/games';
import { checkIn, type Inbox } from '../../../services/inbox';
import { formatDuration, formatText } from '../../lib/formatText';
import { chessboardUrl } from './OnlineGamePanel';
import { usePieceContext } from './PieceContext';
import RemovedNotice from './RemovedNotice';
import SuspendedPage from './SuspendedPage';
import { onReturn } from '../../lib/onReturn';

/** Chi non si fa sentire per due minuti risulta assente: un minuto lascia margine. */
const CHECK_IN_MS = 60_000;
const EMPTY_INBOX: Inbox = { friends: [], requests: [], invites: [], waiting: [], games: [], unread: [] };

type Invite = Inbox['invites'][number];
type Request = Pick<Inbox['requests'][number], 'id' | 'name'>;

interface NotificationsValue {
  inbox: Inbox;
  /** Numeri da mostrare sulle icone, secondo le preferenze di notifica. */
  noticeCount: number;
  unreadCount: number;
  /** Segnalazioni ancora da leggere: sempre zero per chi non amministra il sito. */
  openReports: number;
  isChatOpen: boolean;
  setIsChatOpen: (open: boolean) => void;
  refreshInbox: () => Promise<void>;
  answerInvite: (invite: Invite, accept: boolean) => Promise<void>;
  answerRequest: (request: Request, accept: boolean) => Promise<void>;
}

const NotificationsContext = createContext<NotificationsValue | null>(null);

const isOpenGame = (gameId: string) => (
  new URLSearchParams(window.location.search).get('gameId') === gameId
);
const idsOf = (ids: number[]) => [...ids].sort((left, right) => left - right).join();

/** Tiene il giocatore presente online e lo avvisa di inviti, richieste, turni e messaggi. */
export function NotificationsProvider({ children }: { children: ReactNode }) {
  const { user, t, friends, requests, refreshSocial } = usePieceContext();
  const router = useRouter();
  const pathname = usePathname();
  const [inbox, setInbox] = useState<Inbox>(EMPTY_INBOX);
  const previousInbox = useRef<Inbox>(EMPTY_INBOX);
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [openReports, setOpenReports] = useState(0);
  const userId = user?.suspended_at ? undefined : user?.id;
  const isAdmin = Boolean(user?.is_admin);
  const wantsApp = user?.notifications_app ?? true;
  const wantsInvites = wantsApp && (user?.game_invites ?? true);
  const wantsRequests = wantsApp && (user?.friend_requests ?? true);

  const refreshInbox = useCallback(async () => {
    if (!userId) return;
    try {
      const [news, reports] = await Promise.all([checkIn(), isAdmin ? countOpenReports() : 0]);
      setInbox(news);
      setOpenReports(reports);
    } catch (error) {
      console.error('Unable to check in:', error);
      // Sospeso mentre il sito era aperto: ricaricando compare la pagina che lo spiega.
      if ((error as { message?: string }).message === 'Account suspended') window.location.reload();
    }
  }, [isAdmin, userId]);

  useEffect(() => {
    if (!userId) return;

    void refreshInbox();
    const refresh = () => { void refreshInbox(); };
    const interval = setInterval(refresh, CHECK_IN_MS);
    const stopWatching = onReturn(refresh);

    const listen = (event: 'INSERT' | 'UPDATE', table: string, column: string) => (
      { event, schema: 'public', table, filter: `${column}=eq.${userId}` } as const
    );
    const channel = supabase
      .channel('player-inbox')
      .on('postgres_changes', listen('INSERT', 'games', 'invited_id') as never, refresh)
      .on('postgres_changes', listen('UPDATE', 'games', 'host_id') as never, refresh)
      .on('postgres_changes', listen('UPDATE', 'games', 'guest_id') as never, refresh)
      .on('postgres_changes', listen('INSERT', 'friend_requests', 'receiver_id') as never, refresh)
      .on('postgres_changes', listen('INSERT', 'friendships', 'friend_id') as never, refresh)
      .on('postgres_changes', listen('INSERT', 'messages', 'receiver_id') as never, refresh)
      // Arrivano solo le mosse delle proprie partite; quelle sulla scacchiera aperta si vedono già lì.
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'game_moves' }, ({ new: move }) => {
        if (!isOpenGame(move.game_id)) refresh();
      })
      // Di una partita annullata arriva solo l'id: interessa se era un invito.
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'games' }, ({ old: game }) => {
        if (previousInbox.current.invites.some(({ gameId }) => gameId === game.id)) refresh();
      })
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') refresh();
      });

    return () => {
      clearInterval(interval);
      stopWatching();
      void supabase.removeChannel(channel);
      setInbox(EMPTY_INBOX);
      setOpenReports(0);
      setIsChatOpen(false);
    };
  }, [refreshInbox, userId]);

  const openGame = useCallback((game: { gameId: string; time: number }) => {
    const url = chessboardUrl({ id: game.gameId, time: game.time });
    // Da una scacchiera all'altra serve ricaricare: lo stato della partita è nella pagina.
    if (pathname === '/chessboard') window.location.assign(url);
    else router.push(url);
  }, [pathname, router]);

  const answerInvite = useCallback(async (invite: Invite, accept: boolean) => {
    toast.dismiss(`invite-${invite.gameId}`);
    try {
      await answerGameInvite(invite.gameId, accept);
      if (accept) openGame(invite);
    } catch (error) {
      console.error('Unable to answer the invite:', error);
      toast.error(t.inviteGone);
    }
    setInbox((current) => ({
      ...current,
      invites: current.invites.filter(({ gameId }) => gameId !== invite.gameId),
    }));
  }, [openGame, t.inviteGone]);

  const answerRequest = useCallback(async (request: Request, accept: boolean) => {
    try {
      await answerFriendRequest(request.id, accept);
      toast.success(`${accept ? t.friendRequestAccepted : t.friendRequestDeclined} ${request.name}`);
    } catch (error) {
      console.error('Unable to answer the friend request:', error);
      toast.error(accept ? t.errorAcceptingRequest : t.errorDecliningRequest);
    }
    await Promise.all([refreshSocial(), refreshInbox()]);
  }, [refreshInbox, refreshSocial, t]);

  // Amici e richieste cambiati altrove: si rileggono una volta per ogni novità.
  const lastSocialKey = useRef('');
  useEffect(() => {
    if (inbox === EMPTY_INBOX) return;
    const key = `${idsOf(inbox.friends.map(({ id }) => id))}/${idsOf(inbox.requests.map(({ id }) => id))}`;
    const shownKey = `${idsOf(friends.map(({ profileId }) => profileId))}/${idsOf(requests.map(({ id }) => id))}`;
    if (key !== shownKey && key !== lastSocialKey.current) void refreshSocial();
    lastSocialKey.current = key;
  }, [friends, inbox, refreshSocial, requests]);

  // Lasciata la scacchiera, il turno di quella partita torna a contare nella campanella.
  const previousPath = useRef(pathname);
  useEffect(() => {
    if (previousPath.current === '/chessboard' && pathname !== '/chessboard') void refreshInbox();
    previousPath.current = pathname;
  }, [pathname, refreshInbox]);

  // Il primo riepilogo riempie solo le icone, gli avvisi partono dalle novità successive.
  useEffect(() => {
    const before = previousInbox.current;
    previousInbox.current = inbox;
    if (before === EMPTY_INBOX || inbox === EMPTY_INBOX) return;

    for (const { gameId } of before.invites) {
      if (!inbox.invites.some((invite) => invite.gameId === gameId)) toast.dismiss(`invite-${gameId}`);
    }
    for (const invite of inbox.invites) {
      if (!wantsInvites || before.invites.some(({ gameId }) => gameId === invite.gameId)) continue;
      toast((
        <div>
          <p className="font-semibold">
            {formatText(t.inviteReceived, { name: invite.name })} · {formatDuration(invite.time, t.dayLetter)}
          </p>
          <div className="mt-2 flex gap-2">
            <button type="button" className="bv-button-primary !min-h-10 !py-1.5 text-sm" onClick={() => answerInvite(invite, true)}>{t.accept}</button>
            <button type="button" className="bv-button-ghost !min-h-10 !py-1.5 text-sm" onClick={() => answerInvite(invite, false)}>{t.decline}</button>
          </div>
        </div>
      ), { id: `invite-${invite.gameId}`, duration: 30_000 });
    }

    if (wantsRequests) {
      for (const request of inbox.requests) {
        if (before.requests.some(({ id }) => id === request.id)) continue;
        toast(formatText(t.requestReceived, { name: request.name }), { id: `request-${request.id}` });
      }
      for (const friend of inbox.friends) {
        const isKnown = before.friends.some(({ id }) => id === friend.id);
        // Se la richiesta era arrivata a me, l'ho appena accettata io.
        const askedMe = before.requests.some(({ senderId }) => senderId === friend.id);
        if (!isKnown && !askedMe) {
          toast.success(formatText(t.requestAccepted, { name: friend.name }), { id: `friend-${friend.id}` });
        }
      }
    }

    if (!wantsApp) return;
    for (const game of inbox.games) {
      const known = before.games.find(({ gameId }) => gameId === game.gameId);
      if (!game.myTurn || known?.myTurn || isOpenGame(game.gameId)) continue;
      const id = `game-${game.gameId}`;
      toast((
        <button type="button" className="text-left font-semibold" onClick={() => { toast.dismiss(id); openGame(game); }}>
          {formatText(known ? t.yourTurnAgainst : t.gameStarted, { name: game.name })}{' '}
          <span className="underline underline-offset-4">{t.goToBoard}</span>
        </button>
      ), { id, duration: 10_000 });
    }
    for (const chat of inbox.unread) {
      const known = before.unread.find(({ friendId }) => friendId === chat.friendId);
      if (!isChatOpen && chat.count > (known?.count ?? 0)) {
        toast(formatText(t.messageReceived, { name: chat.name }), { id: `chat-${chat.friendId}` });
      }
    }
  }, [answerInvite, inbox, isChatOpen, openGame, t, wantsApp, wantsInvites, wantsRequests]);

  const value = useMemo<NotificationsValue>(() => ({
    inbox,
    noticeCount: (wantsInvites ? inbox.invites.length : 0)
      + (wantsRequests ? inbox.requests.length : 0)
      + (wantsApp ? inbox.games.filter(({ myTurn }) => myTurn).length : 0)
      + openReports,
    unreadCount: wantsApp ? inbox.unread.reduce((total, { count }) => total + count, 0) : 0,
    openReports,
    isChatOpen,
    setIsChatOpen,
    refreshInbox,
    answerInvite,
    answerRequest,
  }), [answerInvite, answerRequest, inbox, isChatOpen, openReports, refreshInbox, wantsApp, wantsInvites, wantsRequests]);

  const removedParts = user?.removed_by_admin ?? [];
  // La pagina sulla privacy resta leggibile anche con l'account sospeso.
  const isLockedOut = Boolean(user?.suspended_at) && pathname !== '/privacy';

  return (
    <NotificationsContext.Provider value={value}>
      {user && isLockedOut ? <SuspendedPage user={user} /> : children}
      {user && !user.suspended_at && removedParts.length > 0 && <RemovedNotice user={user} parts={removedParts} />}
    </NotificationsContext.Provider>
  );
}

export const useNotifications = () => {
  const context = useContext(NotificationsContext);
  if (!context) throw new Error('useNotifications va usato dentro NotificationsProvider');
  return context;
};
