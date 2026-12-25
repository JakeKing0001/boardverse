import { expect, test } from '@playwright/test';
import { GAME_ID, ME, OPPONENT, REMATCH_ID, openOnlineGame } from './onlineBackend';

const FRIEND = { id: OPPONENT.id, name: OPPONENT.username, online: true, lastSeen: null };
const FRIENDSHIPS = { friendships: [{ id: 5, user_id: ME.id, friend_id: OPPONENT.id }] };
const RANKED = [
  { id: 2, username: 'bruno', rating: 1216, wins: 1, losses: 0, draws: 2, position: 1 },
  { id: 1, username: 'anna', rating: 1184, wins: 0, losses: 1, draws: 2, position: 2 },
];
const PLAYER = {
  id: 2, username: 'bruno', fullName: null, avatar: null, bio: 'Gioco la Siciliana', location: 'Torino',
  createdAt: '2025-03-01T10:00:00Z', online: false, lastSeen: '2026-12-20T18:30:00Z',
  ratings: [
    { category: 'quick', rating: 1200, games: 0, position: null, total: 4 },
    { category: 'standard', rating: 1216, games: 3, position: 1, total: 2 },
    { category: 'daily', rating: 1184, games: 1, position: 3, total: 3 },
  ],
  wins: 1, losses: 0, draws: 2, relation: 'none',
  games: [{ id: GAME_ID, opponentId: null, opponentName: null, playedWhite: true, result: 'win', ratingChange: 16, time: 600, playedAt: '2026-12-20T18:30:00Z' }],
};

test('un amico si invita dalla sua riga e la sala d’attesa mostra il rifiuto', async ({ page }) => {
  let invited: unknown;
  const backend = await openOnlineGame(page, {
    path: '/friends',
    game: { guest_id: null, invited_id: OPPONENT.id, status: 'waiting', is_private: true },
    inbox: { friends: [FRIEND] },
    tables: FRIENDSHIPS,
    rpc: { invite_friend: (body) => { invited = body; return GAME_ID; }, cancel_waiting_game: () => null },
  });
  const row = page.getByRole('list', { name: 'I miei amici' }).getByRole('listitem');
  await expect(row.getByText('Online')).toBeVisible();
  await row.getByRole('button', { name: 'Invita' }).click();

  const dialog = page.getByRole('dialog', { name: 'Invita bruno' });
  await dialog.getByText('15 min').click();
  await dialog.getByRole('button', { name: "Manda l'invito" }).click();
  await page.waitForURL(`**/chessboard?mode=online&gameId=${GAME_ID}&time=900`);
  expect(invited).toEqual({ friend_user_id: OPPONENT.id, game_seconds: 900 });
  await expect(page.getByRole('heading', { name: 'In attesa di bruno' })).toBeVisible();

  backend.game.invite_declined = true;
  await backend.sync();
  await expect(page.getByRole('heading', { name: "bruno ha rifiutato l'invito" })).toBeVisible();
  await page.getByRole('button', { name: 'Annulla la partita' }).click();
  await page.waitForURL('**/online');
  expect(backend.calls).toContain('cancel_waiting_game');
});

test('un invito arriva come avviso, resta nella campanella e accettato apre la partita', async ({ page }) => {
  let answer: unknown;
  const backend = await openOnlineGame(page, {
    path: '/friends',
    playAs: 'black',
    rpc: { answer_game_invite: (body) => { answer = body; } },
  });
  await expect(page.getByRole('button', { name: 'Notifiche', exact: true })).toBeVisible();
  backend.inbox = { invites: [{ gameId: GAME_ID, name: 'bruno', time: 600 }] };
  await backend.sync();
  await expect(page.getByText('bruno ti invita a giocare · 10 min')).toBeVisible();

  await page.getByRole('button', { name: 'Notifiche: 1' }).click();
  const panel = page.getByRole('heading', { name: 'Notifiche' }).locator('..');
  await expect(panel.getByText('bruno ti invita a giocare')).toBeVisible();
  await panel.getByRole('button', { name: 'Accetta' }).click();
  await page.waitForURL(`**/chessboard?mode=online&gameId=${GAME_ID}&time=600`);
  expect(answer).toEqual({ target_game_id: GAME_ID, accept: true });
});

test('con gli avvisi spenti niente numeri, ma la campanella elenca lo stesso', async ({ page }) => {
  await openOnlineGame(page, {
    path: '/friends',
    inbox: { invites: [{ gameId: GAME_ID, name: 'bruno', time: 600 }], unread: [{ friendId: 2, name: 'bruno', count: 3 }] },
    tables: { users: [{ ...ME, notifications_app: false }] },
  });
  await page.getByRole('button', { name: 'Notifiche', exact: true }).click();
  await expect(page.getByText('bruno ti invita a giocare')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Chat amici', exact: true })).toBeVisible();
});

test('la richiesta di amicizia parte dalla ricerca e gli errori si vedono', async ({ page }) => {
  let refuse = true;
  await openOnlineGame(page, { path: '/friends', rpc: { send_friend_request: () => 'sent' } });
  await page.route('**/rpc/send_friend_request', (route) => (
    refuse && route.request().method() === 'POST'
      ? route.fulfill({ status: 400, headers: { 'access-control-allow-origin': '*' }, json: { message: 'rifiutata' } })
      : route.fallback()
  ));
  await page.getByRole('button', { name: 'Aggiungi amici' }).click();
  const dialog = page.getByRole('dialog', { name: 'Trova amici' });
  await dialog.getByLabel('Cerca per nome utente').fill('bru');
  await dialog.getByRole('button', { name: 'Cerca' }).click();
  await dialog.getByRole('button', { name: "Chiedi l'amicizia" }).click();
  await expect(page.getByText('La richiesta di amicizia non è partita. Riprova.')).toBeVisible();

  refuse = false;
  await dialog.getByRole('button', { name: "Chiedi l'amicizia" }).click();
  await expect(page.getByText('Richiesta di amicizia inviata a bruno')).toBeVisible();
  await expect(dialog).toBeHidden();
});

test('i messaggi non letti si contano e aprire la chat li segna letti', async ({ page }) => {
  const backend = await openOnlineGame(page, {
    path: '/friends',
    inbox: { friends: [FRIEND], unread: [{ friendId: 2, name: 'bruno', count: 2 }] },
    tables: FRIENDSHIPS,
  });
  await page.route('**/api/conversations', (route) => route.fulfill({ json: { conversations: [{ friend_id: 2, last_message: 'ciao', last_sent_at: '2026-12-24T10:00:00Z', unread_count: 2 }] } }));
  await page.route(/\/api\/messages/, (route) => {
    if (route.request().method() === 'PATCH') backend.inbox = { friends: [FRIEND] };
    return route.fulfill({ json: { messages: [{ id: 1, sender_id: 2, receiver_id: 1, text: { content: 'ciao' }, sent_at: '2026-12-24T10:00:00Z' }], nextCursor: null } });
  });
  await page.getByRole('button', { name: 'Chat amici: 2' }).click();
  await page.getByRole('dialog', { name: 'Chat amici' }).getByRole('button', { name: /bruno/ }).click();
  await expect(page.getByRole('dialog', { name: 'bruno' }).getByText('ciao')).toBeVisible();
  await expect(page.getByLabel('Chat amici', { exact: true })).toBeVisible();
});

test('la classifica mostra posizioni e la propria riga, anche solo tra amici', async ({ page }) => {
  const asked: unknown[] = [];
  await openOnlineGame(page, {
    path: '/leaderboard',
    rpc: {
      get_leaderboard: (body) => {
        asked.push(body);
        return body.only_friends || body.game_category === 'daily'
          ? { total: 0, players: [], me: null, hasPlayed: false }
          : { total: 2, players: RANKED, me: RANKED[1], hasPlayed: true };
      },
    },
  });
  const rows = page.getByRole('table', { name: 'Classifica' }).getByRole('row');
  await expect(rows).toHaveCount(3);
  await expect(rows.nth(1)).toContainText(/1\s*bruno\s*1216\s*1\/2\/0/);
  await expect(rows.nth(2)).toHaveAttribute('aria-current', 'true');
  await expect(rows.nth(1).getByRole('link', { name: 'bruno' })).toHaveAttribute('href', '/player/2');

  expect(asked.at(-1)).toEqual({ game_category: 'standard', only_friends: false });

  await page.getByRole('button', { name: 'Quotidiano' }).click();
  await expect(page.getByText('Partite da un giorno in su.')).toBeVisible();
  await expect(page.getByText('Entri in questa classifica quando finisci una partita di questo tipo.')).toBeVisible();
  expect(asked.at(-1)).toEqual({ game_category: 'daily', only_friends: false });

  await page.getByRole('button', { name: 'Veloce' }).click();
  await expect(rows).toHaveCount(3);
  await page.getByRole('checkbox', { name: 'Solo tra amici' }).check();
  await expect(rows).toHaveCount(0);
  expect(asked.at(-1)).toEqual({ game_category: 'quick', only_friends: true });
});

test('chi non ha un profilo pubblico sa perché manca dalla classifica', async ({ page }) => {
  await openOnlineGame(page, {
    path: '/leaderboard',
    rpc: { get_leaderboard: () => ({ total: 1, players: RANKED.slice(0, 1), me: null, hasPlayed: true }) },
  });
  await expect(page.getByText(/Non compari in questa classifica perché il tuo profilo non è pubblico/)).toBeVisible();
});

test('la classifica senza account invita ad accedere', async ({ page }) => {
  await page.goto('/leaderboard');
  await expect(page.getByText('Accedi per vedere la classifica.')).toBeVisible();
  await expect(page.getByRole('main').getByRole('link', { name: 'Accedi' })).toHaveAttribute('href', '/login');
});

test('il profilo di un giocatore mostra partite e richiesta di amicizia', async ({ page }) => {
  const player = { ...PLAYER };
  await openOnlineGame(page, {
    path: '/player/2',
    rpc: { get_player_profile: () => player, send_friend_request: () => { player.relation = 'sent'; return 'sent'; } },
  });
  await expect(page.getByRole('heading', { name: 'bruno' })).toBeVisible();
  await expect(page.getByText('Gioco la Siciliana')).toBeVisible();
  await expect(page.getByText(/Ultimo accesso: 20 dic 2026/)).toBeVisible();
  await expect(page.getByRole('link', { name: 'Posizione in classifica, Quotidiano: 3/3' })).toHaveAttribute('href', '/leaderboard?category=daily');
  await expect(page.getByRole('listitem').filter({ hasText: 'Vittoria · Profilo privato +16' })).toBeVisible();
  await page.getByRole('button', { name: "Chiedi l'amicizia" }).click();
  await expect(page.getByText("Hai già chiesto l'amicizia.")).toBeVisible();
});

test('un profilo che non si può vedere lo dice', async ({ page }) => {
  await openOnlineGame(page, { path: '/player/2', rpc: { get_player_profile: () => null } });
  await expect(page.getByRole('heading', { name: 'Profilo non visibile' })).toBeVisible();
});

test('dalla pagina online si torna alle proprie partite aperte', async ({ page }) => {
  await page.route('**/api/games?*', (route) => route.fulfill({ json: { games: [], nextCursor: null } }));
  await openOnlineGame(page, {
    path: '/online',
    inbox: {
      games: [{ gameId: GAME_ID, name: 'bruno', time: 600, myTurn: true }],
      waiting: [{ gameId: REMATCH_ID, name: 'Serale', invitedName: null, declined: false, time: 300 }],
    },
  });
  const own = page.getByRole('region', { name: 'Le tue partite aperte' });
  await expect(own.getByText('Tocca a te · 10 min')).toBeVisible();
  await expect(own.getByText('In attesa di un avversario · 5 min')).toBeVisible();
  await expect(own.getByRole('link', { name: 'Apri' }).first()).toHaveAttribute('href', `/chessboard?mode=online&gameId=${GAME_ID}&time=600`);
});

test('un invito si accetta anche dalla pagina online', async ({ page }) => {
  await page.route('**/api/games?*', (route) => route.fulfill({ json: { games: [], nextCursor: null } }));
  const answers: unknown[] = [];
  await openOnlineGame(page, {
    path: '/online',
    playAs: 'black',
    inbox: { invites: [{ gameId: GAME_ID, name: 'bruno', time: 600 }] },
    rpc: { answer_game_invite: (body) => { answers.push(body); } },
  });
  const own = page.getByRole('region', { name: 'Le tue partite aperte' });
  await expect(own.getByText('bruno ti invita a giocare')).toBeVisible();
  await own.getByRole('button', { name: 'Accetta' }).click();
  await expect(page).toHaveURL(new RegExp(`gameId=${GAME_ID}`));
  expect(answers).toEqual([{ target_game_id: GAME_ID, accept: true }]);
});

test('gli avvisi via email si vedono solo se il servizio di posta è attivo', async ({ page }) => {
  let isAvailable = false;
  let saved: Record<string, unknown> | undefined;
  await page.route('**/api/settings', (route) => {
    saved = route.request().postDataJSON();
    return route.fulfill({ json: { message: 'ok', user: { ...ME, notifications_email: saved?.notifications_email } } });
  });
  await openOnlineGame(page, { path: '/settingsProfile', rpc: { email_alerts_available: () => isAvailable } });
  const emailSwitch = page.getByRole('checkbox', { name: 'Avvisi via email' });
  const openNotifications = () => page.getByRole('button', { name: 'Notifiche', exact: true }).last().click();
  await openNotifications();
  await expect(page.getByRole('heading', { name: 'Inviti di gioco' })).toBeVisible();
  await expect(page.getByText('Avvisi via email')).toHaveCount(0);

  isAvailable = true;
  await page.reload();
  await openNotifications();
  await expect(page.getByText('Avvisi via email')).toBeVisible();
  await expect(emailSwitch).toBeChecked();
  await emailSwitch.uncheck({ force: true });
  await page.getByRole('button', { name: 'Salva modifiche' }).click();
  await expect.poll(() => saved?.notifications_email).toBe(false);
  // Senza una foto propria non si salva il percorso di quella predefinita.
  expect(saved?.avatar).toBe('');
});

test('la chat si apre sull’ultimo messaggio e dice il giorno', async ({ page }) => {
  await openOnlineGame(page, { path: '/friends', inbox: { friends: [FRIEND] }, tables: FRIENDSHIPS });
  await page.route('**/api/conversations', (route) => route.fulfill({ json: { conversations: [] } }));
  await page.route(/\/api\/messages/, (route) => route.fulfill({
    json: {
      messages: Array.from({ length: 40 }, (_, index) => ({
        id: index + 1, sender_id: OPPONENT.id, receiver_id: ME.id, text: { content: `messaggio ${index + 1}` }, sent_at: '2025-03-01T10:00:00Z',
      })),
      nextCursor: null,
    },
  }));
  await page.getByRole('button', { name: 'Chat amici' }).click();
  await page.getByRole('dialog', { name: 'Chat amici' }).getByRole('button', { name: /bruno/ }).click();
  const chat = page.getByRole('dialog', { name: 'bruno' });
  await expect(chat.getByText('messaggio 40')).toBeInViewport();
  await expect(chat.getByText('messaggio 1', { exact: true })).not.toBeInViewport();
  await expect(chat.getByText(/1 mar/).last()).toBeVisible();
});

test('un nome utente già preso si spiega e una foto grande si riduce da sola', async ({ page }) => {
  let saved: Record<string, unknown> | undefined;
  await page.route('**/api/settings', (route) => {
    saved = route.request().postDataJSON();
    return route.fulfill({ status: 409, json: { error: 'username_taken' } });
  });
  await openOnlineGame(page, { path: '/settingsProfile' });
  await expect(page.getByLabel('Nome utente')).toHaveValue(ME.username);

  const picker = page.getByRole('main').locator('input[type=file]');
  await picker.setInputFiles({ name: 'finta.png', mimeType: 'image/png', buffer: Buffer.from('testo') });
  await expect(page.getByText('Questo file non si apre come immagine.')).toBeVisible();
  const photo = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 1_600;
    canvas.height = 900;
    canvas.getContext('2d')!.fillRect(0, 0, 1_600, 900);
    return canvas.toDataURL('image/png').split(',')[1];
  });
  await picker.setInputFiles({ name: 'foto.png', mimeType: 'image/png', buffer: Buffer.from(photo, 'base64') });
  const preview = page.getByRole('main').locator('form img');
  await expect(preview).toHaveAttribute('src', /^data:image\/jpeg/);
  expect(await preview.evaluate(async (image: HTMLImageElement) => {
    const file = Object.assign(new Image(), { src: image.src });
    await file.decode();
    return [file.naturalWidth, file.naturalHeight];
  })).toEqual([256, 256]);

  await page.getByRole('button', { name: 'Salva modifiche' }).click();
  await expect(page.getByText('Questo nome utente è già in uso.')).toBeVisible();
  expect(String(saved?.avatar)).toMatch(/^data:image\/jpeg/);
});

test('un messaggio inviato mentre la chat si carica non sparisce', async ({ page }) => {
  await openOnlineGame(page, { path: '/friends', inbox: { friends: [FRIEND] }, tables: FRIENDSHIPS });
  await page.route('**/api/conversations', (route) => route.fulfill({ json: { conversations: [] } }));
  const message = (id: number, content: string) => ({ id, sender_id: ME.id, receiver_id: OPPONENT.id, text: { content }, sent_at: '2026-12-24T10:00:00Z' });
  let answerList = () => {};
  const isListReleased = new Promise<void>((resolve) => { answerList = resolve; });
  await page.route(/\/api\/messages/, async (route) => {
    if (route.request().method() === 'POST') return route.fulfill({ status: 201, json: message(2, 'arrivo') });
    // La risposta è stata preparata prima dell'invio.
    await isListReleased;
    return route.fulfill({ json: { messages: [message(1, 'ci sei?')], nextCursor: null } });
  });
  await page.getByRole('button', { name: 'Chat amici' }).click();
  await page.getByRole('dialog', { name: 'Chat amici' }).getByRole('button', { name: /bruno/ }).click();
  const chat = page.getByRole('dialog', { name: 'bruno' });
  await chat.getByRole('textbox').fill('arrivo');
  await chat.getByRole('textbox').press('Enter');
  await expect(chat.getByText('arrivo')).toBeVisible();
  answerList();
  await expect(chat.getByText('ci sei?')).toBeVisible();
  await expect(chat.getByText('arrivo')).toBeVisible();
});

test('un indirizzo di foto inventato risponde 404', async ({ request }) => {
  expect((await request.get('/api/avatar/1/non-esiste')).status()).toBe(404);
});
