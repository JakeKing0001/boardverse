import { describe, expect, it } from 'vitest';
import { UNITS } from './course';
import {
  addDays, countDoneLessons, dueReviews, emptyProgress, finishLesson, isUnitDone, localDay, nextLesson,
  readProgress, recordAnswer, REVIEW_STEPS, skipToSection,
} from './progress';

const TODAY = '2026-12-26';

describe('progressi del corso', () => {
  it('propone la prima lezione non fatta', () => {
    let progress = emptyProgress();
    expect(nextLesson(progress)).toEqual({ unit: 1, lesson: 1 });
    progress = finishLesson(progress, 1, 1, TODAY);
    expect(nextLesson(progress)).toEqual({ unit: 1, lesson: 2 });
    expect(progress.days).toEqual([TODAY]);
    expect(countDoneLessons(progress, 1)).toBe(1);
  });

  it('la prova chiude l’unità anche senza le altre lezioni', () => {
    const progress = finishLesson(emptyProgress(), 1, 10, TODAY);
    expect(isUnitDone(progress, 1)).toBe(true);
    expect(nextLesson(progress)).toEqual({ unit: 2, lesson: 1 });
  });

  it('la prova di livello chiude le sezioni prima', () => {
    const progress = skipToSection(emptyProgress(), 2, TODAY);
    const next = nextLesson(progress)!;
    expect(UNITS[next.unit - 1].section).toBe(2);
    expect(isUnitDone(progress, next.unit)).toBe(false);
  });

  it('a corso finito non propone niente', () => {
    expect(nextLesson(skipToSection(emptyProgress(), 7, TODAY))).toBeNull();
  });

  it('un errore torna dopo 1, 3, 7 e 21 giorni, poi basta', () => {
    let progress = recordAnswer(emptyProgress(), '9.2.1', true, TODAY);
    expect(progress.review).toEqual({});
    progress = recordAnswer(progress, '9.2.1', false, TODAY);
    let day = TODAY;
    for (const wait of REVIEW_STEPS) {
      expect(dueReviews(progress, addDays(day, wait - 1))).toEqual([]);
      day = addDays(day, wait);
      expect(dueReviews(progress, day)).toEqual(['9.2.1']);
      progress = recordAnswer(progress, '9.2.1', true, day);
    }
    expect(dueReviews(progress, '2099-01-01')).toEqual([]);
  });

  it('sbagliare nel ripasso fa ricominciare', () => {
    let progress = recordAnswer(emptyProgress(), '9.2.1', false, TODAY);
    progress = recordAnswer(progress, '9.2.1', true, '2026-12-27');
    progress = recordAnswer(progress, '9.2.1', false, '2026-12-30');
    expect(progress.review['9.2.1']).toEqual([3, 0, '2026-12-31']);
  });

  it('tiene al massimo duecento esercizi da ripassare', () => {
    let progress = emptyProgress();
    for (let index = 1; index <= 250; index += 1) progress = recordAnswer(progress, `${index}.1.1`, false, TODAY);
    expect(Object.keys(progress.review)).toHaveLength(200);
  });

  it('usa il giorno di chi gioca', () => {
    expect(localDay(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  });

  it('scarta quello che non torna', () => {
    expect(readProgress(null)).toEqual(emptyProgress());
    const progress = readProgress({ units: [1, 'x', 4096], days: ['ieri', TODAY], review: { '1.1.1': [1, 0, TODAY], x: 3 } });
    expect(progress.units.slice(0, 3)).toEqual([1, 0, 0]);
    expect(progress.units).toHaveLength(UNITS.length);
    expect(progress.days).toEqual([TODAY]);
    expect(progress.review).toEqual({ '1.1.1': [1, 0, TODAY] });
  });
});
