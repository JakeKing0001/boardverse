import { readFileSync } from 'node:fs';
import { Chess, type Square } from 'chess.js';
import { describe, expect, it } from 'vitest';
import { lessonKind, LESSONS_PER_UNIT, UNITS } from './course';
import {
  expectedMove, judgeMove, judgeTap, solverColor, startExercise,
  type Exercise, type UnitContent,
} from './exercise';

const read = (name: string): UnitContent => JSON.parse(readFileSync(`public/course/v1/${name}.json`, 'utf8'));

/** Risolve un esercizio seguendo i suggerimenti, come farebbe chi li usa tutti. */
function solve(exercise: Exercise): boolean {
  let state = startExercise(exercise);
  if (exercise.k === 'quiz') return exercise.ok >= 0 && exercise.ok < exercise.options.length;
  if (exercise.k === 'tap') {
    const verdicts = exercise.ok.split(' ').map((square) => {
      const outcome = judgeTap(exercise, state, square)!;
      state = outcome.state;
      return outcome.verdict;
    });
    return verdicts.at(-1) === 'solved' && !verdicts.includes('wrong');
  }
  for (let step = 0; step < 12; step += 1) {
    const move = expectedMove(exercise, state);
    if (!move) return false;
    const outcome = judgeMove(exercise, state, move.slice(0, 2) as Square, move.slice(2, 4) as Square);
    if (outcome?.verdict === 'solved') return true;
    if (outcome?.verdict !== 'right') return false;
    state = outcome.reply?.state ?? outcome.state;
  }
  return false;
}

describe('contenuti del corso', () => {
  const contents = UNITS.map((unit) => read(`u${unit.number}`));

  it('ha 199 unità di dieci lezioni, ognuna con il contenuto del suo tipo', () => {
    expect(UNITS).toHaveLength(199);
    contents.forEach((content, index) => {
      expect(content.lessons).toHaveLength(LESSONS_PER_UNIT);
      content.lessons.forEach((lesson, lessonIndex) => {
        const isMatch = lessonKind(index + 1, lessonIndex + 1) === 'match';
        expect(Boolean(lesson.match), `unità ${index + 1}, lezione ${lessonIndex + 1}`).toBe(isMatch);
        if (!isMatch) expect(lesson.x!.length).toBeGreaterThanOrEqual(4);
      });
    });
  });

  it('ha solo esercizi che si possono risolvere', () => {
    const broken = contents.flatMap((content, unit) => content.lessons.flatMap((lesson, index) => (
      (lesson.x ?? []).flatMap((exercise, position) => (solve(exercise) ? [] : [`${unit + 1}.${index + 1}.${position + 1}`]))
    )));
    expect(broken).toEqual([]);
  }, 120_000);

  it('non ripete lo stesso problema in due lezioni', () => {
    const lines = contents.flatMap((content) => content.lessons.flatMap((lesson) => lesson.x ?? []))
      .filter((exercise) => exercise.k === 'line').map((exercise) => `${exercise.f} ${exercise.m}`);
    expect(new Set(lines).size).toBe(lines.length);
  });

  it('comincia le partite da posizioni ancora aperte', () => {
    for (const { match } of contents.flatMap((content) => content.lessons)) {
      if (match) expect(new Chess(match.f).isGameOver()).toBe(false);
    }
  });

  it('ha una prova di livello per ogni sezione dopo la prima', () => {
    for (let section = 2; section <= 7; section += 1) {
      const [{ x }] = read(`s${section}`).lessons;
      expect(x).toHaveLength(12);
      expect(x!.every((exercise) => solve(exercise) && ['w', 'b'].includes(solverColor(exercise)))).toBe(true);
    }
  });
});
