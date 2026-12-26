import { expect, test, type Page } from '@playwright/test';

async function openChallenge(page: Page, fen: string, cpuMoves: string[]) {
  await page.route('**/api/challenge', (route) => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify([{
      id: 900,
      fen,
      number_moves: cpuMoves.length + 1,
      cpu_moves: cpuMoves,
      created_at: '2026-12-24T00:00:00.000Z',
      title: 'Sfida di prova',
      description: 'Il Bianco dà matto.',
      difficulty: 'intermediate',
      theme: 'Prova',
      rating: 1200,
      hint: 'Guarda la colonna aperta.',
      sort_order: 1,
      translations: { en: { title: 'Test puzzle', hint: 'Look at the open file.' } },
    }]),
  }));
  await page.route('**/rest/v1/rpc/get_daily_challenge', (route) => route.fulfill({
    json: { day: '2026-12-24', challengeId: 900, solvedDays: null },
    headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' },
  }));
  await page.goto('/challenge');
  await page.getByRole('link', { name: /1\. Sfida di prova/ }).click();
  await page.waitForURL('**/chessboard?**');
  await expect(page.locator('#g1 img, #c1 img').first()).toBeVisible();
}

test('la scelta modalità non dipende da HDR esterni', async ({ page }) => {
  const hdrRequests: string[] = [];
  const modelRequests: string[] = [];
  const pageErrors: string[] = [];
  const criticalConsoleErrors: string[] = [];
  const failedRequests: string[] = [];

  page.on('request', (request) => {
    if (/\.hdr(?:$|\?)/i.test(request.url())) {
      hdrRequests.push(request.url());
    }
    if (/\.(?:glb|gltf)(?:$|\?)/i.test(request.url())) {
      modelRequests.push(request.url());
    }
  });
  page.on('pageerror', (error) => {
    pageErrors.push(error.stack || error.message);
  });
  page.on('requestfailed', (request) => {
    failedRequests.push(`${request.url()} — ${request.failure()?.errorText ?? 'errore sconosciuto'}`);
  });
  page.on('console', (message) => {
    const text = message.text();
    if (
      message.type() === 'error'
      && /hydration failed|module factory is not available|venice_sunset|Environment\.js/i.test(text)
    ) {
      criticalConsoleErrors.push(text);
    }
  });

  await page.goto('/gameMode');

  await expect(page.getByRole('heading', { name: 'Seleziona la modalità' })).toBeVisible();
  await expect(page.locator('canvas')).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Multigiocatore' })).toHaveAttribute(
    'href',
    '/chooseTime?mode=multiplayer',
  );
  await expect(page.getByRole('link', { name: 'IA', exact: true })).toHaveAttribute(
    'href',
    '/chooseTime?mode=ai',
  );
  await page.waitForTimeout(1_000);

  expect(hdrRequests).toEqual([]);
  expect(modelRequests).toEqual([]);
  expect({ pageErrors, failedRequests }).toEqual({
    pageErrors: [],
    failedRequests: [],
  });
  expect(criticalConsoleErrors).toEqual([]);
});

test('la homepage permette di giocare subito un matto in 1', async ({ page }) => {
  await page.goto('/');

  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/Scacchi in\sdue, online o contro Stockfish/);
  await expect(page.getByRole('link', { name: 'Inizia a giocare' })).toHaveAttribute('href', '/gameMode');
  await expect(page.getByRole('heading', { name: 'Scacchiera 2D e 3D' })).toBeVisible();

  const puzzle = page.getByRole('region', { name: 'Matto in 1, muove il Bianco' });
  await puzzle.locator('[data-square="f6"]').click();
  await puzzle.locator('[data-square="f7"]').click();
  await expect(puzzle.getByRole('status')).toContainText('non dà matto');

  await expect(puzzle.locator('[data-square="f6"] img')).toHaveCount(1);
  await puzzle.locator('[data-square="f6"]').click();
  await puzzle.locator('[data-square="h8"]').click();
  await expect(puzzle.getByRole('status')).toContainText('scacco matto');
});

test('lingua e tema scelti senza account restano dopo il ricaricamento', async ({ page }) => {
  await page.goto('/gameMode');
  await page.evaluate(() => {
    localStorage.setItem('boardverse-guest-language', 'en');
    localStorage.setItem('boardverse-guest-theme', 'dark');
  });
  await page.reload();

  await expect(page.getByRole('heading', { name: 'Choose a game mode', level: 1 })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.locator('html')).toHaveClass(/dark/);
});

test('muovere un pedone mantiene il DOM sincronizzato con React', async ({ page }) => {
  const pageErrors: string[] = [];
  const removeChildErrors: string[] = [];

  page.on('pageerror', (error) => {
    pageErrors.push(error.stack || error.message);
  });
  page.on('console', (message) => {
    if (
      message.type() === 'error'
      && /removeChild|not a child of this node|NotFoundError/i.test(message.text())
    ) {
      removeChildErrors.push(message.text());
    }
  });

  await page.goto('/chessboard?mode=multiplayer&time=600');

  const fromSquare = page.locator('#e2');
  const toSquare = page.locator('#e4');
  await expect(fromSquare.locator('img')).toHaveAttribute('src', /wp\.svg$/);

  await fromSquare.click();
  await expect(toSquare).toHaveClass(/move-quiet/);
  await toSquare.click();

  await expect(fromSquare.locator('img')).toHaveCount(0);
  await expect(toSquare.locator('img')).toHaveAttribute('src', /wp\.svg$/);
  await page.waitForTimeout(250);

  expect(pageErrors).toEqual([]);
  expect(removeChildErrors).toEqual([]);
});

test('la visuale passa da 2D a 3D durante la partita senza perdere la posizione', async ({ page }) => {
  const pageErrors: string[] = [];
  page.on('pageerror', (error) => {
    pageErrors.push(error.stack || error.message);
  });

  await page.goto('/chessboard?mode=multiplayer&time=600');

  await page.locator('#e2').click();
  await page.locator('#e4').click();
  await expect(page.locator('#e4 img')).toHaveAttribute('src', /wp\.svg$/);

  const threeDimensionalView = page.getByRole('button', { name: 'Visuale 3D' });
  await threeDimensionalView.click();
  await expect(threeDimensionalView).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('group', { name: 'Visuale 3D' })).toBeVisible();
  await expect(page.locator('canvas')).toBeVisible({ timeout: 15_000 });
  const interactionHint = page.getByText('Trascina per ruotare · scorri per zoomare');
  if ((page.viewportSize()?.width ?? 0) <= 640) {
    await expect(interactionHint).toBeHidden();
  } else {
    await expect(interactionHint).toBeVisible();
  }
  const immersiveScene = page.locator('.board-3d-immersive');
  await expect(immersiveScene).toHaveCSS('position', 'fixed');
  const sceneBounds = await immersiveScene.boundingBox();
  const viewport = page.viewportSize();
  expect(sceneBounds?.width).toBeGreaterThanOrEqual((viewport?.width ?? 1) - 1);
  expect(sceneBounds?.height).toBeGreaterThanOrEqual((viewport?.height ?? 1) - 1);

  const twoDimensionalView = page.getByRole('button', { name: 'Visuale 2D' });
  await twoDimensionalView.click();
  await expect(twoDimensionalView).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#e2 img')).toHaveCount(0);
  await expect(page.locator('#e4 img')).toHaveAttribute('src', /wp\.svg$/);

  expect(pageErrors).toEqual([]);
});

test('ChooseTime conserva la modalità e avvia anche un tempo personalizzato', async ({ page }) => {
  await page.goto('/chooseTime?mode=ai');

  await expect(page.getByRole('heading', { name: 'Scegli il tempo', level: 1 })).toBeVisible();
  await expect(page.getByText('IA', { exact: true })).toBeVisible();
  await expect(page.getByText('Consigliato', { exact: true })).toBeVisible();
  const difficultySlider = page.getByLabel('Difficoltà di Stockfish');
  await expect(difficultySlider).toHaveValue('3');
  await difficultySlider.press('End');
  await expect(difficultySlider).toHaveValue('5');
  await expect(page.getByText('Maestro', { exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: '10 min — Tempo per giocatore' })).toHaveAttribute(
    'href',
    '/chessboard?mode=ai&time=600&difficulty=5',
  );

  await page.getByRole('button', { name: 'Tempo personalizzato' }).click();
  const dialog = page.getByRole('dialog', { name: 'Tempo personalizzato' });
  await expect(dialog).toBeVisible();

  const startButton = dialog.getByRole('button', { name: 'Inizia la partita' });
  await expect(startButton).toBeDisabled();
  await dialog.getByLabel('Secondi').fill('45');
  await expect(dialog.getByText('45 s', { exact: true })).toBeVisible();
  await expect(startButton).toBeEnabled();

  await startButton.click();
  await page.waitForURL('**/chessboard?mode=ai&time=45&difficulty=5');
  await expect(page.locator('#e2 img')).toHaveAttribute('src', /wp\.svg$/);
});

test('in modalità IA Stockfish risponde dal browser, senza servizi esterni', async ({ page, baseURL }) => {
  const pageErrors: string[] = [];
  const engineRequests: string[] = [];
  const externalHosts = new Set<string>();

  page.on('pageerror', (error) => {
    pageErrors.push(error.stack || error.message);
  });
  page.on('request', (request) => {
    const { protocol, hostname } = new URL(request.url());
    if (protocol.startsWith('http') && hostname !== new URL(baseURL!).hostname && !hostname.endsWith('.supabase.co')) {
      externalHosts.add(hostname);
    }
  });
  await page.route('**/stockfish/**/*.wasm', async (route) => {
    engineRequests.push(route.request().url());
    await new Promise((resolve) => setTimeout(resolve, 1_500));
    await route.continue();
  });

  await page.goto('/chessboard?mode=ai&time=600');
  await page.locator('#e2').click();
  await expect(page.locator('#e4')).toHaveClass(/move-quiet/);
  await page.locator('#e4').click();

  await expect(page.getByRole('status')).toContainText('Stockfish sta pensando');
  await expect(page.locator('.board-square img[src*="/b"]')).toHaveCount(16);
  await expect(page.getByRole('list', { name: 'Mosse' }).getByRole('listitem')).toHaveText(/^1\.\s*e4\s*\S+/);
  await expect(page.getByRole('status')).toHaveCount(0);

  expect(engineRequests).toHaveLength(1);
  expect([...externalHosts]).toEqual([]);
  expect(pageErrors).toEqual([]);
});

test('se Stockfish non si carica risponde il motore semplice', async ({ page }) => {
  await page.route('**/stockfish/**', (route) => route.abort());
  await page.goto('/chessboard?mode=ai&time=600');
  await page.locator('#e2').click();
  await page.locator('#e4').click();

  await expect(page.getByRole('list', { name: 'Mosse' }).getByRole('listitem')).toHaveText(/^1\.\s*e4\s*\S+/);
  await expect(page.getByRole('status')).toContainText('Senza Stockfish: motore semplice');
});

test('il catalogo challenge carica filtri e puzzle', async ({ page }, testInfo) => {
  await page.route('**/api/challenge', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify([
        {
          id: 1,
          fen: 'rnb1k2r/1p1ppp2/p1p2Q2/7p/4nb1p/3PPN2/PPP3PR/RNB1KB2 w Qkq - 2 13',
          number_moves: 1,
          cpu_moves: [],
          created_at: '2026-07-22T00:00:00.000Z',
          title: 'La torre intrappolata',
          description: 'Trova il colpo di donna decisivo.',
          difficulty: 'beginner',
          theme: 'Matto con la donna',
          rating: 700,
          hint: 'Controlla la diagonale che termina in h8.',
          sort_order: 1,
        },
        {
          id: 12,
          fen: 'q2B2kr/3pb2p/1r2p3/Np3Pp1/p1Pp4/3n3P/2R4K/Q4bNR b - - 1 35',
          number_moves: 1,
          cpu_moves: [],
          created_at: '2026-07-22T00:00:00.000Z',
          title: 'Il colpo silenzioso',
          description: 'Trova l’unico matto disponibile.',
          difficulty: 'expert',
          theme: 'Unica mossa',
          rating: 1620,
          hint: 'Controlla la diagonale del re.',
          sort_order: 12,
        },
      ]),
    });
  });

  const catalogResponse = page.waitForResponse(
    (response) => response.url().includes('/api/challenge'),
    { timeout: 60_000 },
  );
  await page.goto('/challenge');
  expect((await catalogResponse).ok()).toBeTruthy();

  await expect(page.getByRole('heading', { name: 'Sfide', level: 1 })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Avanzata' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'La torre intrappolata' })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole('progressbar', { name: 'Sfide completate' })).toHaveAttribute('aria-valuenow', '0');

  await page.getByRole('button', { name: 'Esperta' }).click();
  await expect(page.getByRole('button', { name: 'Esperta' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('heading', { name: 'Il colpo silenzioso' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'La torre intrappolata' })).toBeHidden();
  await page.screenshot({
    path: testInfo.outputPath(`challenge-${testInfo.project.name}.png`),
    fullPage: true,
  });
});

const multiMoveChallenges = [
  {
    name: 'matto in 2',
    fen: '2kr3r/pp1n1ppp/2p5/8/5B2/5Q2/PPP1BPPP/2KR3R w - - 0 1',
    cpuMoves: ['b7c6'],
    moves: [['f3', 'c6'], ['e2', 'a6']],
    replies: ['c6'],
  },
  {
    name: 'matto in 3',
    fen: '5rk1/5Npp/8/8/2Q5/8/5PPP/6K1 w - - 0 1',
    cpuMoves: ['g8h8', 'f8g8'],
    moves: [['f7', 'h6'], ['c4', 'g8'], ['h6', 'f7']],
    replies: ['h8', 'g8'],
  },
];

for (const challenge of multiMoveChallenges) {
  test(`una sfida di ${challenge.name} si completa con le risposte del Nero`, async ({ page }) => {
    await openChallenge(page, challenge.fen, challenge.cpuMoves);

    for (const [index, [from, to]] of challenge.moves.entries()) {
      await page.locator(`#${from}`).click();
      await page.locator(`#${to}`).click();
      const reply = challenge.replies[index];
      if (reply) {
        await expect(page.locator(`#${reply} img`)).toHaveAttribute('src', /\/b[a-z]\.svg$/);
      }
    }

    await expect(page.getByRole('dialog', { name: 'Scacco matto' })).toBeVisible();
  });
}

test('sfida del giorno: suggerimento, testi tradotti e serie senza account', async ({ page }) => {
  await page.addInitScript(() => {
    if (!localStorage.getItem('boardverse-daily-days')) localStorage.setItem('boardverse-daily-days', '["2026-12-22","2026-12-23"]');
  });
  await openChallenge(page, '6k1/5ppp/8/8/2Q5/8/5PPP/6K1 w - - 0 1', []);
  await page.getByRole('button', { name: 'Suggerimento' }).click();
  await expect(page.getByText('Guarda la colonna aperta.')).toBeVisible();
  await page.locator('#c4').click();
  await page.locator('#c8').click();
  await expect(page.getByRole('dialog', { name: 'Scacco matto' })).toBeVisible();

  await page.goto('/challenge');
  const daily = page.getByRole('link', { name: /Sfida del giorno/ });
  await expect(daily).toContainText('Risolta. La prossima esce a mezzanotte, ora italiana.');
  await expect(daily).toContainText('Giorni di fila: 3');

  await page.evaluate(() => localStorage.setItem('boardverse-guest-language', 'en'));
  await page.goto('/');
  await expect(page.getByRole('link', { name: /Daily puzzle/ })).toContainText('Test puzzle');
});

test('una sfida sbagliata finisce con un messaggio invece di bloccarsi', async ({ page }) => {
  // Donna in c8 dà scacco ma non matto: il re esce da h7.
  await openChallenge(page, '6k1/5pp1/7p/8/2Q5/8/5PPP/6K1 w - - 0 1', []);
  await page.locator('#c4').click();
  await page.locator('#c8').click();

  await expect(page.getByRole('dialog', { name: 'Sfida non riuscita' })).toBeVisible();
});

test('le statistiche proteggono i dati quando non si è autenticati', async ({ page }, testInfo) => {
  await page.goto('/statistics');

  await expect(page.getByRole('heading', { name: 'Statistiche', level: 1 })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Accedi alle tue statistiche' })).toBeVisible();
  await expect(page.getByRole('main').getByRole('link', { name: 'Accedi' })).toHaveAttribute('href', '/login');
  if (testInfo.project.name === 'mobile') {
    await page.getByRole('button', { name: 'Apri menu principale' }).click();
  }
  await expect(page.getByRole('link', { name: 'Modalità di gioco' })).toHaveAttribute('href', '/gameMode');
  await expect(page.getByRole('link', { name: 'Classifica' })).toHaveAttribute('href', '/leaderboard');
  await expect(page.getByRole('button', { name: /Chat amici|Notifiche/ })).toHaveCount(0);
});

test('la pagina Chi siamo è localizzata e non contiene collegamenti interrotti', async ({ page }) => {
  await page.goto('/about');

  await expect(page).toHaveTitle('Chi siamo | BoardVerse');
  await expect(page.getByRole('heading', { name: 'Chi siamo', level: 1 })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Davide Pesino' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Crea un account' })).toHaveAttribute('href', '/register');
  await expect(page.locator('a[href="/careers"]')).toHaveCount(0);
});

test('un link di recupero scaduto propone di richiederne uno nuovo', async ({ page }) => {
  await page.goto('/reset-password#error=access_denied&error_code=otp_expired');

  await expect(page.getByRole('heading', { name: 'Scegli una nuova password' })).toBeVisible();
  await expect(page.getByText('Il link di recupero è scaduto')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Invia link di recupero' })).toHaveAttribute('href', '/forgot-password');
});
