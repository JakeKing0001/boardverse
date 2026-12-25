import type { ChallengeDifficulty } from '../../../services/challenge';

/** Chiavi dei testi con i nomi delle difficoltà, dalla più bassa. */
export const DIFFICULTY_LABELS: Record<ChallengeDifficulty, string> = {
  beginner: 'difficultyBase',
  intermediate: 'difficultyMid',
  advanced: 'difficultyAdvanced',
  expert: 'difficultyExpert',
};
