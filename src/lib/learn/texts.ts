import { formatText } from '../formatText';
import type { Exercise } from './exercise';

export interface CourseTexts {
  ui: Record<string, string>;
  /** Titolo e obiettivo di ogni sezione. */
  sections: string[][];
  cards: Record<string, string>;
  /** Titolo, prima scheda, seconda scheda, suggerimento. */
  topics: Record<string, string[]>;
  ask: Record<string, string>;
  why: Record<string, string>;
  options: Record<string, string>;
  pieces: Record<string, string>;
}

export async function loadCourseTexts(language: string): Promise<CourseTexts> {
  switch (language) {
    case 'en': return (await import('../../data/learn/en.json')).default;
    case 'es': return (await import('../../data/learn/es.json')).default;
    case 'fr': return (await import('../../data/learn/fr.json')).default;
    case 'de': return (await import('../../data/learn/de.json')).default;
    default: return (await import('../../data/learn/it.json')).default;
  }
}

/** Titolo di un'unità; il numero distingue gli argomenti che tornano più avanti. */
export function unitTitle(texts: CourseTexts, unit: { topic: string; round: number }): string {
  const title = texts.topics[unit.topic][0];
  return unit.round > 1 ? `${title} ${unit.round}` : title;
}

function askKey(exercise: Exclude<Exercise, { k: 'line' }>): string {
  if (exercise.k !== 'tour' || exercise.ask !== 'reach') return exercise.ask;
  if (exercise.avoid) return 'reachSafe';
  return exercise.goals.includes(' ') ? 'reachMany' : 'reach';
}

/** Domanda da mostrare. `step` sono le mosse già fatte in un problema. */
export function askText(exercise: Exercise, texts: CourseTexts, step = 0): string {
  if (exercise.k !== 'line') {
    return formatText(texts.ask[askKey(exercise)], { square: exercise.k === 'tap' ? exercise.ok : '' });
  }
  const side = exercise.f.split(' ')[1] === 'w' ? 'Black' : 'White';
  if (!exercise.why?.some(([key]) => key === 'mate')) return texts.ui[`line${side}`];
  return formatText(texts.ui[`mate${side}`], { n: exercise.m.split(' ').length / 2 - step });
}

/** Spiegazione di un esercizio risolto, una frase per motivo. */
export function explainExercise(exercise: Exercise, texts: CourseTexts, language: string): string[] {
  if (exercise.k !== 'line') return [texts.why[askKey(exercise)]];
  return (exercise.why ?? []).map(([key, ...values]) => {
    const template = texts.why[key];
    if (key === 'gain') return formatText(template, { n: values[0] });
    if (key !== 'fork' && key !== 'mate') return template;
    const [piece, square, targets = ''] = values;
    const names = [...targets].map((target) => texts.pieces[target]);
    return formatText(template, {
      piece: texts.pieces[piece], square, targets: new Intl.ListFormat(language).format(names),
    });
  });
}
