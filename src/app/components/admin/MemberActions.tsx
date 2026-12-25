import { useState, type FormEvent } from 'react';
import toast from 'react-hot-toast';
import { clearProfile, reactivateMember, suspendMember, type Member } from '../../../../services/admin';
import { formatText } from '../../../lib/formatText';
import { PROFILE_PARTS, type ProfilePart } from '../../../lib/profileParts';
import { PasswordField } from '../FormField';
import Modal from '../Modal';
import { usePieceContext } from '../PieceContext';

interface MemberActionsProps {
  member: Member;
  onChange: () => void;
}

interface DialogProps extends MemberActionsProps {
  onClose: () => void;
}

const partsOf = (member: Member): ProfilePart[] => {
  const present: Record<ProfilePart, unknown> = {
    avatar: member.avatar,
    username: true,
    full_name: member.fullName,
    bio: member.bio,
    location: member.location,
  };
  return (Object.keys(PROFILE_PARTS) as ProfilePart[]).filter((part) => present[part]);
};

/** Sospende l'account dopo aver chiesto il motivo e di nuovo la password. */
function SuspendDialog({ member, onChange, onClose }: DialogProps) {
  const { t, user } = usePieceContext();
  const [reason, setReason] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<{ reason?: string; password?: string }>({});
  const [isSending, setIsSending] = useState(false);
  const email = user?.email ?? '';

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const missing = {
      ...(reason.trim() ? {} : { reason: t.suspendReasonMissing }),
      ...(password ? {} : { password: t.errorPasswordRequired }),
    };
    setErrors(missing);
    if (Object.keys(missing).length > 0) return;

    setIsSending(true);
    const outcome = await suspendMember(member.id, reason, email, password);
    setIsSending(false);
    if (outcome === 'suspended') {
      toast.success(formatText(t.suspendDone, { name: member.username }));
      onClose();
      onChange();
    } else {
      setErrors({ password: outcome === 'wrong_password' ? t.currentPasswordWrong : t.adminActionError });
    }
  };

  return (
    <Modal title={formatText(t.suspendTitle, { name: member.username })} onClose={onClose}>
      <p className="mt-3 leading-7">{formatText(t.suspendNote, { name: member.username })}</p>
      <form onSubmit={handleSubmit} noValidate className="bv-form mt-4 space-y-4">
        <input type="email" name="email" autoComplete="username" value={email} readOnly hidden />
        <div className="space-y-2">
          <label htmlFor="suspend-reason" className="block text-sm">{t.suspendReason}</label>
          <textarea
            id="suspend-reason"
            rows={2}
            maxLength={300}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            aria-invalid={Boolean(errors.reason)}
            aria-describedby={errors.reason ? 'suspend-reason-error' : undefined}
            className="resize-y"
          />
          {errors.reason && <p id="suspend-reason-error" role="alert" className="text-sm text-[var(--bv-danger)]">{errors.reason}</p>}
        </div>
        <PasswordField
          id="suspend-password"
          label={t.yourPassword}
          value={password}
          onChange={setPassword}
          autoComplete="current-password"
          error={errors.password}
        />
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="bv-button-ghost">{t.cancel}</button>
          <button type="submit" disabled={isSending} className="bv-button-ghost bv-button-danger">{t.suspend}</button>
        </div>
      </form>
    </Modal>
  );
}

/** Toglie foto o testi offensivi. Il nome utente non si può togliere: ne prende uno neutro. */
function ClearProfileDialog({ member, onChange, onClose }: DialogProps) {
  const { t } = usePieceContext();
  const [chosen, setChosen] = useState<ProfilePart[]>([]);
  const [isSending, setIsSending] = useState(false);

  const toggle = (part: ProfilePart) => setChosen((current) => (
    current.includes(part) ? current.filter((other) => other !== part) : [...current, part]
  ));

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setIsSending(true);
    try {
      await clearProfile(member.id, chosen);
      toast.success(t.clearProfileDone);
      onClose();
      onChange();
    } catch (error) {
      console.error('Unable to clear the profile:', error);
      toast.error(t.adminActionError);
      setIsSending(false);
    }
  };

  return (
    <Modal title={formatText(t.clearProfileTitle, { name: member.username })} onClose={onClose}>
      <p className="mt-3 leading-7">{formatText(t.clearProfileNote, { name: member.username })}</p>
      <form onSubmit={handleSubmit} className="mt-3">
        {partsOf(member).map((part) => (
          <label key={part} className="flex cursor-pointer items-center gap-3 py-2">
            <input
              type="checkbox"
              checked={chosen.includes(part)}
              onChange={() => toggle(part)}
              className="h-5 w-5 shrink-0 accent-[var(--bv-primary)]"
            />
            {t[PROFILE_PARTS[part]]}
          </label>
        ))}
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" onClick={onClose} className="bv-button-ghost">{t.cancel}</button>
          <button type="submit" disabled={isSending || chosen.length === 0} className="bv-button-ghost bv-button-danger">{t.remove}</button>
        </div>
      </form>
    </Modal>
  );
}

export default function MemberActions({ member, onChange }: MemberActionsProps) {
  const { t } = usePieceContext();
  const [openDialog, setOpenDialog] = useState<'suspend' | 'clear' | null>(null);
  const close = () => setOpenDialog(null);

  const reactivate = async () => {
    try {
      await reactivateMember(member.id);
      toast.success(formatText(t.reactivateDone, { name: member.username }));
      onChange();
    } catch (error) {
      console.error('Unable to reactivate the member:', error);
      toast.error(t.adminActionError);
    }
  };

  if (member.isAdmin) return null;

  return (
    <>
      <button type="button" onClick={() => setOpenDialog('clear')} className="bv-button-ghost text-sm">{t.clearProfile}</button>
      {member.suspendedAt
        ? <button type="button" onClick={reactivate} className="bv-button-ghost text-sm">{t.reactivate}</button>
        : <button type="button" onClick={() => setOpenDialog('suspend')} className="bv-button-ghost bv-button-danger text-sm">{t.suspend}</button>}
      {openDialog === 'suspend' && <SuspendDialog member={member} onChange={onChange} onClose={close} />}
      {openDialog === 'clear' && <ClearProfileDialog member={member} onChange={onChange} onClose={close} />}
    </>
  );
}
