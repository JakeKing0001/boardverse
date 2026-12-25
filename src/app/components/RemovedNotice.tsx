import { dismissRemovedNotice } from '../../../services/moderation';
import { formatText } from '../../lib/formatText';
import type { UserProfile } from '../../types/domain';
import ContactLink from './ContactLink';
import Modal from './Modal';
import { usePieceContext } from './PieceContext';
import { describeParts } from '../../lib/profileParts';

/** Dice al giocatore che cosa è stato tolto dal suo profilo, finché non lo ha letto. */
export default function RemovedNotice({ user, parts }: { user: UserProfile; parts: string[] }) {
  const { t, setUser } = usePieceContext();

  const dismiss = () => {
    setUser((current) => current && { ...current, removed_by_admin: [] });
    dismissRemovedNotice().catch((error) => console.error('Unable to dismiss the notice:', error));
  };

  return (
    <Modal title={t.removedTitle} onClose={dismiss}>
      <p className="mt-3 leading-7">{formatText(t.removedText, { parts: describeParts(parts, t) })}</p>
      {parts.includes('username') && (
        <p className="mt-2 leading-7">{formatText(t.removedUsername, { name: user.username ?? '' })}</p>
      )}
      <p className="mt-2 leading-7">{t.removedNext} {t.decisionContact} <ContactLink /></p>
      <div className="mt-6 flex justify-end">
        <button type="button" onClick={dismiss} className="bv-button-primary">{t.understood}</button>
      </div>
    </Modal>
  );
}
