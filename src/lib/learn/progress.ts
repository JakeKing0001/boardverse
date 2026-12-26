import { LESSONS_PER_UNIT, TEST_LESSON, UNITS } from './course';

/** Quante volte è stato rivisto, a che passo è arrivato, quando torna. */
export type ReviewEntry = [count: number, step: number, due: string];

export interface LearnProgress {
  /** Per ogni unità, un bit per lezione finita. */
  units: number[];
  /** Giorni con almeno una lezione finita, AAAA-MM-GG. */
  days: string[];
  /** Esercizi sbagliati da rivedere; la chiave è `unità.lezione.esercizio`. */
  review: Record<string, ReviewEntry>;
}

/** Giorni fra un ripasso e il successivo. Finiti questi, l'esercizio non torna più. */
export const REVIEW_STEPS = [1, 3, 7, 21];
const MAX_REVIEW = 200;
const MAX_DAYS = 800;

export const emptyProgress = (): LearnProgress => ({ units: UNITS.map(() => 0), days: [], review: {} });

const bit = (lesson: number) => 1 << (lesson - 1);

export function isLessonDone(progress: LearnProgress, unit: number, lesson: number): boolean {
  return (progress.units[unit - 1] & bit(lesson)) !== 0;
}

/** Superare la prova chiude l'unità, anche senza le altre lezioni. */
export const isUnitDone = (progress: LearnProgress, unit: number) => isLessonDone(progress, unit, TEST_LESSON);

export function countDoneLessons(progress: LearnProgress, unit: number): number {
  let count = 0;
  for (let lesson = 1; lesson <= LESSONS_PER_UNIT; lesson += 1) {
    if (isLessonDone(progress, unit, lesson)) count += 1;
  }
  return count;
}

/** Prima lezione non fatta nella prima unità aperta; nullo a corso finito. */
export function nextLesson(progress: LearnProgress): { unit: number; lesson: number } | null {
  const unit = UNITS.find(({ number }) => !isUnitDone(progress, number));
  if (!unit) return null;
  for (let lesson = 1; lesson < TEST_LESSON; lesson += 1) {
    if (!isLessonDone(progress, unit.number, lesson)) return { unit: unit.number, lesson };
  }
  return { unit: unit.number, lesson: TEST_LESSON };
}

export function addDays(day: string, amount: number): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + amount);
  return date.toISOString().slice(0, 10);
}

/** Giorno di oggi per chi gioca, nel suo fuso orario. */
export function localDay(now = new Date()): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export function addStudyDay(progress: LearnProgress, today: string): LearnProgress {
  if (progress.days.includes(today)) return progress;
  return { ...progress, days: [...progress.days, today].sort().slice(-MAX_DAYS) };
}

export function finishLesson(progress: LearnProgress, unit: number, lesson: number, today: string): LearnProgress {
  const units = [...progress.units];
  units[unit - 1] |= bit(lesson);
  return addStudyDay({ ...progress, units }, today);
}

/** Prova di livello superata: tutte le unità prima di quella sezione sono fatte. */
export function skipToSection(progress: LearnProgress, section: number, today: string): LearnProgress {
  const units = progress.units.map((mask, index) => (UNITS[index].section < section ? mask | bit(TEST_LESSON) : mask));
  return addStudyDay({ ...progress, units }, today);
}

/** Un errore fa ripartire l'esercizio dal primo passo; una risposta giusta lo allontana. */
export function recordAnswer(progress: LearnProgress, id: string, isRight: boolean, today: string): LearnProgress {
  const entry = progress.review[id];
  if (!entry && isRight) return progress;
  const [count, step] = entry ?? [0, 0];
  const next = isRight ? step + 1 : 0;
  const review = { ...progress.review, [id]: [count + 1, next, addDays(today, REVIEW_STEPS[next] ?? 0)] as ReviewEntry };
  return { ...progress, review: trimReview(review) };
}

const isMastered = ([, step]: ReviewEntry) => step >= REVIEW_STEPS.length;

function trimReview(review: LearnProgress['review']): LearnProgress['review'] {
  const entries = Object.entries(review);
  if (entries.length <= MAX_REVIEW) return review;
  // Prima escono quelli imparati, poi quelli che tornerebbero più tardi.
  entries.sort(([, a], [, b]) => Number(isMastered(a)) - Number(isMastered(b)) || a[2].localeCompare(b[2]));
  return Object.fromEntries(entries.slice(0, MAX_REVIEW));
}

/** Esercizi da rivedere oggi, dal più vecchio. */
export function dueReviews(progress: LearnProgress, today: string): string[] {
  return Object.entries(progress.review)
    .filter(([, entry]) => !isMastered(entry) && entry[2] <= today)
    .sort(([, a], [, b]) => a[2].localeCompare(b[2]))
    .map(([id]) => id);
}

/** Legge progressi arrivati dal browser o dal database, scartando quello che non torna. */
export function readProgress(value: unknown): LearnProgress {
  const empty = emptyProgress();
  if (typeof value !== 'object' || value === null) return empty;
  const { units, days, review } = value as Record<string, unknown>;
  return {
    units: empty.units.map((_, index) => {
      const mask = Array.isArray(units) ? units[index] : 0;
      return Number.isInteger(mask) ? (mask as number) & (2 ** LESSONS_PER_UNIT - 1) : 0;
    }),
    days: Array.isArray(days) ? days.filter((day) => typeof day === 'string' && /^\d{4}-\d\d-\d\d$/.test(day)) : [],
    review: Object.fromEntries(Object.entries(review ?? {}).filter(([id, entry]) => (
      /^\d+\.\d+\.\d+$/.test(id) && Array.isArray(entry) && entry.length === 3
      && Number.isInteger(entry[0]) && Number.isInteger(entry[1]) && typeof entry[2] === 'string'
    ))) as LearnProgress['review'],
  };
}
