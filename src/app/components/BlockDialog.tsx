import { useState } from 'react';
import toast from 'react-hot-toast';
import { blockPlayer } from '../../../services/moderation';
import { formatText } from '../../lib/formatText';
import Modal from './Modal';
import { useNotifications } from './Notifications';
import { usePieceContext } from './PieceContext';

interface BlockDialogProps {
  player: { id: number; name: string };
  onClose: () => void;
  onBlocked: () => void;
}

/** Spiega che cosa cambia e blocca il giocatore. */
export default function BlockDialog({ player, onClose, onBlocked }: BlockDialogProps) {
  const { t, refreshSocial } = usePieceContext();
  const { refreshInbox } = useNotifications();
  const [isBlocking, setIsBlocking] = useState(false);

  const confirm = async () => {
    setIsBlocking(true);
    try {
      await blockPlayer(player.id);
    } catch (error) {
      console.error('Unable to block the player:', error);
      toast.error(t.blockError);
      setIsBlocking(false);
      return;
    }
    toast.success(formatText(t.blockDone, { name: player.name }));
    onBlocked();
    onClose();
    await Promise.all([refreshSocial(), refreshInbox()]);
  };

  return (
    <Modal title={formatText(t.blockTitle, { name: player.name })} onClose={onClose}>
      <p className="mt-3 leading-7">{formatText(t.blockNote, { name: player.name })}</p>
      <p className="mt-3 text-[var(--bv-muted)]">{formatText(t.blockUndoNote, { tab: t.privacy })}</p>
      <div className="mt-6 flex justify-end gap-2">
        <button type="button" onClick={onClose} className="bv-button-ghost">{t.cancel}</button>
        <button type="button" onClick={confirm} disabled={isBlocking} className="bv-button-ghost bv-button-danger">{t.block}</button>
      </div>
    </Modal>
  );
}
