import { getApiHeaders } from '../lib/api';
import { supabase } from '../lib/supabase';
import type { GameCursor, GameSummary } from '../src/types/domain';

export interface StoredGameMove {
  id?: number;
  from_sq: string;
  to_sq: string;
  moved_by?: number;
  promotion?: string | null;
  ply?: number;
  created_at?: string;
}

interface GamesPage {
  games: GameSummary[];
  nextCursor: GameCursor | null;
}

const parseJson = async <T>(response: Response): Promise<T> => {
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data?.error || `Request failed with status ${response.status}`);
  }
  return data as T;
};

const getGamesPage = async (
  scope: 'open' | 'finished',
  before?: GameCursor | null,
): Promise<GamesPage> => {
  const params = new URLSearchParams({ scope, limit: '30' });
  if (before) {
    params.set('beforeCreatedAt', before.createdAt);
    params.set('beforeId', String(before.id));
  }

  const response = await fetch(`/api/games?${params.toString()}`, {
    headers: await getApiHeaders(),
    cache: 'no-store',
  });
  return parseJson<GamesPage>(response);
};

/** Partite pubbliche in attesa di un avversario. */
export const getOpenGames = (before?: GameCursor | null) => getGamesPage('open', before);

/** Partite finite di chi ha fatto l'accesso, dalla più recente. */
export const getFinishedGames = (before?: GameCursor | null) => getGamesPage('finished', before);

export const createGame = async (input: {
  name: string;
  time: number;
  isPrivate: boolean;
}): Promise<GameSummary> => {
  const response = await fetch('/api/games', {
    method: 'POST',
    headers: await getApiHeaders(),
    body: JSON.stringify(input),
  });
  return parseJson<GameSummary>(response);
};

export const joinGame = async (input: {
  gameId?: string;
  joinCode?: string;
}): Promise<GameSummary> => {
  const response = await fetch('/api/games/join', {
    method: 'POST',
    headers: await getApiHeaders(),
    body: JSON.stringify(input),
  });
  return parseJson<GameSummary>(response);
};

export const submitGameMove = async (
  gameId: string,
  input: { from: string; to: string; promotion?: string },
): Promise<StoredGameMove> => {
  const response = await fetch(`/api/games/${gameId}/moves`, {
    method: 'POST',
    headers: await getApiHeaders(),
    body: JSON.stringify(input),
  });
  return parseJson<StoredGameMove>(response);
};

export const getGame = async (gameId: string): Promise<GameSummary | null> => {
  const { data, error } = await supabase
    .from('games')
    .select('*')
    .eq('id', gameId)
    .maybeSingle();
  if (error) throw error;
  return data as GameSummary | null;
};

type GameAction = 'resign_game' | 'offer_draw' | 'decline_draw' | 'request_rematch' | 'claim_timeout';

/** Abbandono, patta, tempo e rivincita: il database controlla chi gioca e chi può farlo. */
export const runGameAction = async (action: GameAction, gameId: string): Promise<void> => {
  const { error } = await supabase.rpc(action, { target_game_id: gameId });
  if (error) throw error;
};
