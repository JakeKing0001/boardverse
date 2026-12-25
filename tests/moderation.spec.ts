import { expect, test } from '@playwright/test';
import { FRIEND, FRIENDSHIPS, ME, OPPONENT, PLAYER, openOnlineGame, type Row } from './onlineBackend';

const MEMBER = {
  id: 2, username: 'bruno', fullName: 'Bruno Prova', avatar: null, bio: 'Testo offensivo', location: null,
  createdAt: '2026-01-01T00:00:00Z', hasAccount: true, isAdmin: false, suspendedAt: null as string | null,
  suspensionReason: null as string | null, openReports: 1,
};
const REPORT = {
  id: 7, reason: 'message', details: null, messageText: 'Sei un incapace', messageSentAt: '2026-01-02T10:00:00Z',
  createdAt: '2026-01-02T10:05:00Z', closedAt: null, reporterId: 3, reporterName: 'carla', member: MEMBER,
};
const ADMIN = { ...ME, email: 'anna@example.test', is_admin: true };
const texts = (title: string) => ({ title, theme: 'Tema', description: 'Descrizione', hint: 'Suggerimento' });
const CHALLENGE = {
  id: 1, position: 1, hidden: false, difficulty: 'beginner', rating: 700, moves: ['c4g8', 'f8g8', 'h6f7'],
  fen: '5r1k/6pp/7N/8/2Q5/8/5PPP/6K1 w - - 0 1',
  texts: { it: texts('Matto affogato'), en: texts('Smothered mate'), es: texts('Mate de la coz'), fr: texts('Mat à l’étouffée'), de: texts('Ersticktes Matt') },
};

test('dal profilo si segnala e si blocca un giocatore', async ({ page }) => {
  let sent: Row | undefined;
  let isBlocked = false;
  await openOnlineGame(page, {
    path: '/player/2',
    rpc: {
      get_player_profile: () => (isBlocked ? null : PLAYER),
      get_blocked_players: () => (isBlocked ? [{ id: 2, name: 'bruno', avatar: null }] : []),
      report_player: (body) => { sent = body; },
      block_player: () => { isBlocked = true; },
      unblock_player: () => { isBlocked = false; },
    },
  });
  const main = page.getByRole('main');
  const dialog = page.getByRole('dialog');

  await main.getByRole('button', { name: 'Segnala' }).click();
  await dialog.getByLabel('Altro').check();
  await dialog.getByRole('button', { name: 'Manda la segnalazione' }).click();
  await expect(dialog.getByRole('alert')).toHaveText('Scrivi che cosa è successo.');
  await dialog.getByLabel('Che cosa è successo?').fill('Perde tempo apposta');
  await dialog.getByRole('button', { name: 'Manda la segnalazione' }).click();
  await expect(page.getByText('Segnalazione inviata.')).toBeVisible();
  expect(sent).toEqual({ target_user_id: 2, report_reason: 'other', report_details: 'Perde tempo apposta', target_message_id: null });

  await main.getByRole('button', { name: 'Blocca' }).click();
  await dialog.getByRole('button', { name: 'Blocca' }).click();
  await expect(main.getByRole('heading', { name: 'Hai bloccato bruno' })).toBeVisible();
  await main.getByRole('button', { name: 'Sblocca' }).click();
  await expect(main.getByRole('heading', { name: 'bruno' })).toBeVisible();
});

test('nella chat si segnala solo un messaggio ricevuto', async ({ page }) => {
  let sent: Row | undefined;
  await openOnlineGame(page, {
    path: '/friends',
    inbox: { friends: [FRIEND] },
    rpc: { report_player: (body) => { sent = body; } },
    tables: FRIENDSHIPS,
  });
  await page.route('**/api/conversations', (route) => route.fulfill({ json: { conversations: [] } }));
  await page.route(/\/api\/messages/, (route) => route.fulfill({
    json: {
      messages: [
        { id: 40, sender_id: ME.id, receiver_id: OPPONENT.id, text: { content: 'Bella partita' }, sent_at: '2026-01-02T10:00:00Z' },
        { id: 41, sender_id: OPPONENT.id, receiver_id: ME.id, text: { content: 'Sei un incapace' }, sent_at: '2026-01-02T10:01:00Z' },
      ],
      nextCursor: null,
    },
  }));
  await page.getByRole('button', { name: 'Chat amici' }).click();
  await page.getByRole('dialog', { name: 'Chat amici' }).getByRole('button', { name: /bruno/ }).click();
  const chat = page.getByRole('dialog', { name: 'bruno', exact: true });
  const report = chat.getByRole('button', { name: 'Segnala' });
  await expect(report).toHaveCount(1);

  await report.click();
  const dialog = page.getByRole('dialog', { name: 'Segnala bruno' });
  await expect(dialog.locator('blockquote')).toHaveText('Sei un incapace');
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(chat.getByText('Sei un incapace')).toBeVisible();

  await report.click();
  await dialog.getByRole('button', { name: 'Manda la segnalazione' }).click();
  await expect(dialog).toHaveCount(0);
  expect(sent).toMatchObject({ report_reason: 'message', target_message_id: 41 });
});

test('un account sospeso vede il motivo e può leggere la privacy', async ({ page }) => {
  await openOnlineGame(page, {
    path: '/friends',
    tables: { users: [ME] },
  });
  // Da qui in poi il profilo arriva sospeso, come dopo una decisione dell'amministratore.
  await page.route(/\/rest\/v1\/users\?/, (route) => route.fulfill({
    headers: { 'access-control-allow-origin': '*' },
    json: { ...ME, email: 'anna@example.test', suspended_at: '2026-01-03T10:00:00Z', suspension_reason: 'Insulti in chat' },
  }));
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Il tuo account è sospeso' })).toBeVisible();
  await expect(page.getByText('Motivo: Insulti in chat')).toBeVisible();
  await page.getByRole('link', { name: 'Come usiamo i tuoi dati' }).click();
  await expect(page.getByRole('heading', { name: 'Segnalazioni, blocchi e sospensioni' })).toBeVisible();
});

test('chi si vede togliere qualcosa dal profilo lo legge una volta', async ({ page }) => {
  const backend = await openOnlineGame(page, {
    path: '/friends',
    rpc: { dismiss_removed_notice: () => null },
    tables: { users: [{ ...ME, username: 'player-1', removed_by_admin: ['avatar', 'username'] }] },
  });
  const dialog = page.getByRole('dialog', { name: 'Il tuo profilo è stato modificato' });
  await expect(dialog).toContainText('Foto, Nome utente');
  await expect(dialog).toContainText('player-1');
  await dialog.getByRole('button', { name: 'Ho capito' }).click();
  await expect(dialog).toHaveCount(0);
  expect(backend.calls).toContain('dismiss_removed_notice');
});

test('la pagina Admin non esiste per gli altri', async ({ page }) => {
  await openOnlineGame(page, { path: '/admin' });
  await expect(page.getByText('Pagina non trovata').first()).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Admin' })).toHaveCount(0);
});

test('dalle segnalazioni si sospende un account con la password', async ({ page }) => {
  let isOpen = true;
  let suspended: Row | undefined;
  await openOnlineGame(page, {
    path: '/',
    tables: { users: [ADMIN] },
    rpc: {
      admin_count_open_reports: () => Number(isOpen),
      admin_list_reports: ({ closed }) => (closed === isOpen ? [] : [{ ...REPORT, member: { ...MEMBER, suspendedAt: suspended ? '2026-01-03T10:00:00Z' : null, suspensionReason: suspended?.reason ?? null } }]),
      admin_suspend_member: (body) => { suspended = body; },
      admin_close_report: () => { isOpen = false; },
    },
  });
  await page.route('**/auth/v1/token*', (route) => {
    const isRight = route.request().postDataJSON()?.password === 'Prova1!x';
    return route.fulfill({
      status: isRight ? 200 : 400,
      headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' },
      json: isRight
        ? { access_token: 'a.b.c', refresh_token: 'r', token_type: 'bearer', expires_in: 3600, user: { id: 'auth-anna', aud: 'authenticated', email: ADMIN.email } }
        : { code: 400, error_code: 'invalid_credentials', msg: 'Invalid login credentials' },
    });
  });
  await page.getByRole('button', { name: /^Notifiche/ }).click();
  await page.getByRole('link', { name: 'Segnalazioni da leggere: 1' }).click();
  const main = page.getByRole('main');
  await expect(main.getByText('Sei un incapace')).toBeVisible();

  await main.getByRole('button', { name: 'Sospendi' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Sospendi' }).click();
  await expect(dialog.getByRole('alert')).toHaveCount(2);
  await dialog.getByLabel('Motivo').fill('Insulti in chat');
  await dialog.locator('#suspend-password').fill('sbagliata');
  await dialog.getByRole('button', { name: 'Sospendi' }).click();
  await expect(dialog.getByRole('alert')).toHaveCount(1);
  expect(suspended).toBeUndefined();
  await dialog.locator('#suspend-password').fill('Prova1!x');
  await dialog.getByRole('button', { name: 'Sospendi' }).click();
  await expect(main.getByText(/Motivo: Insulti in chat/)).toBeVisible();
  expect(suspended).toEqual({ target_user_id: 2, reason: 'Insulti in chat' });

  await main.getByRole('button', { name: 'Chiudi la segnalazione' }).click();
  await expect(main.getByText('Nessuna segnalazione.')).toBeVisible();
});

test('una sfida si corregge giocando la soluzione', async ({ page }) => {
  let saved: { challenge: typeof CHALLENGE } | undefined;
  await openOnlineGame(page, {
    path: '/admin',
    tables: { users: [ADMIN] },
    rpc: {
      admin_count_open_reports: () => 0,
      admin_list_reports: () => [],
      admin_list_challenges: () => [CHALLENGE],
      admin_save_challenge: (body) => { saved = body as typeof saved; return 1; },
    },
  });
  const main = page.getByRole('main');
  await main.getByRole('button', { name: 'Sfide', exact: true }).click();
  await main.getByRole('button', { name: 'Modifica Matto affogato' }).click();
  await expect(main.getByText('1. Dg8+ Txg8 2. Cf7#')).toBeVisible();

  await main.getByRole('button', { name: 'Togli l’ultima mossa' }).click();
  await main.getByRole('button', { name: 'Salva la sfida' }).click();
  await expect(main.getByRole('alert')).toContainText('scacco matto');
  await main.locator('[data-square="h6"]').click();
  await main.locator('[data-square="f7"]').click();
  await main.getByLabel('Titolo').fill('');
  await main.getByRole('button', { name: 'Salva la sfida' }).click();
  await expect(main.getByRole('alert')).toHaveText('Mancano dei testi in: Italiano.');
  await main.getByLabel('Titolo').fill('Il matto affogato');
  await main.getByRole('button', { name: 'Salva la sfida' }).click();
  await expect(page.getByText('Sfida salvata.')).toBeVisible();
  expect(saved?.challenge.moves).toEqual(CHALLENGE.moves);
  expect(saved?.challenge.texts.it.title).toBe('Il matto affogato');
});
