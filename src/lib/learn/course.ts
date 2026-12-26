import outline from '../../data/learn/outline.json';

export type LessonKind = 'discover' | 'practice' | 'match' | 'review' | 'test';

export interface CourseUnit {
  /** Da 1 a 199. */
  number: number;
  /** Indice della sezione, da 0 a 6. */
  section: number;
  topic: string;
  /** Quante volte l'argomento è già comparso, questa compresa. */
  round: number;
}

const LESSON_KINDS: LessonKind[] = [
  'discover', 'practice', 'practice', 'practice', 'match', 'practice', 'practice', 'practice', 'review', 'test',
];

export const LESSONS_PER_UNIT = LESSON_KINDS.length;
export const TEST_LESSON = LESSONS_PER_UNIT;
/** Errori permessi nella prova di fine unità e nella prova di livello. */
export const TEST_MISTAKES = 2;
// Nelle prime unità non si conoscono ancora le regole per giocare una partita.
const FIRST_UNIT_WITH_MATCH = 5;

export const SECTION_LEVELS: number[] = outline.map((section) => section.level);

const seen: Record<string, number> = {};
export const UNITS: CourseUnit[] = outline
  .flatMap((section, index) => section.topics.map((topic) => ({ section: index, topic })))
  .map((unit, index) => {
    seen[unit.topic] = (seen[unit.topic] ?? 0) + 1;
    return { ...unit, number: index + 1, round: seen[unit.topic] };
  });

export const getUnit = (number: number): CourseUnit | undefined => UNITS[number - 1];

export function lessonKind(unit: number, lesson: number): LessonKind {
  const kind = LESSON_KINDS[lesson - 1];
  return kind === 'match' && unit < FIRST_UNIT_WITH_MATCH ? 'practice' : kind;
}

export const lessonHref = (unit: number, lesson: number) => `/learn/${unit}/${lesson}`;
