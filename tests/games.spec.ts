import { expect, test, type Page } from '@playwright/test';
import { GAME_ID, ME, OPPONENT, REMATCH_ID, openOnlineGame, uciToRow } from './onlineBackend';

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

test('la mossa arrivata mentre la rete era caduta si vede quando torna', async ({ page }) => {
  const backend = await openOnlineGame(page, { moves: ['e2e4'] });
  await expect(page.locator('#e4 img')).toBeVisible();
  backend.moves.push(uciToRow('e7e5', 1, Date.now()));
  await page.evaluate(() => { window.dispatchEvent(new Event('online')); });
  await expect(page.locator('#e5 img')).toBeVisible();
});

test('creando una partita un campo del tempo svuotato vale zero', async ({ page }) => {
  await page.route('**/api/games?*', (route) => route.fulfill({ json: { games: [], nextCursor: null } }));
  await openOnlineGame(page, { path: '/online' });
  await page.getByRole('button', { name: 'Crea partita' }).first().click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByText('Tempo per giocatore: 10 min')).toBeVisible();
  await dialog.getByLabel('Minuti').fill('');
  await dialog.getByLabel('Giorni').fill('2');
  await expect(dialog.getByText('Modalità: Quotidiano')).toBeVisible();
  await expect(dialog).not.toContainText('NaN');
});
