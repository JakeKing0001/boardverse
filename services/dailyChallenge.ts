import { supabase } from '../lib/supabase';
import type { ChessChallenge } from './challenge';

export interface DailyChallenge {
  /** Giorno in Italia, AAAA-MM-GG: lo decide il database, uguale per tutti. */
  day: string;
  challengeId: number;
  solvedDays: string[];
}

const GUEST_DAYS_KEY = 'boardverse-daily-days';

function readGuestDays(): string[] {
  try {
    const days: unknown = JSON.parse(window.localStorage.getItem(GUEST_DAYS_KEY) ?? '[]');
    return Array.isArray(days) ? days.filter((day) => typeof day === 'string') : [];
  } catch {
    return [];
  }
}

export const getDailyChallenge = async (): Promise<DailyChallenge> => {
  const { data, error } = await supabase.rpc('get_daily_challenge');
  if (error) throw error;
  return { ...data, solvedDays: data.solvedDays ?? readGuestDays() };
};

/** Senza account la serie resta su questo dispositivo. */
export const rememberGuestSolution = async (challengeId: ChessChallenge['id']): Promise<void> => {
  const daily = await getDailyChallenge();
  if (daily.challengeId !== challengeId || daily.solvedDays.includes(daily.day)) return;
  window.localStorage.setItem(GUEST_DAYS_KEY, JSON.stringify([...daily.solvedDays, daily.day]));
};
