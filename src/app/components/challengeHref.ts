import type { ChessChallenge } from '../../../services/challenge';

export function challengeHref(challenge: ChessChallenge) {
  return {
    pathname: '/chessboard',
    query: {
      mode: 'challenge',
      time: 0,
      challengeId: challenge.id,
      fen_challenge: challenge.fen,
      check_moves: challenge.number_moves,
    },
  };
}
