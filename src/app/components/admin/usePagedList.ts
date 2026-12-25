import { useCallback, useEffect, useRef, useState } from 'react';
import { PAGE_SIZE } from '../../../../services/admin';

/** Elenco letto a pagine, dal più recente. `load` va tenuta stabile: quando cambia si riparte da capo. */
export function usePagedList<Item extends { id: number }>(load: (beforeId?: number) => Promise<Item[]>) {
  const [items, setItems] = useState<Item[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [hasMore, setHasMore] = useState(false);
  const lastRequest = useRef(0);

  const read = useCallback(async (beforeId?: number) => {
    const request = ++lastRequest.current;
    setStatus('loading');
    try {
      const page = await load(beforeId);
      // Una ricerca più recente ha già preso il posto di questa.
      if (request !== lastRequest.current) return;
      setItems((current) => (beforeId === undefined ? page : [...current, ...page]));
      setHasMore(page.length === PAGE_SIZE);
      setStatus('ready');
    } catch (error) {
      if (request !== lastRequest.current) return;
      console.error('Unable to load the list:', error);
      setStatus('error');
    }
  }, [load]);

  const reload = useCallback(() => read(), [read]);
  const lastId = items.at(-1)?.id;
  const loadMore = () => read(lastId);

  useEffect(() => { void reload(); }, [reload]);

  return { items, status, hasMore, reload, loadMore };
}
