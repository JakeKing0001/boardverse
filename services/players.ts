import { supabase } from '../lib/supabase';
import type { TimeCategory } from '../src/lib/timeCategory';

/** Punteggio in un tipo di partita e posto nella sua classifica. */
export interface Standing {
  category: TimeCategory;
  rating: number;
  games: number;
  /** Nullo per chi non è in classifica. */
  position: number | null;
  total: number;
}

export interface PlayerGame {
  id: string;
  /** Nullo se il profilo dell'avversario non è visibile. */
  opponentId: number | null;
  opponentName: string | null;
  playedWhite: boolean;
  result: 'win' | 'loss' | 'draw';
  ratingChange: number | null;
  time: number;
  playedAt: string;
}

export interface PlayerProfile {
  id: number;
  username: string;
  fullName: string | null;
  avatar: string | null;
  bio: string | null;
  location: string | null;
  createdAt: string | null;
  online: boolean;
  lastSeen: string | null;
  ratings: Standing[];
  wins: number;
  losses: number;
  draws: number;
  relation: 'self' | 'friend' | 'sent' | 'received' | 'none' | 'closed';
  /** Nullo se il giocatore tiene privata la cronologia. */
  games: PlayerGame[] | null;
}

export interface LeaderboardRow {
  id: number;
  username: string;
  rating: number;
  wins: number;
  losses: number;
  draws: number;
  position: number;
}

export interface Leaderboard {
  total: number;
  players: LeaderboardRow[];
  me: LeaderboardRow | null;
  hasPlayed: boolean;
}

/** Nullo se il profilo non esiste o non è visibile a chi lo chiede. */
export const getPlayerProfile = async (userId: number): Promise<PlayerProfile | null> => {
  const { data, error } = await supabase.rpc('get_player_profile', { target_user_id: userId });
  if (error) throw error;
  return data as PlayerProfile | null;
};

export const getLeaderboard = async (category: TimeCategory, onlyFriends: boolean): Promise<Leaderboard> => {
  const { data, error } = await supabase.rpc('get_leaderboard', { game_category: category, only_friends: onlyFriends });
  if (error) throw error;
  return data as Leaderboard;
};
