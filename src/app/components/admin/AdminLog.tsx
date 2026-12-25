import { getAdminLog, type LogEntry } from '../../../../services/admin';
import { formatText } from '../../../lib/formatText';
import { describeParts } from '../../../lib/profileParts';
import { usePieceContext } from '../PieceContext';
import ListStatus from './ListStatus';
import { usePagedList } from './usePagedList';

/** Tutto quello che gli amministratori hanno fatto, dall'ultima azione. */
export default function AdminLog() {
  const { t, language } = usePieceContext();
  const { items, status, hasMore, reload, loadMore } = usePagedList(getAdminLog);
  const dateFormat = new Intl.DateTimeFormat(language, { dateStyle: 'medium', timeStyle: 'short' });

  const describe = ({ action, details }: LogEntry) => {
    if (action !== 'clear_profile' || !details) return details;
    // Dopo i due punti c'è il nome utente di prima.
    const [parts, ...oldName] = details.split(':');
    const text = describeParts(parts.split(','), t);
    return oldName.length > 0 ? `${text} (${formatText(t.logOldUsername, { name: oldName.join(':') })})` : text;
  };

  return (
    <section aria-label={t.adminLog} className="mt-6">
      {items.length > 0 && (
        <ul aria-label={t.adminLog} className="bv-glass divide-y divide-[var(--bv-line)] rounded-xl">
          {items.map((entry) => (
            <li key={entry.id} className="break-words px-5 py-3.5">
              <p>
                <strong>{t[`log_${entry.action}`]}</strong>
                {entry.targetName && `: ${entry.targetName}`}
              </p>
              {entry.details && <p>{describe(entry)}</p>}
              <p className="text-sm text-[var(--bv-muted)]">
                {entry.adminName ?? t.deletedPlayer} · {dateFormat.format(new Date(entry.createdAt))}
              </p>
            </li>
          ))}
        </ul>
      )}
      <ListStatus status={status} isEmpty={items.length === 0} emptyText={t.adminLogEmpty} hasMore={hasMore} onMore={items.length === 0 ? reload : loadMore} />
    </section>
  );
}
