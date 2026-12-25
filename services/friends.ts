import { supabase } from '../lib/supabase';
import type { FriendRequest, Friendship } from '../src/types/domain';

/** Richieste di amicizia inviate e ricevute. */
export const getRequests = async (): Promise<FriendRequest[]> => {
  const { data, error } = await supabase
    .from('friend_requests')
    .select('id, sender_id, receiver_id, sent_at');
  if (error) throw error;
  return data as FriendRequest[];
};

export const getFriends = async (): Promise<Friendship[]> => {
  const { data, error } = await supabase
    .from('friendships')
    .select('id, user_id, friend_id');
  if (error) throw error;
  return data as Friendship[];
};

/** `friends` se l'altro giocatore aveva già chiesto l'amicizia. */
export const sendFriendRequest = async (userId: number): Promise<'sent' | 'friends'> => {
  const { data, error } = await supabase.rpc('send_friend_request', { target_user_id: userId });
  if (error) throw error;
  return data as 'sent' | 'friends';
};

export const answerFriendRequest = async (requestId: number, accept: boolean): Promise<void> => {
  const { error } = await supabase.rpc('answer_friend_request', { request_id: requestId, accept });
  if (error) throw error;
};

export const removeFriendship = async (friendshipId: number): Promise<void> => {
  const { error } = await supabase.from('friendships').delete().eq('id', friendshipId);
  if (error) throw error;
};
