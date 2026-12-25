import { Popover, PopoverButton, PopoverPanel } from '@headlessui/react';
import { Bell } from 'lucide-react';
import Link from 'next/link';
import toast from 'react-hot-toast';
import { formatDuration, formatText } from '../../lib/formatText';
import { useNotifications } from './Notifications';
import { chessboardUrl } from './OnlineGamePanel';
import { usePieceContext } from './PieceContext';

export function CountBadge({ count }: { count: number }) {
  if (count === 0) return null;
  return (
    <span aria-hidden="true" className="absolute -right-1.5 -top-1.5 grid h-5 min-w-5 place-items-center rounded-full bg-[var(--bv-danger)] px-1 text-xs font-bold tabular-nums text-[var(--bv-surface)]">
      {count > 99 ? '99+' : count}
    </span>
  );
}

/** Inviti, richieste di amicizia e partite in corso. */
export default function NotificationBell() {
  const { t } = usePieceContext();
  const { inbox, noticeCount, openReports, answerInvite, answerRequest } = useNotifications();
  const isEmpty = inbox.invites.length + inbox.games.length + inbox.requests.length + openReports === 0;

  const renderAnswers = (onAnswer: (accept: boolean) => void) => (
    <div className="mt-2 flex gap-2">
      <button type="button" onClick={() => onAnswer(true)} className="bv-button-primary !min-h-10 flex-1 !py-1.5 text-sm">{t.accept}</button>
      <button type="button" onClick={() => onAnswer(false)} className="bv-button-ghost !min-h-10 flex-1 !py-1.5 text-sm">{t.decline}</button>
    </div>
  );

  return (
    <Popover className="relative">
      {/* Il pannello elenca già le novità: gli avvisi ci finirebbero sopra. */}
      <PopoverButton
        onClick={() => toast.dismiss()}
        aria-label={noticeCount > 0 ? `${t.notifications}: ${noticeCount}` : t.notifications}
        className="relative grid h-11 w-11 place-items-center rounded-xl border border-[var(--bv-line)] text-[var(--bv-muted)] transition hover:text-[var(--bv-text)] data-[open]:border-[var(--bv-primary)] data-[open]:text-[var(--bv-primary)]"
      >
        <Bell aria-hidden="true" className="h-5 w-5" />
        <CountBadge count={noticeCount} />
      </PopoverButton>

      <PopoverPanel
        anchor="bottom end"
        className="bv-glass-strong z-[120] max-h-[70vh] w-80 max-w-[calc(100vw-1.5rem)] overflow-y-auto rounded-2xl p-4 text-[var(--bv-text)] shadow-2xl [--anchor-gap:0.5rem]"
      >
        {({ close }) => (
          <>
            <h2 className="text-lg font-bold">{t.notifications}</h2>
            {isEmpty && <p className="mt-2 text-[var(--bv-muted)]">{t.noNotifications}</p>}
            <ul className="divide-y divide-[var(--bv-line)]">
              {openReports > 0 && (
                <li>
                  <Link href="/admin" onClick={() => close()} className="block py-3 font-semibold hover:text-[var(--bv-primary)]">
                    {formatText(t.reportsToRead, { n: openReports })}
                  </Link>
                </li>
              )}
              {inbox.invites.map((invite) => (
                <li key={invite.gameId} className="py-3">
                  <p className="font-semibold">{formatText(t.inviteReceived, { name: invite.name })}</p>
                  <p className="text-sm text-[var(--bv-muted)]">{formatDuration(invite.time, t.dayLetter)} · {t.playedBlack}</p>
                  {renderAnswers((accept) => { close(); void answerInvite(invite, accept); })}
                </li>
              ))}
              {inbox.requests.map((request) => (
                <li key={request.id} className="py-3">
                  <p className="font-semibold">{formatText(t.requestReceived, { name: request.name })}</p>
                  {renderAnswers((accept) => { void answerRequest(request, accept); })}
                </li>
              ))}
              {inbox.games.map((game) => (
                <li key={game.gameId}>
                  <Link
                    href={chessboardUrl({ id: game.gameId, time: game.time })}
                    onClick={() => close()}
                    className="block py-3 hover:text-[var(--bv-primary)]"
                  >
                    <span className="block font-semibold">{formatText(t.gameAgainst, { name: game.name })}</span>
                    <span className="block text-sm text-[var(--bv-muted)]">
                      {game.myTurn ? t.yourTurn : formatText(t.turnOf, { name: game.name })}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </>
        )}
      </PopoverPanel>
    </Popover>
  );
}
