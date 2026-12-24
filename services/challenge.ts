export type ChallengeDifficulty = 'beginner' | 'intermediate' | 'advanced' | 'expert';

interface ChallengeText {
  title: string;
  description: string;
  theme: string;
  hint: string | null;
}

export interface ChessChallenge extends ChallengeText {
  id: number;
  fen: string;
  number_moves: number;
  cpu_moves: string[] | null;
  created_at: string;
  difficulty: ChallengeDifficulty;
  rating: number;
  sort_order: number | null;
  /** Testi nelle altre lingue; l'italiano è nei campi principali. */
  translations?: Record<string, Partial<ChallengeText>>;
}

export const localizeChallenge = (challenge: ChessChallenge, language: string): ChallengeText => ({
  ...challenge,
  ...challenge.translations?.[language],
});

export const getChallenge = async (): Promise<ChessChallenge[]> => {
  const { getApiHeaders } = await import('../lib/api');
  const response = await fetch('/api/challenge', {
    method: 'GET',
    headers: await getApiHeaders(),
  });

  if (!response.ok) {
    throw new Error(`Errore: ${response.status} - ${response.statusText}`);
  }

  return response.json();
};
