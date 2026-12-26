import { supabase } from '../lib/supabase';
import type { UnitContent } from '../src/lib/learn/exercise';
import { readProgress, type LearnProgress } from '../src/lib/learn/progress';

const STORAGE_KEY = 'boardverse-learn';

/** Esercizi di un'unità (`u12`) o di una prova di livello (`s3`). */
export async function getCourseContent(name: string, signal?: AbortSignal): Promise<UnitContent> {
  const response = await fetch(`/course/v1/${name}.json`, { signal });
  if (!response.ok) throw new Error(`Lezione non disponibile: ${response.status}`);
  return response.json();
}

function readLocal(): string | null {
  try {
    return window.localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

function parseLocal(): LearnProgress {
  try {
    return readProgress(JSON.parse(readLocal() ?? 'null'));
  } catch {
    return readProgress(null);
  }
}

/** Manda i progressi al profilo: il database li unisce a quelli che ha già. */
async function syncProgress(progress: LearnProgress): Promise<LearnProgress> {
  const sent = readLocal();
  const { data, error } = await supabase.rpc('sync_learn_progress', {
    p_units: progress.units,
    p_days: progress.days,
    p_review: progress.review,
  });
  if (error) throw error;
  // Quello che si è aggiunto nel frattempo resta qui per il prossimo invio.
  if (sent !== null && readLocal() === sent) window.localStorage.removeItem(STORAGE_KEY);
  return readProgress(data);
}

export interface LoadedProgress {
  progress: LearnProgress;
  /** Falso se il profilo non si è potuto aggiornare: i progressi restano su questo dispositivo. */
  isSaved: boolean;
}

/** I progressi fatti senza account passano al profilo al primo accesso. */
export async function loadProgress(isSignedIn: boolean): Promise<LoadedProgress> {
  const progress = parseLocal();
  if (!isSignedIn) return { progress, isSaved: true };
  try {
    return { progress: await syncProgress(progress), isSaved: true };
  } catch (error) {
    console.warn('Progressi del corso non sincronizzati:', error);
    return { progress, isSaved: false };
  }
}

export async function saveProgress(progress: LearnProgress, isSignedIn: boolean): Promise<LoadedProgress> {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // Senza memoria locale i progressi valgono fino alla chiusura della pagina.
  }
  return isSignedIn ? syncProgress(progress).then(
    (merged) => ({ progress: merged, isSaved: true }),
    (error) => {
      console.warn('Progressi del corso non sincronizzati:', error);
      return { progress, isSaved: false };
    },
  ) : { progress, isSaved: true };
}
