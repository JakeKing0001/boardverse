import type { Member } from '../../../../services/admin';
import { formatText } from '../../../lib/formatText';
import Avatar from '../Avatar';
import { usePieceContext } from '../PieceContext';

/** Il profilo com'è scritto, anche se privato: serve per giudicare foto e testi. */
export default function MemberSummary({ member, heading: Heading }: { member: Member; heading: 'h2' | 'h3' }) {
  const { t, language } = usePieceContext();
  const formatDate = (date: string) => new Intl.DateTimeFormat(language, { dateStyle: 'medium' }).format(new Date(date));
  const notes = [
    member.createdAt && `${t.memberSince}: ${formatDate(member.createdAt)}`,
    member.isAdmin && t.admin,
    !member.hasAccount && t.memberNoAccount,
    member.openReports > 0 && formatText(t.memberReports, { n: member.openReports }),
  ].filter(Boolean);

  return (
    <div className="flex min-w-0 gap-4">
      <Avatar src={member.avatar} name={member.username} size={64} className="h-16 w-16 shrink-0 rounded-lg object-cover" />
      <div className="min-w-0 break-words">
        <Heading className="text-lg font-bold">{member.username}</Heading>
        {(member.fullName || member.location) && <p>{[member.fullName, member.location].filter(Boolean).join(', ')}</p>}
        {member.bio && <p className="whitespace-pre-line">{member.bio}</p>}
        <p className="mt-1 text-sm text-[var(--bv-muted)]">{notes.join(' · ')}</p>
        {member.suspendedAt && (
          <p className="mt-1 text-sm font-semibold text-[var(--bv-danger)]">
            {formatText(t.memberSuspended, { date: formatDate(member.suspendedAt), reason: member.suspensionReason ?? '' })}
          </p>
        )}
      </div>
    </div>
  );
}
