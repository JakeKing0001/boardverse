import { useCallback, useState, type FormEvent } from 'react';
import { listMembers } from '../../../../services/admin';
import { usePieceContext } from '../PieceContext';
import ListStatus from './ListStatus';
import MemberActions from './MemberActions';
import MemberSummary from './MemberSummary';
import { usePagedList } from './usePagedList';

export default function AdminMembers() {
  const { t } = usePieceContext();
  const [query, setQuery] = useState('');
  const [search, setSearch] = useState('');
  const load = useCallback((beforeId?: number) => listMembers(search, beforeId), [search]);
  const { items, status, hasMore, reload, loadMore } = usePagedList(load);

  const handleSearch = (event: FormEvent) => {
    event.preventDefault();
    if (query === search) void reload();
    else setSearch(query);
  };

  return (
    <section aria-label={t.adminMembers} className="mt-6">
      <form role="search" onSubmit={handleSearch} className="flex gap-2">
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t.adminSearchMembers}
          aria-label={t.adminSearchMembers}
          className="bv-input min-w-0 flex-1"
        />
        <button type="submit" className="bv-button-primary">{t.search}</button>
      </form>
      {items.length > 0 && (
        <ul aria-label={t.adminMembers} className="bv-glass mt-6 divide-y divide-[var(--bv-line)] rounded-xl">
          {items.map((member) => (
            <li key={member.id} className="space-y-3 p-4 sm:p-5">
              <MemberSummary member={member} heading="h2" />
              <div className="flex flex-wrap gap-2">
                <MemberActions member={member} onChange={reload} />
              </div>
            </li>
          ))}
        </ul>
      )}
      <ListStatus status={status} isEmpty={items.length === 0} emptyText={t.noUsersFound} hasMore={hasMore} onMore={items.length === 0 ? reload : loadMore} />
    </section>
  );
}
