import { NextResponse } from 'next/server';
import { createServerSupabase } from '../../../../lib/supabaseServer';

const MOVE_PATTERN = /^[a-h][1-8][a-h][1-8][qrbn]?$/;

/** Registra una sfida risolta. Il database rigioca le mosse e rifiuta quelle sbagliate. */
export const POST = async (req: Request) => {
  try {
    const supabase = createServerSupabase(req);
    const { challengeID, moves } = await req.json();
    const numericChallengeId = Number(challengeID);

    if (
      !Number.isInteger(numericChallengeId)
      || numericChallengeId <= 0
      || !Array.isArray(moves)
      || !moves.every((move) => typeof move === 'string' && MOVE_PATTERN.test(move))
    ) {
      return NextResponse.json({ error: 'Invalid challenge solution' }, { status: 400 });
    }

    const { error } = await supabase.rpc('complete_challenge', {
      target_challenge_id: numericChallengeId,
      moves,
    });
    if (error) {
      console.error('Challenge completion error:', error.message);
      const status = { '42501': 401, P0002: 404, '23514': 422 }[error.code] ?? 400;
      return NextResponse.json({ error: error.message }, { status });
    }

    return NextResponse.json({ message: 'Challenge completed' });
  } catch (err) {
    console.error("Unexpected error:", err);
    return NextResponse.json({ error: 'An error occurred' }, { status: 500 });
  }
};

/**
 * Handles GET requests to retrieve a list of completed challenges from the 'challenge_completed' table.
 *
 * Queries the Supabase database for the `user_id` and `challenge_id` fields of all completed challenges.
 * Returns the data as a JSON response. If an error occurs during the database query, returns an error message
 * with a 400 status code. If an unexpected error occurs, returns a generic error message with a 500 status code.
 *
 * @returns {Promise<NextResponse>} A JSON response containing the completed challenges or an error message.
 */
export const GET = async (req: Request) => {
  try {
    const supabase = createServerSupabase(req);
    const { data: authData, error: authError } = await supabase.auth.getUser();
    if (authError || !authData.user) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }

    const { data, error } = await supabase
      .from('challenge_completed')
      .select('user_id, challenge_id');

    if (error) {
      console.error("Supabase error:", error.message);
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json(data);
  } catch (err) {
    console.error("Unexpected error:", err);
    return NextResponse.json({ error: 'An error occurred' }, { status: 500 });
  }
}
