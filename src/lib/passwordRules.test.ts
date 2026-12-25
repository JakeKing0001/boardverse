import { describe, expect, it } from 'vitest';
import { getPasswordProblem } from './passwordRules';

describe('getPasswordProblem', () => {
  it.each([
    ['', 'errorPasswordRequired'],
    ['Ab1!', 'errorPasswordTooShort'],
    ['abcdef1!', 'errorPasswordUppercase'],
    ['Abcdefg!', 'errorPasswordNumber'],
    ['Abcdefg1', 'errorPasswordSpecial'],
    ['Abcdef1!', null],
  ])('«%s» → %s', (password, problem) => {
    expect(getPasswordProblem(password)).toBe(problem);
  });
});
