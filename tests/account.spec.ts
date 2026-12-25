import { expect, test, type Page, type Route } from '@playwright/test';
import { openOnlineGame } from './onlineBackend';

const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };

/** Risponde al posto di Supabase; `null` fa cadere la richiesta come senza rete. */
async function answerAuth(page: Page, endpoint: string, answer: (route: Route) => { status: number; body: unknown } | null) {
  await page.route(`**/auth/v1/${endpoint}*`, (route) => {
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
    const reply = answer(route);
    return reply
      ? route.fulfill({ status: reply.status, headers: CORS, json: reply.body })
      : route.abort();
  });
}

const open = (page: Page, path: string) => page.goto(path, { waitUntil: 'networkidle' });

test('il pulsante per mostrare la password ha un nome nella lingua scelta', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('boardverse-guest-language', 'de'));
  await open(page, '/register');
  await expect(page.getByRole('button', { name: 'Passwort anzeigen' })).toHaveCount(2);

  await page.locator('#password').fill('Prova1!x');
  await page.getByRole('button', { name: 'Passwort anzeigen' }).first().click();
  await expect(page.locator('#password')).toHaveAttribute('type', 'text');
  await expect(page.getByRole('button', { name: 'Passwort verbergen' })).toHaveCount(1);
});

test('senza rete il login non dà la colpa alle credenziali', async ({ page }) => {
  let isOffline = true;
  await answerAuth(page, 'token', () => (isOffline ? null : {
    status: 400, body: { code: 400, error_code: 'invalid_credentials', msg: 'Invalid login credentials' },
  }));
  await open(page, '/login');
  await page.locator('#email').fill('anna@example.test');
  await page.locator('#password').fill('Prova1!x');
  const submit = page.getByRole('main').getByRole('button', { name: 'Accedi', exact: true });

  await submit.click();
  await expect(page.locator('#email-error')).toHaveText('Accesso non riuscito. Riprova tra poco.');
  isOffline = false;
  await submit.click();
  await expect(page.locator('#email-error')).toHaveText('Credenziali non valide.');
});

test('la registrazione spiega gli errori e riconosce un’email già usata', async ({ page }) => {
  await answerAuth(page, 'signup', () => ({
    status: 422, body: { code: 422, error_code: 'user_already_exists', msg: 'User already registered' },
  }));
  await open(page, '/register');
  const submit = page.getByRole('main').getByRole('button', { name: 'Registrati' });

  await submit.click();
  await expect(page.locator('#name')).toBeFocused();
  await expect(page.locator('#name')).toHaveAttribute('aria-describedby', 'name-error');
  await expect(page.getByRole('main').getByRole('alert')).toHaveCount(4);

  await page.locator('#name').fill('Anna Prova');
  await page.locator('#username').fill('anna');
  await page.locator('#email').fill('anna@example.test');
  await page.locator('#password').fill('Prova1!x');
  await page.locator('#confirmPassword').fill('Prova1!x');
  await submit.click();
  await expect(page.locator('#email-error')).toContainText('già un account con questa email');
});

test('se l’email va confermata, dopo la registrazione il login lo dice', async ({ page }) => {
  await answerAuth(page, 'signup', () => ({
    status: 200, body: { id: 'auth-anna', aud: 'authenticated', email: 'anna@example.test' },
  }));
  await open(page, '/register');
  await page.locator('#name').fill('Anna Prova');
  await page.locator('#username').fill('anna');
  await page.locator('#email').fill('anna@example.test');
  await page.locator('#password').fill('Prova1!x');
  await page.locator('#confirmPassword').fill('Prova1!x');
  await page.getByRole('main').getByRole('button', { name: 'Registrati' }).click();

  await expect(page.getByText('Registrazione completata. Controlla la tua email')).toBeVisible();
  await expect(page).toHaveURL(/\/login$/);
});

test('dalle impostazioni si cambia la password dopo aver scritto quella attuale', async ({ page }) => {
  let changedTo: string | undefined;
  const signedOut: string[] = [];
  await openOnlineGame(page, { path: '/settingsProfile' });
  await answerAuth(page, 'token', (route) => (
    route.request().postDataJSON().password === 'Vecchia1!'
      ? {
        status: 200,
        body: {
          access_token: 'a.b.c', refresh_token: 'finto', token_type: 'bearer', expires_in: 3_600,
          user: { id: 'auth-anna', aud: 'authenticated', email: 'anna@example.test' },
        },
      }
      : { status: 400, body: { code: 400, error_code: 'invalid_credentials', msg: 'Invalid login credentials' } }
  ));
  await answerAuth(page, 'logout', (route) => {
    signedOut.push(new URL(route.request().url()).searchParams.get('scope') ?? '');
    return { status: 200, body: {} };
  });
  await answerAuth(page, 'user', (route) => {
    if (route.request().method() === 'PUT') changedTo = route.request().postDataJSON().password;
    return { status: 200, body: { id: 'auth-anna', aud: 'authenticated', email: 'anna@example.test' } };
  });

  const form = page.getByRole('region', { name: 'Cambia password' });
  const fill = async (current: string) => {
    await form.getByLabel('Password attuale', { exact: true }).fill(current);
    await form.getByLabel('Nuova password', { exact: true }).fill('Nuova1!x');
    await form.getByLabel('Conferma password', { exact: true }).fill('Nuova1!x');
    await form.getByRole('button', { name: 'Salva la password' }).click();
  };

  await fill('Sbagliata1!');
  await expect(form.getByRole('alert')).toHaveText('La password attuale non è corretta.');
  expect(changedTo).toBeUndefined();

  await fill('Vecchia1!');
  await expect(page.getByText('Password cambiata.')).toBeVisible();
  expect(changedTo).toBe('Nuova1!x');
  expect(signedOut).toEqual(['others']);
  await expect(form.getByLabel('Password attuale', { exact: true })).toHaveValue('');
});

test('sulla scacchiera 2D si gioca con la tastiera', async ({ page }) => {
  await open(page, '/chessboard?mode=multiplayer&time=172800');
  await expect(page.locator('time').first()).toHaveText(/^2 g 00h$|^1 g 23h$/);
  await expect(page.locator('.board-square[tabindex="0"]')).toHaveCount(1);

  await page.locator('#e2').focus();
  await expect(page.locator('#e2')).toHaveAccessibleName('e2, pedone (Bianco)');
  await page.keyboard.press('Enter');
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowUp');
  await expect(page.locator('#e4')).toBeFocused();
  await expect(page.locator('#e4')).toHaveAccessibleName('e4, mossa possibile');
  await page.keyboard.press('Space');
  await expect(page.locator('#e4')).toHaveAccessibleName('e4, pedone (Bianco)');
  await expect(page.locator('#e2')).toHaveAccessibleName('e2');
});
