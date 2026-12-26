"use client";

import { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { getBlockedPlayers, unblockPlayer, type BlockedPlayer } from '../../../services/moderation';
import { formatText } from '../../lib/formatText';
import Avatar from './Avatar';
import { usePieceContext } from './PieceContext';

/** Elenco delle persone bloccate, con il pulsante per sbloccarle. */
export default function BlockedPlayers() {
  const { t, refreshSocial } = usePieceContext();
  const [players, setPlayers] = useState<BlockedPlayer[] | null>(null);
  const [hasFailed, setHasFailed] = useState(false);

  const load = useCallback(async () => {
    try {
      setPlayers(await getBlockedPlayers());
      setHasFailed(false);
    } catch (error) {
      console.error('Unable to load the blocked players:', error);
      setHasFailed(true);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const unblock = async (player: BlockedPlayer) => {
    try {
      await unblockPlayer(player.id);
      toast.success(formatText(t.unblockDone, { name: player.name }));
      await Promise.all([load(), refreshSocial()]);
    } catch (error) {
      console.error('Unable to unblock the player:', error);
      toast.error(t.unblockError);
    }
  };

  return (
    <section aria-labelledby="blocked-players-title" className="bv-glass mt-6 rounded-3xl p-6 shadow-lg">
      <h2 id="blocked-players-title" className="text-xl font-bold">{t.blockedPlayers}</h2>
      {hasFailed && (
        <>
          <p role="alert" className="mt-2 text-[var(--bv-danger)]">{t.dataLoadError}</p>
          <button type="button" onClick={load} className="bv-button-ghost mt-3">{t.retry}</button>
        </>
      )}
      {players?.length === 0 && <p className="mt-2 text-[var(--bv-muted)]">{t.blockedPlayersNone}</p>}
      {players && players.length > 0 && (
        <ul aria-label={t.blockedPlayers} className="mt-4 divide-y divide-[var(--bv-line)]">
          {players.map((player) => (
            <li key={player.id} className="flex items-center gap-3 py-3">
              <Avatar src={player.avatar} name={player.name} size={40} className="h-10 w-10 shrink-0 rounded-lg object-cover" />
              <span className="min-w-0 flex-1 truncate font-semibold">{player.name}</span>
              <button type="button" onClick={() => unblock(player)} aria-label={`${t.unblock} ${player.name}`} className="bv-button-ghost shrink-0 text-sm">
                {t.unblock}
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
