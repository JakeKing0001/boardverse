import { useCallback, useState } from 'react';
import toast from 'react-hot-toast';
import { closeReport, listReports, type Report } from '../../../../services/admin';
import { formatText } from '../../../lib/formatText';
import { useNotifications } from '../Notifications';
import { usePieceContext } from '../PieceContext';
import ListStatus from './ListStatus';
import MemberActions from './MemberActions';
import MemberSummary from './MemberSummary';
import { usePagedList } from './usePagedList';

/** Segnalazioni dei giocatori, prima quelle ancora da leggere. */
export default function AdminReports() {
  const { t, language } = usePieceContext();
  const { refreshInbox } = useNotifications();
  const [isClosed, setIsClosed] = useState(false);
  const load = useCallback((beforeId?: number) => listReports(isClosed, beforeId), [isClosed]);
  const { items, status, hasMore, reload, loadMore } = usePagedList(load);
  const dateFormat = new Intl.DateTimeFormat(language, { dateStyle: 'medium', timeStyle: 'short' });
  const formatDate = (date: string) => dateFormat.format(new Date(date));

  const close = async (report: Report) => {
    try {
      await closeReport(report.id);
    } catch (error) {
      console.error('Unable to close the report:', error);
      toast.error(t.adminActionError);
      return;
    }
    await Promise.all([reload(), refreshInbox()]);
  };

  return (
    <section aria-label={t.adminReports} className="mt-6">
      <label className="flex w-fit cursor-pointer items-center gap-3 font-semibold">
        <input
          type="checkbox"
          checked={isClosed}
          onChange={(event) => setIsClosed(event.target.checked)}
          className="h-5 w-5 accent-[var(--bv-primary)]"
        />
        {t.adminShowClosed}
      </label>
      {items.length > 0 && (
        <ul aria-label={t.adminReports} className="mt-5 space-y-4">
          {items.map((report) => (
            <li key={report.id} className="bv-glass space-y-4 rounded-xl p-4 sm:p-5">
              <div className="break-words">
                <h2 className="text-xl font-bold">{t[`reportReason_${report.reason}`]}</h2>
                <p className="text-sm text-[var(--bv-muted)]">
                  {formatText(t.reportedBy, { name: report.reporterName ?? t.deletedPlayer, date: formatDate(report.createdAt) })}
                  {report.closedAt && ` · ${formatText(t.reportClosedOn, { date: formatDate(report.closedAt) })}`}
                </p>
                {report.details && <p className="mt-2 whitespace-pre-line">{report.details}</p>}
                {report.messageText && (
                  <figure className="mt-3">
                    <figcaption className="text-sm text-[var(--bv-muted)]">
                      {formatText(t.reportedMessage, { name: report.member.username, date: report.messageSentAt ? formatDate(report.messageSentAt) : '' })}
                    </figcaption>
                    <blockquote className="mt-1 whitespace-pre-wrap rounded-lg bg-[var(--bv-surface-muted)] p-3">{report.messageText}</blockquote>
                  </figure>
                )}
              </div>
              <div className="border-t border-[var(--bv-line)] pt-4"><MemberSummary member={report.member} heading="h3" /></div>
              <div className="flex flex-wrap gap-2">
                <MemberActions member={report.member} onChange={reload} />
                {!report.closedAt && (
                  <button type="button" onClick={() => close(report)} className="bv-button-primary text-sm">{t.closeReport}</button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      <ListStatus status={status} isEmpty={items.length === 0} emptyText={t.adminNoReports} hasMore={hasMore} onMore={items.length === 0 ? reload : loadMore} />
    </section>
  );
}
