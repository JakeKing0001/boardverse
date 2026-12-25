import { expect, test, type Page, type Route } from '@playwright/test';

const GAME_ID = '11111111-1111-4111-8111-111111111111';
const REMATCH_ID = '22222222-2222-4222-8222-222222222222';
const ME = { id: 1, username: 'anna', language: 'it', theme: 'light' };
const OPPONENT = { id: 2, username: 'bruno' };

type Row = Record<string, unknown>;
interface Backend {
  game: Row;
  moves: Row[];
  /** Funzioni del database chiamate dalla pagina. */
  calls: string[];
  /** Fa rileggere la partita alla pagina, come quando si torna sulla scheda. */
  sync: () => Promise<void>;
}

const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
const uciToRow = (uci: string, index: number, startedAt: number): Row => ({
  id: index + 1,
  game_id: GAME_ID,
  ply: index + 1,
  from_sq: uci.slice(0, 2),
  to_sq: uci.slice(2, 4),
  promotion: uci[4] ?? null,
  moved_by: index % 2 === 0 ? 1 : 2,
  created_at: new Date(startedAt + index * 1_000).toISOString(),
});

/**
 * Apre una partita online con Supabase simulato: nessuna richiesta arriva al
 * progetto reale. Le regole del database si provano a parte, con SQL.
 */
async function openOnlineGame(
  page: Page,
  { moves = [], playAs = 'white', game = {}, secondsAgo = 20, onMove, path }:
  { moves?: string[]; playAs?: 'white' | 'black'; game?: Row; secondsAgo?: number; onMove?: Row; path?: string } = {},
): Promise<Backend> {
  const startedAt = Date.now() - secondsAgo * 1_000;
  const backend: Backend = {
    game: {
      id: GAME_ID,
      name: 'Prova',
      host_id: playAs === 'white' ? ME.id : OPPONENT.id,
      guest_id: playAs === 'white' ? OPPONENT.id : ME.id,
      status: 'playing',
      result: null,
      winner_id: null,
      is_private: false,
      time: 600,
      created_at: new Date(startedAt).toISOString(),
      end_reason: null,
      draw_offer_by: null,
      rematch_offer_by: null,
      rematch_game_id: null,
      ...game,
    },
    moves: moves.map((uci, index) => uciToRow(uci, index, startedAt)),
    calls: [],
    sync: () => page.evaluate(() => { document.dispatchEvent(new Event('visibilitychange')); }),
  };
  const complete = (values: Row) => Object.assign(backend.game, { status: 'complete', completed_at: new Date().toISOString(), ...values });
  const actions: Record<string, () => void> = {
    resign_game: () => complete({ result: playAs === 'white' ? 'black' : 'white', winner_id: OPPONENT.id, end_reason: 'resignation' }),
    offer_draw: () => {
      if (backend.game.draw_offer_by === OPPONENT.id) complete({ result: 'draw', end_reason: 'agreement', draw_offer_by: null });
      else backend.game.draw_offer_by = ME.id;
    },
    decline_draw: () => { backend.game.draw_offer_by = null; },
    claim_timeout: () => complete({ result: playAs === 'white' ? 'black' : 'white', winner_id: OPPONENT.id, end_reason: 'timeout' }),
    get_daily_challenge: () => {},
    request_rematch: () => {
      if (backend.game.rematch_offer_by === OPPONENT.id) backend.game.rematch_game_id = REMATCH_ID;
      else backend.game.rematch_offer_by = ME.id;
    },
  };

  await page.addInitScript(() => {
    const encode = (value: object) => btoa(JSON.stringify(value)).replace(/=+$/, '');
    const expiresAt = Math.floor(Date.now() / 1_000) + 3_600;
    const user = { id: 'auth-anna', aud: 'authenticated', email: 'anna@example.test', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' };
    const session = JSON.stringify({
      access_token: `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode({ sub: user.id, exp: expiresAt })}.firma`,
      refresh_token: 'finto',
      token_type: 'bearer',
      expires_in: 3_600,
      expires_at: expiresAt,
      user,
    });
    const getItem = Storage.prototype.getItem;
    Storage.prototype.getItem = function patched(key: string) {
      return /^sb-.*-auth-token$/.test(key) ? session : getItem.call(this, key);
    };
  });
  await page.routeWebSocket(/\/realtime\//, () => {});

  const reply = (route: Route, body: unknown, status = 200) => route.fulfill({
    status, headers: CORS, contentType: 'application/json', body: JSON.stringify(body),
  });
  await page.route(/\/(auth|rest)\/v1\//, async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
    if (path.endsWith('/auth/v1/user')) return reply(route, { id: 'auth-anna', aud: 'authenticated', email: 'anna@example.test' });
    const action = path.match(/\/rpc\/(\w+)$/)?.[1];
    if (action === 'get_user_directory') return reply(route, [{ ...ME, rating: 1200 }, { ...OPPONENT, rating: 1216 }]);
    if (action) {
      backend.calls.push(action);
      actions[action]();
      return reply(route, null);
    }
    // I risultati li scrive solo il database.
    if (path.endsWith('/games') && request.method() !== 'GET') return reply(route, { message: 'permission denied' }, 403);
    const rows = path.endsWith('/games') ? [backend.game]
      : path.endsWith('/game_moves') ? backend.moves
        : path.endsWith('/users') ? [ME]
          : [];
    return reply(route, request.headers().accept?.includes('pgrst.object') ? rows[0] : rows);
  });
  await page.route(/\/api\/(friend|friendAccepted|lastSeen|challengeComplete)/, (route) => reply(route, []));
  await page.route(`**/api/games/${GAME_ID}/moves`, (route) => {
    const { from, to, promotion } = route.request().postDataJSON();
    const row = { ...uciToRow(`${from}${to}${promotion ?? ''}`, backend.moves.length, 0), created_at: new Date().toISOString() };
    backend.moves.push(row);
    if (onMove) complete(onMove);
    return reply(route, row, 201);
  });

  await page.goto(path ?? `/chessboard?mode=online&gameId=${GAME_ID}&time=600`);
  if (!path) await expect(page.getByRole('region', { name: 'Azioni della partita' })).toBeVisible();
  return backend;
}

const play = async (page: Page, ...moves: string[]) => {
  for (const uci of moves) {
    await page.locator(`#${uci.slice(0, 2)}`).click();
    await page.locator(`#${uci.slice(2, 4)}`).click();
    await expect(page.locator(`#${uci.slice(2, 4)} img`)).toBeVisible();
    await expect(page.locator(`#${uci.slice(0, 2)} img`)).toHaveCount(0);
  }
};

test('abbandono, rivincita chiesta e accettata', async ({ page }) => {
  const backend = await openOnlineGame(page, { moves: ['e2e4'] });
  const panel = page.getByRole('region', { name: 'Azioni della partita' });

  await panel.getByRole('button', { name: 'Abbandona' }).click();
  await expect(panel.getByText("Vuoi abbandonare? La vittoria va all'avversario.")).toBeVisible();
  await panel.getByRole('button', { name: 'Annulla' }).click();
  expect(backend.game.status).toBe('playing');

  await panel.getByRole('button', { name: 'Abbandona' }).click();
  await panel.getByRole('button', { name: 'Abbandona' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('heading', { name: 'Hai perso' })).toBeVisible();
  await expect(dialog.getByText('bruno vince per abbandono.')).toBeVisible();

  await dialog.getByRole('button', { name: 'Rivincita' }).click();
  await expect(panel.getByRole('button', { name: 'Rivincita chiesta' })).toBeDisabled();

  backend.game.rematch_game_id = REMATCH_ID;
  await backend.sync();
  await page.waitForURL(`**/chessboard?mode=online&gameId=${REMATCH_ID}&time=600`);
});

test("la patta proposta dall'avversario si accetta dal pannello", async ({ page }) => {
  const backend = await openOnlineGame(page, { moves: ['e2e4', 'e7e5'], game: { draw_offer_by: OPPONENT.id } });
  const panel = page.getByRole('region', { name: 'Azioni della partita' });

  await expect(panel.getByText('bruno propone la patta.')).toBeVisible();
  await panel.getByRole('button', { name: 'Accetta' }).click();
  await expect(page.getByRole('dialog').getByText("Patta d'accordo.")).toBeVisible();
  expect(backend.calls).toContain('offer_draw');
});

test('la patta si può proporre solo dopo una mossa a testa', async ({ page }) => {
  const backend = await openOnlineGame(page, { moves: ['e2e4'] });
  const panel = page.getByRole('region', { name: 'Azioni della partita' });
  await expect(panel.getByRole('button', { name: 'Proponi patta' })).toBeDisabled();

  backend.moves.push(uciToRow('e7e5', 1, Date.now()));
  await backend.sync();
  await panel.getByRole('button', { name: 'Proponi patta' }).click();
  await expect(panel.getByRole('button', { name: 'Patta proposta' })).toBeDisabled();
});

test('il matto deciso dal database arriva con la variazione del punteggio', async ({ page }) => {
  await openOnlineGame(page, {
    playAs: 'black',
    moves: ['f2f3', 'e7e5', 'g2g4'],
    onMove: { result: 'black', winner_id: ME.id, end_reason: 'checkmate', host_rating_change: -16, guest_rating_change: 16 },
  });
  await expect(page.getByLabel('Punteggio Elo 1216')).toBeVisible();
  await play(page, 'd8h4');

  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('heading', { name: 'Hai vinto' })).toBeVisible();
  await expect(dialog.getByText('anna vince per scacco matto.')).toBeVisible();
  await expect(dialog.getByText('Punteggio Elo: +16.')).toBeVisible();
});

test('online si sceglie il pezzo della promozione', async ({ page }) => {
  const backend = await openOnlineGame(page, {
    moves: ['a2a4', 'b7b5', 'a4b5', 'a7a6', 'b5a6', 'c8b7', 'a6b7', 'b8c6'],
  });
  await page.locator('#g1').click();
  await page.locator('#b7').click();
  await page.locator('#a8').click();
  await page.getByRole('dialog').getByRole('button', { name: /cavallo/i }).click();

  await expect(page.getByRole('list', { name: 'Mosse' })).toContainText('bxa8=C');
  expect(backend.moves.at(-1)?.promotion).toBe('n');
});

test('ricaricare la pagina non restituisce tempo', async ({ page }) => {
  await openOnlineGame(page, { moves: ['e2e4', 'e7e5'], secondsAgo: 301 });
  await expect(page.locator('time').filter({ hasText: /^0[45]:/ })).toHaveCount(1);
  await page.reload();
  await expect(page.locator('time').filter({ hasText: /^0[45]:/ })).toHaveCount(1);
  await expect(page.locator('time').filter({ hasText: '09:59' })).toHaveCount(1);
});

test('il tempo scaduto chiude la partita', async ({ page }) => {
  const backend = await openOnlineGame(page, { moves: ['e2e4', 'e7e5'], secondsAgo: 599 });
  await expect(page.getByRole('dialog').getByText('bruno vince per il tempo.')).toBeVisible();
  await expect.poll(() => backend.calls).toContain('claim_timeout');
});

test('elenco mosse e PGN nella partita in due sullo stesso dispositivo', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/chessboard?mode=multiplayer&time=600');
  await expect(page.getByText('Nessuna mossa giocata.')).toBeVisible();
  await play(page, 'e2e4', 'e7e5', 'g1f3');

  await expect(page.getByRole('list', { name: 'Mosse' }).getByRole('listitem')).toHaveText([/1\.\s*e4\s*e5/, /2\.\s*Cf3/]);
  await page.getByRole('button', { name: 'Copia PGN' }).click();
  await expect(page.getByText('PGN copiato.')).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain('1. e4 e5 2. Nf3');
});

test('la stessa posizione per la terza volta è patta', async ({ page }) => {
  await page.goto('/chessboard?mode=multiplayer&time=600');
  await expect(page.locator('#g1 img')).toBeVisible();
  await play(page, 'g1f3', 'g8f6', 'f3g1', 'f6g8', 'g1f3', 'g8f6', 'f3g1', 'f6g8');
  await expect(page.getByRole('dialog').getByRole('heading', { name: 'Patta' })).toBeVisible();
  await expect(page.getByRole('dialog').getByText('Patta: stessa posizione per la terza volta.')).toBeVisible();
});

test("l'analisi segna l'errore e mostra la mossa migliore sulla scacchiera", async ({ page }) => {
  await page.goto('/chessboard?mode=multiplayer&time=600');
  await expect(page.locator('#g1 img')).toBeVisible();
  const panel = page.getByRole('region', { name: 'Analisi' });
  await play(page, 'f2f3', 'e7e5', 'g2g4');
  await expect(panel).toHaveCount(0);
  await play(page, 'd8h4');
  await page.getByRole('dialog').getByRole('button', { name: 'Chiudi' }).click();

  await panel.getByRole('button', { name: 'Analizza' }).click();
  await expect(panel.getByRole('row', { name: 'Errori gravi 1 0' })).toBeVisible();

  const mistake = panel.getByRole('button', { name: /2\. g4 Errore grave/ });
  await expect(mistake).toContainText('-M1');
  await mistake.click();
  await expect(page.locator('#g2 img')).toBeVisible();
  await expect(page.locator('#g2')).toHaveClass(/is-review-played/);
  await expect(page.locator('.is-review-best')).toHaveCount(2);

  await panel.getByRole('button', { name: 'Posizione finale' }).click();
  await expect(page.locator('#g2 img')).toHaveCount(0);
  await expect(page.locator('#h4 img')).toBeVisible();
});

test("se il motore non si carica l'analisi si ferma e si può riprovare", async ({ page }) => {
  await page.route('**/stockfish/**', (route) => route.abort());
  await page.goto('/chessboard?mode=multiplayer&time=600');
  await expect(page.locator('#g1 img')).toBeVisible();
  await play(page, 'f2f3', 'e7e5', 'g2g4', 'd8h4');
  await page.getByRole('dialog').getByRole('button', { name: 'Chiudi' }).click();
  const panel = page.getByRole('region', { name: 'Analisi' });
  await panel.getByRole('button', { name: 'Analizza' }).click();
  await expect(panel.getByText('Stockfish non si è caricato. Controlla la connessione e riprova.')).toBeVisible();

  await page.unroute('**/stockfish/**');
  await panel.getByRole('button', { name: 'Riprova' }).click();
  await expect(panel.getByRole('row', { name: 'Errori gravi 1 0' })).toBeVisible();
});

test('i suoni si spengono e la scelta resta', async ({ page }) => {
  await page.goto('/chessboard?mode=multiplayer&time=600');
  const sounds = page.getByRole('button', { name: 'Suoni' });
  await expect(sounds).toHaveAttribute('aria-pressed', 'true');
  await sounds.click();
  await expect(sounds).toHaveAttribute('aria-pressed', 'false');
  await page.reload();
  await expect(sounds).toHaveAttribute('aria-pressed', 'false');
});

const FINISHED = { status: 'complete', result: 'black', winner_id: OPPONENT.id, end_reason: 'checkmate', host_rating_change: -16, guest_rating_change: 16, completed_at: new Date().toISOString() };
const FOOLS_MATE = ['f2f3', 'e7e5', 'g2g4', 'd8h4'];

test("dalle mie partite se ne riapre una finita e si scorrono le mosse", async ({ page }) => {
  const requests: string[] = [];
  await page.route('**/api/games?*', (route) => {
    const params = new URL(route.request().url()).searchParams;
    requests.push(`${params.get('scope')} ${params.get('beforeId') ?? '-'}`);
    const isFirstPage = !params.get('beforeId');
    const game = { id: isFirstPage ? GAME_ID : REMATCH_ID, name: 'Prova', host_id: ME.id, guest_id: OPPONENT.id, time: 600, created_at: '2026-12-20T18:30:00Z', ...FINISHED };
    const games = isFirstPage
      ? [game]
      : [{ ...game, host_id: OPPONENT.id, guest_id: ME.id, result: 'draw', winner_id: null, end_reason: 'agreement', guest_rating_change: 0 }];
    return route.fulfill({ json: { games, nextCursor: isFirstPage ? { createdAt: game.created_at, id: game.id } : null } });
  });
  await openOnlineGame(page, { moves: FOOLS_MATE, game: FINISHED, path: '/games' });

  const games = page.getByRole('list', { name: 'Le mie partite' }).getByRole('listitem');
  await expect(games).toHaveCount(1);
  await expect(games.first()).toContainText(/bruno\s*Hai perso.*-16.*bruno vince per scacco matto\..*Con il Bianco · 10 min · 20 dic 2026/);
  await page.getByRole('button', { name: 'Carica altre' }).click();
  await expect(games).toHaveCount(2);
  await expect(games.nth(1)).toContainText(/Patta.*Patta d'accordo\..*Con il Nero/);
  expect(new Set(requests)).toEqual(new Set(['finished -', `finished ${GAME_ID}`]));

  await games.first().getByRole('link').click();
  const review = page.getByRole('region', { name: 'Rivedi le mosse' });
  await expect(review.getByRole('status')).toHaveText('2… Dh4#');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(review.getByRole('button', { name: 'Mossa successiva' })).toBeDisabled();

  await review.getByRole('button', { name: 'Mossa precedente' }).click();
  await expect(review.getByRole('status')).toHaveText('2. g4');
  await expect(page.locator('#d8 img')).toBeVisible();
  await expect(page.locator('#g4')).toHaveClass(/is-review-move/);

  await review.getByRole('button', { name: "Vai all'inizio" }).click();
  await expect(review.getByRole('status')).toHaveText('Posizione iniziale');
  await expect(page.locator('#g2 img')).toBeVisible();
  await page.keyboard.press('ArrowRight');
  await expect(review.getByRole('status')).toHaveText('1. f3');

  const moveList = page.getByRole('list', { name: 'Mosse' });
  await moveList.getByRole('button', { name: 'e5' }).click();
  await expect(moveList.getByRole('button', { name: 'e5' })).toHaveAttribute('aria-current', 'step');
  await expect(page.locator('#e5 img')).toBeVisible();

  await page.getByRole('button', { name: 'Visuale 3D' }).click();
  await review.getByRole('button', { name: 'Vai alla fine' }).click();
  await expect(review.getByRole('status')).toHaveText('2… Dh4#');
});

test("dopo un errore segnato dall'analisi si prosegue mossa per mossa", async ({ page }) => {
  await openOnlineGame(page, { moves: FOOLS_MATE, game: FINISHED });
  const panel = page.getByRole('region', { name: 'Analisi' });
  await panel.getByRole('button', { name: 'Analizza' }).click();
  await panel.getByRole('button', { name: /2\. g4 Errore grave/ }).click();
  await expect(page.locator('#g2')).toHaveClass(/is-review-played/);

  const review = page.getByRole('region', { name: 'Rivedi le mosse' });
  await expect(review.getByRole('status')).toHaveText('1… e5');
  await review.getByRole('button', { name: 'Mossa successiva' }).click();
  await expect(review.getByRole('status')).toHaveText('2. g4');
  await expect(page.locator('.is-review-best')).toHaveCount(0);
  await expect(page.locator('#g4 img')).toBeVisible();
});

test('le mie partite: elenco vuoto, errore e nuovo tentativo', async ({ page }) => {
  let isBroken = true;
  await page.route('**/api/games?*', (route) => (isBroken
    ? route.fulfill({ status: 400, json: { error: 'no' } })
    : route.fulfill({ json: { games: [], nextCursor: null } })));
  await openOnlineGame(page, { path: '/games' });
  await expect(page.getByText('Impossibile caricare le partite.')).toBeVisible();
  isBroken = false;
  await page.getByRole('button', { name: 'Riprova' }).click();
  await expect(page.getByText('Nessuna partita online finita.')).toBeVisible();
});

test('durante la partita non si possono scorrere le mosse', async ({ page }) => {
  await openOnlineGame(page, { moves: ['e2e4', 'e7e5'] });
  await expect(page.getByRole('region', { name: 'Rivedi le mosse' })).toHaveCount(0);
  await expect(page.getByRole('list', { name: 'Mosse' }).getByRole('button')).toHaveCount(0);
});

test("la lista online mostra le partite in attesa con il nome di chi le ha create", async ({ page }) => {
  await page.route('**/api/games?*', (route) => {
    expect(new URL(route.request().url()).searchParams.get('scope')).toBe('open');
    return route.fulfill({ json: { games: [{ id: GAME_ID, name: 'Sfida serale', host_id: OPPONENT.id, guest_id: null, status: 'waiting', is_private: false, time: 300, created_at: '2026-12-20T18:30:00Z' }], nextCursor: null } });
  });
  await openOnlineGame(page, { path: '/online' });
  await expect(page.getByRole('heading', { name: 'Partite in attesa' })).toBeVisible();
  await expect(page.getByText('bruno (1216) · 5 min')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Le mie partite' })).toHaveAttribute('href', '/games');
});
