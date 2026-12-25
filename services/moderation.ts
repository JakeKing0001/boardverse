import { supabase } from '../lib/supabase';

export type ReportReason = 'message' | 'profile' | 'cheating' | 'other';

export interface BlockedPlayer {
  id: number;
  name: string;
  avatar: string | null;
}

/** Finisce l'amicizia e toglie richieste e inviti tra i due. L'altro non viene avvisato. */
export const blockPlayer = async (playerId: number): Promise<void> => {
  const { error } = await supabase.rpc('block_player', { target_user_id: playerId });
  if (error) throw error;
};

export const unblockPlayer = async (playerId: number): Promise<void> => {
  const { error } = await supabase.rpc('unblock_player', { target_user_id: playerId });
  if (error) throw error;
};

export const getBlockedPlayers = async (): Promise<BlockedPlayer[]> => {
  const { data, error } = await supabase.rpc('get_blocked_players');
  if (error) throw error;
  return data as BlockedPlayer[];
};

/** Con `messageId` il database copia nella segnalazione il testo di quel messaggio. */
export const reportPlayer = async (report: {
  playerId: number;
  reason: ReportReason;
  details: string;
  messageId?: number;
}): Promise<void> => {
  const { error } = await supabase.rpc('report_player', {
    target_user_id: report.playerId,
    report_reason: report.reason,
    report_details: report.details,
    target_message_id: report.messageId ?? null,
  });
  if (error) throw error;
};

/** Il giocatore ha letto che cosa è stato tolto dal suo profilo. */
export const dismissRemovedNotice = async (): Promise<void> => {
  const { error } = await supabase.rpc('dismiss_removed_notice');
  if (error) throw error;
};
