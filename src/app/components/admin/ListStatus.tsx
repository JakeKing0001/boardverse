import { usePieceContext } from '../PieceContext';

interface ListStatusProps {
  status: 'loading' | 'ready' | 'error';
  isEmpty: boolean;
  emptyText: string;
  hasMore: boolean;
  onMore: () => void;
}

/** Sotto un elenco: caricamento, errore, elenco vuoto oppure il pulsante per la pagina dopo. */
export default function ListStatus({ status, isEmpty, emptyText, hasMore, onMore }: ListStatusProps) {
  const { t } = usePieceContext();
  if (status === 'loading') return <p role="status" className="mt-6 text-[var(--bv-muted)]">{t.loading}</p>;
  if (status === 'error') {
    return (
      <div className="mt-6">
        <p role="alert" className="font-semibold text-[var(--bv-danger)]">{t.dataLoadError}</p>
        <button type="button" onClick={onMore} className="bv-button-ghost mt-3">{t.retry}</button>
      </div>
    );
  }
  if (isEmpty) return <p className="mt-6 text-[var(--bv-muted)]">{emptyText}</p>;
  if (!hasMore) return null;
  return <button type="button" onClick={onMore} className="bv-button-ghost mt-5 w-full">{t.showMore}</button>;
}
