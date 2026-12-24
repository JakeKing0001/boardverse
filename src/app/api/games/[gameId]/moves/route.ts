import { NextResponse } from 'next/server';
import { createServerSupabase } from '../../../../../../lib/supabaseServer';
import {
  AuthenticationError,
  requireAuthenticatedProfile,
} from '../../../../../../lib/serverAuth';

const SQUARE_PATTERN = /^[a-h][1-8]$/;
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const PROMOTIONS = new Set(['q', 'r', 'b', 'n']);

export const POST = async (
  req: Request,
  context: { params: Promise<{ gameId: string }> },
) => {
  try {
    const supabase = createServerSupabase(req);
    await requireAuthenticatedProfile(supabase);

    const { gameId: gameIdParam } = await context.params;
    const gameId = gameIdParam.trim();
    const body = await req.json();
    const from = typeof body.from === 'string' ? body.from.trim() : '';
    const to = typeof body.to === 'string' ? body.to.trim() : '';
    const promotion =
      typeof body.promotion === 'string' && PROMOTIONS.has(body.promotion)
        ? body.promotion
        : undefined;

    if (
      !UUID_PATTERN.test(gameId)
      || !SQUARE_PATTERN.test(from)
      || !SQUARE_PATTERN.test(to)
    ) {
      return NextResponse.json({ error: 'Invalid move' }, { status: 400 });
    }

    // Turno, regole e tempo li controlla il database.
    const { data, error } = await supabase.rpc('submit_game_move', {
      target_game_id: gameId,
      target_from_sq: from,
      target_to_sq: to,
      target_promotion: promotion ?? null,
    });

    if (error) {
      console.error('Move submission error:', error.message);
      const status = { '42501': 403, P0002: 404, '23514': 422 }[error.code] ?? 409;
      return NextResponse.json({ error: 'Move rejected' }, { status });
    }
    if (!data?.[0]) {
      return NextResponse.json({ error: 'Time is over' }, { status: 409 });
    }

    return NextResponse.json(data[0], { status: 201 });
  } catch (error) {
    if (error instanceof AuthenticationError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error('Move route error:', error);
    return NextResponse.json({ error: 'An error occurred' }, { status: 500 });
  }
};
