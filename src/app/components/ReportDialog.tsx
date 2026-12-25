import { useState, type FormEvent } from 'react';
import toast from 'react-hot-toast';
import { reportPlayer, type ReportReason } from '../../../services/moderation';
import { formatText } from '../../lib/formatText';
import Modal from './Modal';
import { usePieceContext } from './PieceContext';

const PROFILE_REASONS: ReportReason[] = ['profile', 'cheating', 'other'];

interface ReportDialogProps {
  player: { id: number; name: string };
  /** Messaggio ricevuto da segnalare; senza, la segnalazione riguarda il giocatore. */
  message?: { id: number; text: string };
  onClose: () => void;
}

/** Manda una segnalazione a chi amministra il sito. */
export default function ReportDialog({ player, message, onClose }: ReportDialogProps) {
  const { t } = usePieceContext();
  const [reason, setReason] = useState<ReportReason>(message ? 'message' : 'profile');
  const [details, setDetails] = useState('');
  const [error, setError] = useState('');
  const [isSending, setIsSending] = useState(false);
  const needsDetails = reason === 'other';

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (needsDetails && !details.trim()) {
      setError(t.reportDetailsMissing);
      return;
    }
    setIsSending(true);
    try {
      await reportPlayer({ playerId: player.id, reason, details, messageId: message?.id });
      toast.success(t.reportSent);
      onClose();
    } catch (sendError) {
      console.error('Unable to send the report:', sendError);
      setError(t.reportError);
      setIsSending(false);
    }
  };

  return (
    <Modal title={formatText(t.reportTitle, { name: player.name })} onClose={onClose}>
      <form onSubmit={handleSubmit} noValidate className="bv-form">
        {message ? (
          <>
            <blockquote className="mt-4 max-h-40 overflow-y-auto whitespace-pre-wrap break-words rounded-lg bg-[var(--bv-surface-muted)] p-3">
              {message.text}
            </blockquote>
            <p className="mt-2 text-sm leading-6 text-[var(--bv-muted)]">{t.reportMessageNote}</p>
          </>
        ) : (
          <fieldset className="mt-4">
            <legend className="font-semibold">{t.reportReason}</legend>
            <div className="mt-2 space-y-1">
              {PROFILE_REASONS.map((option) => (
                <label key={option} className="flex cursor-pointer items-center gap-3 py-2 !text-[var(--bv-text)]">
                  <input
                    type="radio"
                    name="report-reason"
                    checked={reason === option}
                    onChange={() => { setReason(option); setError(''); }}
                    className="!min-h-0 !w-auto h-5 w-5 shrink-0 accent-[var(--bv-primary)]"
                  />
                  {t[`reportReason_${option}`]}
                </label>
              ))}
            </div>
          </fieldset>
        )}

        <label htmlFor="report-details" className="mt-4 block text-sm">
          {needsDetails ? t.reportDetailsNeeded : t.reportDetails}
        </label>
        <textarea
          id="report-details"
          rows={3}
          maxLength={500}
          value={details}
          onChange={(event) => { setDetails(event.target.value); setError(''); }}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? 'report-error' : undefined}
          className="mt-2 resize-y"
        />
        {error && <p id="report-error" role="alert" className="mt-2 text-sm text-[var(--bv-danger)]">{error}</p>}

        <div className="mt-5 flex justify-end gap-2">
          <button type="button" onClick={onClose} className="bv-button-ghost">{t.cancel}</button>
          <button type="submit" disabled={isSending} className="bv-button-primary">{t.sendReport}</button>
        </div>
      </form>
    </Modal>
  );
}
