import { Dialog, DialogPanel, DialogTitle } from '@headlessui/react';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import toast from 'react-hot-toast';
import { inviteFriend } from '../../../services/games';
import { formatDuration, formatText } from '../../lib/formatText';
import { chessboardUrl } from './OnlineGamePanel';
import { usePieceContext } from './PieceContext';

const TIMES = [180, 300, 600, 900, 1_800, 3_600, 86_400, 259_200];

interface InviteDialogProps {
  friend: { id: number; name: string };
  onClose: () => void;
}

/** Sceglie il tempo, manda l'invito e apre la sala d'attesa. */
export default function InviteDialog({ friend, onClose }: InviteDialogProps) {
  const { t } = usePieceContext();
  const router = useRouter();
  const [time, setTime] = useState(600);
  const [isSending, setIsSending] = useState(false);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setIsSending(true);
    try {
      const gameId = await inviteFriend(friend.id, time);
      router.push(chessboardUrl({ id: gameId, time }));
    } catch (error) {
      console.error('Unable to invite the friend:', error);
      toast.error(t.inviteError);
      setIsSending(false);
    }
  };

  return (
    <Dialog open onClose={onClose} className="relative z-[150]">
      <div aria-hidden="true" className="bv-modal-backdrop fixed inset-0" />
      <div className="fixed inset-0 grid place-items-center overflow-y-auto p-4">
        <DialogPanel className="bv-glass-strong w-full max-w-md rounded-2xl p-6 text-[var(--bv-text)] shadow-2xl">
          <DialogTitle className="text-2xl font-bold">{formatText(t.inviteTitle, { name: friend.name })}</DialogTitle>
          <p className="mt-2 text-[var(--bv-muted)]">{t.inviteNote}</p>
          <form onSubmit={handleSubmit}>
            <fieldset className="mt-5">
              <legend className="font-semibold">{t.timePerPlayer}</legend>
              <div className="mt-2 grid grid-cols-4 gap-2">
                {TIMES.map((seconds) => (
                  <label
                    key={seconds}
                    className="cursor-pointer rounded-lg border border-[var(--bv-line)] px-1 py-2.5 text-center font-semibold tabular-nums has-[:checked]:border-[var(--bv-primary)] has-[:checked]:bg-[var(--bv-primary)] has-[:checked]:text-[var(--bv-on-primary)] has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2"
                  >
                    <input
                      type="radio"
                      name="invite-time"
                      value={seconds}
                      checked={time === seconds}
                      onChange={() => setTime(seconds)}
                      className="sr-only"
                    />
                    {formatDuration(seconds, t.dayLetter)}
                  </label>
                ))}
              </div>
            </fieldset>
            <div className="mt-6 flex justify-end gap-2">
              <button type="button" onClick={onClose} className="bv-button-ghost">{t.cancel}</button>
              <button type="submit" disabled={isSending} className="bv-button-primary">{t.sendInvite}</button>
            </div>
          </form>
        </DialogPanel>
      </div>
    </Dialog>
  );
}
