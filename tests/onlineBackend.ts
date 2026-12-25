import { expect, type Page, type Route } from '@playwright/test';

export const GAME_ID = '11111111-1111-4111-8111-111111111111';
export const REMATCH_ID = '22222222-2222-4222-8222-222222222222';
export const ME = { id: 1, username: 'anna', language: 'it', theme: 'light' };
export const OPPONENT = { id: 2, username: 'bruno' };

/** Un amico, l'amicizia che ci lega e il suo profilo, come li manda il database. */
export const FRIEND = { id: OPPONENT.id, name: OPPONENT.username, online: true, lastSeen: null };
export const FRIENDSHIPS = { friendships: [{ id: 5, user_id: ME.id, friend_id: OPPONENT.id }] };
export const PLAYER = {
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

export type Row = Record<string, unknown>;
export interface Backend {
  game: Row;
  moves: Row[];
  /** Quello che risponde check_in; le parti mancanti sono vuote. */
  inbox: Row;
  /** Funzioni del database chiamate dalla pagina. */
  calls: string[];
  /** Fa rileggere la partita alla pagina, come quando si torna sulla scheda. */
  sync: () => Promise<void>;
}

const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
export const uciToRow = (uci: string, index: number, startedAt: number): Row => ({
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
export async function openOnlineGame(
  page: Page,
  { moves = [], playAs = 'white', game = {}, opponent = {}, secondsAgo = 20, onMove, path, inbox = {}, rpc = {}, tables = {} }:
  { moves?: string[]; playAs?: 'white' | 'black'; game?: Row; opponent?: Row; secondsAgo?: number; onMove?: Row; path?: string; inbox?: Row; rpc?: Record<string, (body: Row) => unknown>; tables?: Record<string, Row[]> } = {},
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
    inbox,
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
    if (action === 'get_user_directory') return reply(route, [
      { ...ME, ratings: { quick: 1100, standard: 1200, daily: 1300 } },
      { ...OPPONENT, ratings: { quick: 1050, standard: 1216, daily: 1200 }, ...opponent },
    ]);
    if (action === 'check_in') return reply(route, { friends: [], requests: [], invites: [], waiting: [], games: [], unread: [], ...backend.inbox });
    if (action === 'email_alerts_available' && !(action in rpc)) return reply(route, false);
    if (action && action in rpc) {
      backend.calls.push(action);
      return reply(route, rpc[action](request.postDataJSON() ?? {}) ?? null);
    }
    if (action) {
      backend.calls.push(action);
      actions[action]();
      return reply(route, null);
    }
    // I risultati li scrive solo il database.
    if (path.endsWith('/games') && request.method() !== 'GET') return reply(route, { message: 'permission denied' }, 403);
    const rows = path.endsWith('/games') ? [backend.game]
      : path.endsWith('/game_moves') ? backend.moves
        : path.endsWith('/users') ? tables.users ?? [ME]
          : tables[path.split('/').at(-1)!] ?? [];
    return reply(route, request.headers().accept?.includes('pgrst.object') ? rows[0] : rows);
  });
  await page.route(/\/api\/challengeComplete/, (route) => reply(route, []));
  await page.route(`**/api/games/${GAME_ID}/moves`, (route) => {
    const { from, to, promotion } = route.request().postDataJSON();
    const row = { ...uciToRow(`${from}${to}${promotion ?? ''}`, backend.moves.length, 0), created_at: new Date().toISOString() };
    backend.moves.push(row);
    if (onMove) complete(onMove);
    return reply(route, row, 201);
  });

  // Il primo riepilogo non dà avvisi: chi cambia i dati prima che arrivi non ne vedrebbe nessuno.
  const firstCheckIn = page.waitForResponse((response) => (
    response.url().endsWith('/rpc/check_in') && response.request().method() === 'POST'
  ));
  await page.goto(path ?? `/chessboard?mode=online&gameId=${GAME_ID}&time=600`);
  await firstCheckIn;
  if (!path) await expect(page.getByRole('region', { name: 'Azioni della partita' })).toBeVisible();
  return backend;
}
