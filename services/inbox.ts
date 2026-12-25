import { supabase } from '../lib/supabase';

/** Quello che aspetta il giocatore, più la presenza dei suoi amici. */
export interface Inbox {
  friends: { id: number; name: string; online: boolean; lastSeen: string | null }[];
  /** Richieste di amicizia ricevute. */
  requests: { id: number; senderId: number; name: string }[];
  invites: { gameId: string; name: string; time: number }[];
  /** Partite create dal giocatore in cui non è ancora entrato nessuno. */
  waiting: { gameId: string; name: string; invitedName: string | null; declined: boolean; time: number }[];
  games: { gameId: string; name: string; time: number; myTurn: boolean }[];
  unread: { friendId: number; name: string; count: number }[];
}

/** Segna la visita e legge le novità. */
export const checkIn = async (): Promise<Inbox> => {
  const { data, error } = await supabase.rpc('check_in');
  if (error) throw error;
  return data as Inbox;
};

/** Falso finché nel database non c'è la chiave del servizio di posta. */
export const areEmailAlertsAvailable = async (): Promise<boolean> => {
  const { data, error } = await supabase.rpc('email_alerts_available');
  if (error) throw error;
  return data === true;
};
