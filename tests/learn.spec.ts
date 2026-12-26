import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import type { Square } from 'chess.js';
import italian from '../src/data/learn/it.json';
import { expectedMove, judgeMove, startExercise, type Exercise, type UnitContent } from '../src/lib/learn/exercise';
import { openOnlineGame, type Row } from './onlineBackend';

const { ui } = italian;
const UNIT_COUNT = 199;
const readUnit = (name: string): UnitContent => JSON.parse(readFileSync(`public/course/v1/${name}.json`, 'utf8'));
const square = (page: Page, name: string) => page.locator(`.lesson-board [data-square="${name}"]`);
const next = (page: Page) => page.getByRole('button', { name: ui.next, exact: true }).click();
const feedback = (page: Page) => page.locator('.lesson-feedback');

/** Risponde nel modo giusto, qualunque sia l'esercizio. */
async function solve(page: Page, exercise: Exercise) {
  let state = startExercise(exercise);
  if (exercise.k === 'quiz') {
    await page.getByRole('button', { name: italian.options[exercise.options[exercise.ok] as keyof typeof italian.options], exact: true }).click();
  } else if (exercise.k === 'tap') {
    for (const name of exercise.ok.split(' ')) await square(page, name).click();
  } else {
    for (;;) {
      const move = expectedMove(exercise, state)!;
      const [from, to] = [move.slice(0, 2) as Square, move.slice(2, 4) as Square];
      if (exercise.k !== 'tour') await square(page, from).click();
      await square(page, to).click();
      const outcome = judgeMove(exercise, state, from, to)!;
      if (outcome.verdict === 'solved') break;
      if (outcome.reply) await expect(feedback(page)).toContainText(ui.goOn);
      state = outcome.reply?.state ?? outcome.state;
    }
  }
  await expect(feedback(page)).toContainText(ui.right);
}

/** Una mossa sbagliata del pezzo giusto. */
function wrongMove(exercise: Exercise): [Square, Square] {
  const state = startExercise(exercise);
  const files = [...'abcdefgh'];
  const squares = files.flatMap((file) => [1, 2, 3, 4, 5, 6, 7, 8].map((rank) => `${file}${rank}` as Square));
  const from = expectedMove(exercise, state)!.slice(0, 2) as Square;
  return [from, squares.find((to) => judgeMove(exercise, state, from, to)?.verdict === 'wrong')!];
}

const storedProgress = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('boardverse-learn') ?? 'null'));
const saveLocally = (page: Page, progress: object) => page.addInitScript((value) => {
  if (!localStorage.getItem('boardverse-learn')) localStorage.setItem('boardverse-learn', JSON.stringify(value));
}, progress);

test('la prima lezione si fa senza account e il percorso va avanti', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Impara a giocare a scacchi' }).click();
  await expect(page.getByRole('heading', { level: 1, name: ui.title })).toBeVisible();
  await page.getByRole('link', { name: ui.start }).click();

  await page.waitForURL('**/learn/1/1');
  await page.getByRole('button', { name: ui.gotIt }).click();
  for (const exercise of readUnit('u1').lessons[0].x!) {
    await solve(page, exercise);
    await next(page);
  }
  await expect(page.getByRole('heading', { name: ui.doneLesson })).toBeFocused();
  await expect(page.getByRole('link', { name: ui.nextLesson })).toHaveAttribute('href', '/learn/1/2');

  await page.getByRole('link', { name: ui.back }).last().click();
  await expect(page.getByRole('link', { name: `${ui.lesson.replace('{n}', '1')}, ${ui.kind_discover}, ${ui.lessonDone}` })).toBeVisible();
  await page.reload();
  await expect(page.getByText(ui.streak.replace('{n}', '1'))).toBeVisible();
  await expect(page.getByRole('link', { name: ui.resume })).toHaveAttribute('href', '/learn/1/2');
});

test('una mossa sbagliata viene spiegata e l’esercizio torna in fondo e nel ripasso', async ({ page }) => {
  const exercises = readUnit('u9').lessons[1].x!;
  await page.goto('/learn/9/2');
  const [from, to] = wrongMove(exercises[0]);
  await square(page, from).click();
  await square(page, to).click();
  await expect(page.getByRole('button', { name: ui.retry })).toBeVisible();

  const before = await feedback(page).textContent();
  await page.getByRole('button', { name: ui.whyNot }).click();
  await expect(feedback(page)).not.toHaveText(before!, { timeout: 20_000 });
  await expect(feedback(page)).not.toContainText(/[{}]/);
  await expect(page.getByRole('button', { name: ui.whyNot })).toHaveCount(0);

  await page.getByRole('button', { name: ui.retry }).click();
  for (const exercise of [...exercises, exercises[0]]) {
    await solve(page, exercise);
    await next(page);
  }
  await expect(page.getByRole('heading', { name: ui.doneLesson })).toBeVisible();
  await expect(page.getByText(ui.score.replace('{n}', '4').replace('{total}', '5'))).toBeVisible();
  expect(Object.keys((await storedProgress(page)).review)).toEqual(['9.2.1']);
});

test('i suggerimenti arrivano a tre passi e l’ultimo mostra la casa', async ({ page }) => {
  const [exercise] = readUnit('u9').lessons[1].x!;
  const move = expectedMove(exercise, startExercise(exercise))!;
  await page.goto('/learn/9/2');
  const hint = page.getByRole('button', { name: ui.hint });
  await hint.click();
  await expect(feedback(page)).toHaveText(italian.topics.forkN[3]);
  await hint.click();
  await expect(square(page, move.slice(0, 2))).toHaveClass(/is-focus/);
  await expect(square(page, move.slice(2, 4))).not.toHaveClass(/is-hint/);
  await hint.click();
  await expect(square(page, move.slice(2, 4))).toHaveClass(/is-hint/);
  await expect(hint).toHaveCount(0);
});

test('la prova si ferma al terzo errore e non dà suggerimenti', async ({ page }) => {
  const exercises = readUnit('u9').lessons[9].x!;
  await page.goto('/learn/9/10');
  for (const exercise of exercises.slice(0, 3)) {
    const [from, to] = wrongMove(exercise);
    await expect(page.getByRole('button', { name: ui.hint })).toHaveCount(0);
    await square(page, from).click();
    await square(page, to).click();
    await expect(feedback(page)).toHaveClass(/is-failed/);
    await next(page);
  }
  await expect(page.getByRole('heading', { name: ui.failedTitle })).toBeVisible();
  expect((await storedProgress(page)).units[8]).toBe(0);
  await page.getByRole('button', { name: ui.retry }).click();
  await expect(square(page, 'a1')).toBeVisible();
});

test('superare la prova di livello apre la sezione', async ({ page }) => {
  await page.goto('/learn');
  await page.getByRole('button', { name: new RegExp(italian.sections[1][0]) }).click();
  await page.getByRole('link', { name: ui.placement }).click();
  await page.waitForURL('**/learn/placement/2');
  for (const exercise of readUnit('s2').lessons[0].x!) {
    await solve(page, exercise);
    await next(page);
  }
  await expect(page.getByRole('heading', { name: ui.placementDone.replace('{n}', '2') })).toBeVisible();
  await page.getByRole('link', { name: ui.back }).last().click();
  await expect(page.getByRole('link', { name: ui.resume })).toHaveAttribute('href', '/learn/7/1');
});

async function openMatch(page: Page, match: Row) {
  const content = readUnit('u5');
  content.lessons[4] = { match } as unknown as UnitContent['lessons'][number];
  await page.route('**/course/v1/u5.json', (route) => route.fulfill({ json: content }));
  await page.goto('/learn/5/5');
}

test('la partita finisce con il matto e completa la lezione', async ({ page }) => {
  await openMatch(page, { f: '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1', me: 'w', goal: 'mate' });
  await square(page, 'd1').click();
  await square(page, 'd8').click();
  await expect(feedback(page)).toHaveText(ui.matchWon);
  await next(page);
  await expect(page.getByRole('heading', { name: ui.doneLesson })).toBeVisible();
  expect((await storedProgress(page)).units[4]).toBe(1 << 4);
});

test('nella partita il computer risponde e la mossa si può riprendere', async ({ page }) => {
  await openMatch(page, { f: '4k3/pppppppp/8/8/8/8/PPPPPPPP/R3K2R w KQ - 0 1', me: 'w', goal: 'keep' });
  await square(page, 'e2').click();
  await square(page, 'e4').click();
  await expect(feedback(page)).toHaveText(new RegExp(`${ui.yourTurn}|${ui.inCheck}`), { timeout: 20_000 });
  await expect(square(page, 'e4').locator('img')).toBeVisible();
  await page.getByRole('button', { name: ui.matchUndo }).click();
  await expect(square(page, 'e2').locator('img')).toBeVisible();
  await expect(square(page, 'e4').locator('img')).toHaveCount(0);
  await expect(page.getByRole('button', { name: ui.matchUndo })).toHaveCount(0);
});

test('se l’avversario non si carica la partita lo dice e si può riprovare', async ({ page }) => {
  await page.route('**/stockfish/**', (route) => route.abort());
  await openMatch(page, { f: '4k3/pppppppp/8/8/8/8/PPPPPPPP/R3K2R w KQ - 0 1', me: 'w', goal: 'keep' });
  await square(page, 'e2').click();
  await square(page, 'e4').click();
  await expect(feedback(page)).toHaveText(ui.engineFailed);
  await page.unroute('**/stockfish/**');
  await page.getByRole('button', { name: ui.retry }).click();
  await expect(feedback(page)).toHaveText(new RegExp(`${ui.yourTurn}|${ui.inCheck}`), { timeout: 20_000 });
});

test('il ripasso ripropone gli errori del giorno', async ({ page }) => {
  await saveLocally(page, { units: Array(UNIT_COUNT).fill(0), days: [], review: { '9.2.1': [1, 0, '2026-01-02'], '9.2.2': [1, 0, '2099-01-01'] } });
  await page.goto('/learn');
  await page.getByRole('link', { name: ui.reviewDue.replace('{n}', '1') }).click();
  await solve(page, readUnit('u9').lessons[1].x![0]);
  await next(page);
  await expect(page.getByRole('heading', { name: ui.doneReview })).toBeVisible();
  expect((await storedProgress(page)).review['9.2.1'].slice(0, 2)).toEqual([2, 1]);

  await page.goto('/learn/review');
  await expect(page.getByRole('heading', { name: ui.reviewEmpty })).toBeVisible();
});

test('con l’account i progressi del dispositivo passano al profilo', async ({ page }) => {
  const units = Array(UNIT_COUNT).fill(0);
  await saveLocally(page, { units: [3, ...units.slice(1)], days: ['2026-12-20'], review: {} });
  const sent: Row[] = [];
  await openOnlineGame(page, {
    path: '/learn',
    rpc: {
      sync_learn_progress: (body) => {
        sent.push(body);
        return { units: [7, ...units.slice(1)], days: ['2026-12-19', '2026-12-20'], review: {} };
      },
    },
  });
  await expect(page.getByRole('link', { name: ui.resume })).toHaveAttribute('href', '/learn/1/4');
  await expect(page.getByText(ui.guestNote)).toHaveCount(0);
  expect(sent[0]).toMatchObject({ p_days: ['2026-12-20'], p_review: {} });
  expect((sent[0].p_units as number[])[0]).toBe(3);
  await expect.poll(() => storedProgress(page)).toBeNull();
});

test('se il profilo non risponde i progressi restano sul dispositivo', async ({ page }) => {
  await saveLocally(page, { units: [3, ...Array(UNIT_COUNT - 1).fill(0)], days: [], review: {} });
  await openOnlineGame(page, { path: '/gameMode' });
  await page.route('**/rpc/sync_learn_progress', (route) => route.fulfill({
    status: 500, headers: { 'access-control-allow-origin': '*' }, json: { message: 'errore di prova' },
  }));
  await page.goto('/learn');
  await expect(page.getByText(ui.saveFailed)).toBeVisible();
  await expect(page.getByRole('link', { name: ui.resume })).toHaveAttribute('href', '/learn/1/3');
  expect((await storedProgress(page)).units[0]).toBe(3);
});

test('una lezione che non si carica si può riprovare, un indirizzo sbagliato lo dice', async ({ page }) => {
  await page.route('**/course/v1/u3.json', (route) => route.fulfill({ status: 500 }));
  await page.goto('/learn/3/2');
  await expect(page.getByText(ui.loadError)).toBeVisible();
  await page.unroute('**/course/v1/u3.json');
  await page.getByRole('button', { name: ui.retry }).click();
  await expect(square(page, 'a1')).toBeVisible();

  for (const path of ['/learn/200/1', '/learn/1/11', '/learn/1.5/1', '/learn/placement/1', '/learn/placement/8']) {
    await page.goto(path);
    await expect(page.getByRole('heading', { name: 'Pagina non trovata' }), path).toBeVisible();
  }
});

test('tutte le lingue mostrano percorso e lezione senza testi mancanti', async ({ page }) => {
  for (const language of ['en', 'es', 'fr', 'de']) {
    await page.addInitScript((value) => localStorage.setItem('boardverse-guest-language', value), language);
    const texts = JSON.parse(readFileSync(`src/data/learn/${language}.json`, 'utf8')) as typeof italian;
    await page.goto('/learn');
    await expect(page.getByRole('heading', { level: 1, name: texts.ui.title, exact: true })).toBeVisible();
    await expect(page.locator('main')).not.toContainText(/undefined|\{\w+\}/);
    await page.goto('/learn/9/1');
    await expect(page.getByRole('button', { name: texts.ui.gotIt })).toBeVisible();
  }
});
