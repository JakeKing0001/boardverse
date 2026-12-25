import { describe, expect, it } from 'vitest';
import { numberMoves, readSolution } from './solutionLine';

const SMOTHERED = '5r1k/6pp/7N/8/2Q5/8/5PPP/6K1 w - - 0 1';

describe('readSolution', () => {
  it('gioca tutta la soluzione e riconosce il matto', () => {
    const line = readSolution(SMOTHERED, ['c4g8', 'f8g8', 'h6f7']);
    expect(line?.moves.map(({ san }) => san)).toEqual(['Qg8+', 'Rxg8', 'Nf7#']);
    expect(line?.isMate).toBe(true);
    expect(readSolution(SMOTHERED, ['c4g8'])?.isMate).toBe(false);
  });

  it('rifiuta posizioni non valide e mosse illegali', () => {
    expect(readSolution('ciao', [])).toBeNull();
    expect(readSolution('8/8/8/8/8/8/8/K7 w - - 0 1', [])).toBeNull();
    expect(readSolution(SMOTHERED, ['c4c9'])).toBeNull();
    expect(readSolution(SMOTHERED, ['h8g8'])).toBeNull();
  });
});

describe('numberMoves', () => {
  it('numera le mosse da chi comincia', () => {
    expect(numberMoves([{ color: 'w' }, { color: 'b' }, { color: 'w' }], ['Dg8+', 'Txg8', 'Cf7#'])).toBe('1. Dg8+ Txg8 2. Cf7#');
    expect(numberMoves([{ color: 'b' }, { color: 'w' }, { color: 'b' }], ['Dg2+', 'Txg2', 'Cf3#'])).toBe('1… Dg2+ 2. Txg2 Cf3#');
  });
});
