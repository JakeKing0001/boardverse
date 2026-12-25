/** Ogni tipo di partita ha il suo punteggio Elo e la sua classifica. */
export const TIME_CATEGORIES = ['quick', 'standard', 'daily'] as const;
export type TimeCategory = (typeof TIME_CATEGORIES)[number];

/** Stessi limiti di private.game_category nel database. */
export const getTimeCategory = (seconds: number): TimeCategory => {
  if (seconds < 300) return 'quick';
  return seconds < 86_400 ? 'standard' : 'daily';
};

export const isTimeCategory = (value: unknown): value is TimeCategory => (
  TIME_CATEGORIES.includes(value as TimeCategory)
);
