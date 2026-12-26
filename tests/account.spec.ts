import { expect, test, type Page, type Route } from '@playwright/test';
import { ME, openOnlineGame } from './onlineBackend';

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

async function open(page: Page, path: string) {
  await page.goto(path, { waitUntil: 'networkidle' });
  // Mentre React completa la pagina ne esiste per un attimo una seconda copia nascosta.
  await expect(page.locator('[hidden][id^="S:"]')).toHaveCount(0);
}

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

test('quello che si scrive prima che la pagina sia pronta non va perso né finisce nell’indirizzo', async ({ page }) => {
  let sent: Record<string, unknown> | undefined;
  await answerAuth(page, 'token', (route) => {
    sent = route.request().postDataJSON();
    return { status: 400, body: { code: 400, error_code: 'invalid_credentials', msg: 'Invalid login credentials' } };
  });
  // Gli script restano fermi finché il modulo non è compilato, come su una rete lenta.
  let start = () => {};
  const isTyped = new Promise<void>((resolve) => { start = resolve; });
  // Il pezzo della pagina arriva per ultimo, dopo che il resto del sito è già partito.
  await page.route(/\/_next\/static\/.*\.js/, async (route) => {
    await isTyped;
    if (/app_login/.test(route.request().url())) await new Promise((resolve) => { setTimeout(resolve, 1_000); });
    await route.continue();
  });
  await page.goto('/login', { waitUntil: 'commit' });
  await page.locator('#email').fill('anna@example.test');
  await page.locator('#password').fill('Prova1!x');
  await page.locator('#password').press('Enter');
  const submit = page.getByRole('main').getByRole('button', { name: 'Accedi', exact: true });
  await expect(submit).toBeDisabled();
  start();

  await submit.click();
  await expect(page.locator('#email-error')).toHaveText('Credenziali non valide.');
  expect(sent).toMatchObject({ email: 'anna@example.test', password: 'Prova1!x' });
  expect(new URL(page.url()).search).toBe('');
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

test('l’account si elimina solo dopo aver scritto la password giusta', async ({ page }) => {
  let isBroken = true;
  const deletedWith: (string | undefined)[] = [];
  await openOnlineGame(page, { path: '/settingsProfile' });
  await answerAuth(page, 'token', (route) => (
    route.request().postDataJSON().password === 'Giusta1!'
      ? {
        status: 200,
        body: {
          access_token: 'appena.entrata.x', refresh_token: 'finto', token_type: 'bearer', expires_in: 3_600,
          user: { id: 'auth-anna', aud: 'authenticated', email: 'anna@example.test' },
        },
      }
      : { status: 400, body: { code: 400, error_code: 'invalid_credentials', msg: 'Invalid login credentials' } }
  ));
  await answerAuth(page, 'logout', () => ({ status: 200, body: {} }));
  await page.route('**/rest/v1/rpc/delete_my_account', (route) => {
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
    deletedWith.push(route.request().headers().authorization);
    return isBroken
      ? route.fulfill({ status: 500, headers: CORS, json: { message: 'guasto' } })
      : route.fulfill({ status: 200, headers: CORS, json: null });
  });

  const section = page.getByRole('region', { name: 'Elimina account' });
  await expect(section.getByRole('textbox')).toHaveCount(0);
  await section.getByRole('button', { name: 'Elimina account' }).click();
  const password = section.getByLabel('Scrivi la password per confermare');
  await expect(password).toBeFocused();
  const confirm = section.getByRole('button', { name: 'Elimina per sempre' });

  await confirm.click();
  await expect(section.getByRole('alert')).toBeVisible();
  await password.fill('Sbagliata1!');
  await confirm.click();
  await expect(section.getByRole('alert')).toHaveText('La password attuale non è corretta.');
  expect(deletedWith).toEqual([]);

  await password.fill('Giusta1!');
  await confirm.click();
  await expect(section.getByRole('alert')).toHaveText('Non è stato possibile eliminare l’account. Riprova tra poco.');
  isBroken = false;
  await confirm.click();
  await expect(page.getByText('Account eliminato.')).toBeVisible();
  await expect(page).toHaveURL('/');
  // La richiesta usa l'accesso appena fatto, non quello già aperto.
  expect(deletedWith).toEqual(['Bearer appena.entrata.x', 'Bearer appena.entrata.x']);
});

test('chi ha eliminato l’account resta nelle partite finite senza nome e senza rivincita', async ({ page }) => {
  await openOnlineGame(page, {
    moves: ['e2e4', 'e7e5'],
    opponent: { username: '', allow_friend_requests: false },
    game: { status: 'complete', result: 'black', winner_id: 2, end_reason: 'checkmate', completed_at: new Date().toISOString() },
  });
  const actions = page.getByRole('region', { name: 'Azioni della partita' });
  await expect(actions.getByRole('status')).toContainText('Giocatore eliminato');
  await expect(actions.getByRole('button')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Rivincita' })).toHaveCount(0);
});

test('chi ha eliminato l’account non si trova cercando un amico', async ({ page }) => {
  await openOnlineGame(page, { path: '/friends', opponent: { username: '' } });
  await page.getByRole('button', { name: 'Aggiungi amici' }).click();
  const dialog = page.getByRole('dialog', { name: 'Trova amici' });
  await dialog.getByLabel('Cerca per nome utente').fill('giocatore');
  await dialog.getByRole('button', { name: 'Cerca' }).click();
  await expect(dialog.getByText('Nessun utente trovato')).toBeVisible();
});

test('chi si iscrive tiene la lingua scelta prima', async ({ page }) => {
  let sent: Record<string, string> | undefined;
  await page.addInitScript(() => localStorage.setItem('boardverse-guest-language', 'de'));
  await answerAuth(page, 'signup', (route) => {
    sent = route.request().postDataJSON().data;
    return { status: 422, body: { code: 422, error_code: 'user_already_exists', msg: 'User already registered' } };
  });
  await open(page, '/register');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Tritt BoardVerse bei');
  await page.locator('#name').fill('Anna Prova');
  await page.locator('#username').fill('anna');
  await page.locator('#email').fill('anna@example.test');
  await page.locator('#password').fill('Prova1!x');
  await page.locator('#confirmPassword').fill('Prova1!x');
  await page.locator('form button[type=submit]').click();
  await expect.poll(() => sent).toEqual({ full_name: 'Anna Prova', username: 'anna', language: 'de' });
});

test('la pagina privacy si raggiunge dalla registrazione e segue la lingua scelta', async ({ page }) => {
  await open(page, '/register');
  await page.getByRole('link', { name: 'Come usiamo i tuoi dati' }).click();
  await expect(page).toHaveURL('/privacy');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Come usiamo i tuoi dati');
  await expect(page.getByRole('main')).toContainText('scheda «Dati personali», e scegli «Elimina account»');
  await expect(page.getByRole('main').getByRole('link')).toHaveAttribute('href', 'mailto:boardverse@proton.me');

  await page.evaluate(() => localStorage.setItem('boardverse-guest-language', 'de'));
  await page.reload();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Wie deine Daten verwendet werden');
  await expect(page.getByRole('main')).toContainText('26. Dezember 2026');
  await expect(page.getByRole('main')).not.toContainText(/[{}]/);
});

/** Apre il link di recupero di un account in inglese e con il tema scuro. */
async function openRecoveryLink(page: Page) {
  const requests: string[] = [];
  const user = { id: 'auth-anna', aud: 'authenticated', email: 'anna@example.test', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' };
  await page.route(/\/(auth|rest)\/v1\//, (route) => {
    const method = route.request().method();
    const { pathname, search } = new URL(route.request().url());
    if (method === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
    requests.push(`${method} ${pathname.replace(/^.*\/v1\//, '')}${pathname.endsWith('/logout') ? search : ''}`);
    if (pathname.endsWith('/logout')) return route.fulfill({ status: 204, headers: CORS });
    if (pathname.endsWith('/auth/v1/user')) return route.fulfill({ headers: CORS, json: user });
    if (pathname.endsWith('/rest/v1/users')) return route.fulfill({ headers: CORS, json: { ...ME, language: 'en', theme: 'dark' } });
    return route.fulfill({ headers: CORS, json: [] });
  });

  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const now = Math.floor(Date.now() / 1_000);
  const token = `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode({ sub: user.id, exp: now + 3_600, amr: [{ method: 'otp', timestamp: now }] })}.firma`;
  await page.goto('/about');
  await page.evaluate(() => localStorage.setItem('rememberMe', 'true'));
  await page.goto(`/reset-password#access_token=${token}&expires_at=${now + 3_600}&expires_in=3600&refresh_token=finto&token_type=bearer&type=recovery`);
  await expect(page.getByRole('heading', { name: `Nuova password per ${ME.username}` })).toBeVisible();
  return requests;
}

const savedSessions = (page: Page) => page.evaluate(() => (
  [localStorage, sessionStorage].map((storage) => Object.keys(storage).filter((key) => key.endsWith('-auth-token')).length)
));

test('il link di recupero dice di chi è la password ma non apre l’account', async ({ page }) => {
  const requests = await openRecoveryLink(page);

  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await expect(page.locator('html')).toHaveAttribute('lang', 'it');
  await expect(page.getByRole('button', { name: 'Lingua e tema' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Notifiche' })).toHaveCount(0);
  // Anche con «Ricordami» la sessione finisce chiudendo la scheda.
  expect(await savedSessions(page)).toEqual([0, 1]);

  await page.locator('#new-password').fill('Prova1!xy');
  await page.locator('#confirm-password').fill('Prova1!xy');
  await page.getByRole('button', { name: 'Salva la password' }).click();
  await expect(page).toHaveURL(/\/login$/);
  expect(requests).toContain('PUT user');
  expect(requests).toContain('POST logout?scope=global');
  expect(requests).not.toContain('POST rpc/check_in');
  expect(await savedSessions(page)).toEqual([0, 0]);
});

test('chi lascia il recupero senza salvare non resta collegato', async ({ page }) => {
  const requests = await openRecoveryLink(page);

  await page.getByRole('link', { name: 'BoardVerse home' }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect.poll(() => savedSessions(page)).toEqual([0, 0]);
  expect(requests).toContain('POST logout?scope=local');
  expect(requests).not.toContain('PUT user');

  await page.goto('/reset-password');
  await expect(page.getByText('Il link di recupero è scaduto')).toBeVisible();
});

test('il sito aperto in un’altra scheda non interrompe il recupero', async ({ page, context }) => {
  const other = await context.newPage();
  await other.goto('/about', { waitUntil: 'networkidle' });
  await openRecoveryLink(page);

  // L'altra scheda viene avvisata della nuova sessione, ma non è sua e non la chiude.
  await other.getByRole('link', { name: 'BoardVerse home' }).click();
  await expect(other).toHaveURL(/\/$/);
  await expect(other.getByRole('button', { name: 'Lingua e tema' })).toBeVisible();
  expect(await savedSessions(page)).toEqual([0, 1]);
  await expect(page.locator('#new-password')).toBeVisible();
});

test('senza link la pagina di recupero non cambia la password di chi è già entrato', async ({ page }) => {
  await openOnlineGame(page, { path: '/reset-password' });

  await expect(page.getByText('Il link di recupero è scaduto')).toBeVisible();
  await expect(page.locator('#new-password')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Il tuo profilo' })).toBeVisible();
});
