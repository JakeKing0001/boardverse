import { Flag, Handshake, RotateCcw } from 'lucide-react';
import { useState } from 'react';
import toast from 'react-hot-toast';
import { runGameAction } from '../../../services/games';
import type { GameSummary } from '../../types/domain';
import { formatText } from '../../lib/formatText';
import { usePieceContext } from './PieceContext';

interface OnlineGamePanelProps {
  game: GameSummary;
  userId: number;
  opponentName: string;
  /** Falso se l'avversario ha eliminato l'account. */
  canRematch: boolean;
  moveCount: number;
  /** Testo dell'esito; null finché la partita è in corso. */
  outcomeText: string | null;
  onGameChange: () => Promise<unknown>;
}

export const chessboardUrl = (game: { id: string; time: number }) => (
  `/chessboard?mode=online&gameId=${game.id}&time=${game.time}`
);

/** Patta e abbandono durante la partita, rivincita alla fine. */
export default function OnlineGamePanel({
  game,
  userId,
  opponentName,
  canRematch,
  moveCount,
  outcomeText,
  onGameChange,
}: OnlineGamePanelProps) {
  const { t } = usePieceContext();
  const [busy, setBusy] = useState(false);
  const [confirmingResign, setConfirmingResign] = useState(false);

  const run = async (action: Parameters<typeof runGameAction>[0]) => {
    setBusy(true);
    try {
      await runGameAction(action, game.id);
    } catch (error) {
      console.error(`Game action ${action} failed:`, error);
      toast.error(t.gameActionError);
    } finally {
      // Anche dopo un errore: l'avversario può aver chiuso la partita nel frattempo.
      await onGameChange();
      setConfirmingResign(false);
      setBusy(false);
    }
  };

  const renderButton = (
    label: string,
    onClick: () => void,
    { primary = false, disabled = false, icon }: { primary?: boolean; disabled?: boolean; icon?: React.ReactNode } = {},
  ) => (
    <button
      type="button"
      onClick={onClick}
      disabled={busy || disabled}
      className={`${primary ? 'bv-button-primary' : 'bv-button-ghost'} flex-1 whitespace-nowrap text-sm`}
    >
      {icon}
      {label}
    </button>
  );

  const flagIcon = <Flag aria-hidden="true" className="h-4 w-4" />;
  const drawIcon = <Handshake aria-hidden="true" className="h-4 w-4" />;
  const rematchIcon = <RotateCcw aria-hidden="true" className="h-4 w-4" />;
  let message: string | null = null;
  let actions: React.ReactNode;

  if (outcomeText) {
    message = outcomeText;
    if (game.rematch_game_id) {
      const rematchUrl = chessboardUrl({ id: game.rematch_game_id, time: game.time });
      actions = renderButton(t.goToRematch, () => window.location.assign(rematchUrl), { primary: true, icon: rematchIcon });
    } else if (game.rematch_offer_by === userId) {
      actions = renderButton(t.rematchAsked, () => {}, { disabled: true, icon: rematchIcon });
    } else if (game.rematch_offer_by) {
      message = `${outcomeText} ${formatText(t.rematchReceived, { name: opponentName })}`;
      actions = renderButton(t.acceptRematch, () => run('request_rematch'), { primary: true, icon: rematchIcon });
    } else if (canRematch) {
      // La rivincita si può chiedere solo quando il risultato è registrato.
      actions = renderButton(t.rematch, () => run('request_rematch'), {
        disabled: game.status !== 'complete',
        icon: rematchIcon,
      });
    }
  } else if (confirmingResign) {
    message = t.resignQuestion;
    actions = (
      <>
        {renderButton(t.cancel, () => setConfirmingResign(false))}
        {renderButton(t.resign, () => run('resign_game'), { primary: true, icon: flagIcon })}
      </>
    );
  } else if (game.draw_offer_by && game.draw_offer_by !== userId) {
    message = formatText(t.drawOfferReceived, { name: opponentName });
    actions = (
      <>
        {renderButton(t.decline, () => run('decline_draw'))}
        {renderButton(t.accept, () => run('offer_draw'), { primary: true, icon: drawIcon })}
      </>
    );
  } else {
    const offered = game.draw_offer_by === userId;
    actions = (
      <>
        {renderButton(offered ? t.drawOffered : t.offerDraw, () => run('offer_draw'), {
          disabled: offered || moveCount < 2,
          icon: drawIcon,
        })}
        {renderButton(t.resign, () => setConfirmingResign(true), { icon: flagIcon })}
      </>
    );
  }

  return (
    <section aria-label={t.gameActions} className={`bv-glass w-full rounded-xl p-3 ${outcomeText ? 'is-finished' : ''}`}>
      <p role="status" className={message ? `text-base font-semibold ${actions ? 'mb-3' : ''}` : 'sr-only'}>{message}</p>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </section>
  );
}
