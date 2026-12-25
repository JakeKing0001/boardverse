import type { TimeCategory } from '../lib/timeCategory';

export type GameStatus = 'waiting' | 'playing' | 'complete';
export type GameResult = 'white' | 'black' | 'draw' | null;

export type GameEndReason =
  | 'checkmate'
  | 'timeout'
  | 'resignation'
  | 'agreement'
  | 'stalemate'
  | 'repetition'
  | 'fifty_moves'
  | 'insufficient_material';

export interface GameSummary {
  id: string;
  name: string;
  host_id: number;
  guest_id: number | null;
  status: GameStatus;
  winner_id: number | null;
  result: GameResult;
  is_private: boolean;
  join_code?: string;
  /** Amico invitato: solo lui può entrare. */
  invited_id?: number | null;
  invite_declined?: boolean;
  time: number;
  created_at: string;
  completed_at?: string | null;
  end_reason?: GameEndReason | null;
  /** Variazione del punteggio Elo, null se la partita non conta. */
  host_rating_change?: number | null;
  guest_rating_change?: number | null;
  draw_offer_by?: number | null;
  rematch_offer_by?: number | null;
  rematch_game_id?: string | null;
}

export interface GameCursor {
  createdAt: string;
  id: string;
}

export interface ChatMessage {
  id: number;
  sender_id: number;
  receiver_id: number;
  text: {
    content?: string;
    text?: string;
  };
  unread: number;
  sent_at: string;
}

export interface MessageCursor {
  sentAt: string;
  id: number;
}

export interface PaginatedMessages {
  messages: ChatMessage[];
  nextCursor: MessageCursor | null;
}

export interface ConversationSummary {
  friend_id: number;
  last_message: string | null;
  last_sent_at: string | null;
  unread_count: number;
}

export interface UserProfile {
  id: number;
  created_at?: string;
  auth_user_id?: string | null;
  email?: string | null;
  full_name?: string | null;
  username?: string | null;
  avatar?: string | null;
  bio?: string | null;
  location?: string | null;
  birthdate?: string | null;
  language?: string | null;
  theme?: string | null;
  last_seen?: string | null;
  ratings?: Record<TimeCategory, number>;
  notifications_app?: boolean;
  notifications_email?: boolean;
  game_invites?: boolean;
  friend_requests?: boolean;
  profile_visibility?: string;
  show_online_status?: boolean;
  show_play_history?: boolean;
  allow_friend_requests?: boolean;
  color_blind_mode?: boolean;
  text_size?: string;
  is_admin?: boolean;
  /** Presente finché l'account è sospeso. */
  suspended_at?: string | null;
  suspension_reason?: string | null;
  /** Parti del profilo tolte da un amministratore e non ancora lette dal giocatore. */
  removed_by_admin?: string[];
  online?: boolean;
  /** Profilo senza nome che prende il posto di chi ha eliminato l'account. */
  isDeleted?: boolean;
}

export interface Friendship {
  id: number;
  user_id: number;
  friend_id: number;
}

export interface FriendProfile extends Friendship {
  /** Id del profilo dell'amico, chiunque dei due abbia chiesto l'amicizia. */
  profileId: number;
  username?: string;
  avatar?: string;
  online: boolean;
  lastSeen?: string;
}

export interface FriendRequest {
  id: number;
  sender_id: number;
  receiver_id: number;
  sent_at: string;
}

export interface FriendRequestDisplay extends FriendRequest {
  username?: string;
  avatar?: string;
  requestDate: string;
}

export interface CompletedChallenge {
  id?: number;
  user_id?: number;
  challenge_id: number;
}
