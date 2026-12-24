/** Giorni di fila risolti fino a oggi. Se oggi manca ancora, la serie di ieri vale. */
export function getDailyStreak(solvedDays: string[], today: string): number {
  const solved = new Set(solvedDays);
  const day = new Date(`${today}T00:00:00Z`);
  if (!solved.has(today)) day.setUTCDate(day.getUTCDate() - 1);
  let streak = 0;
  while (solved.has(day.toISOString().slice(0, 10))) {
    streak += 1;
    day.setUTCDate(day.getUTCDate() - 1);
  }
  return streak;
}
