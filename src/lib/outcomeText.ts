import type { GameEndReason } from '../types/domain';
import { formatText } from './formatText';
import type { GameOutcome } from './gameRecord';

const DRAW_TEXTS: Partial<Record<GameEndReason, string>> = {
  agreement: 'drawAgreement',
  stalemate: 'drawStalemate',
  repetition: 'drawRepetition',
  fifty_moves: 'drawFiftyMoves',
  insufficient_material: 'drawMaterial',
};
const WIN_TEXTS: Partial<Record<GameEndReason, string>> = {
  checkmate: 'winCheckmate',
  resignation: 'winResignation',
  timeout: 'winTime',
};

/** Come è finita la partita, nella lingua scelta: chi ha vinto e perché. */
export function describeOutcome(
  t: Record<string, string>,
  { result, reason }: GameOutcome,
  white: string,
  black: string,
): string {
  if (result === 'draw') return t[DRAW_TEXTS[reason] ?? 'drawText'];
  return formatText(t[WIN_TEXTS[reason] ?? 'winCheckmate'], { name: result === 'white' ? white : black });
}
