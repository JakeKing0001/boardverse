import { Chess, type Color, type Square } from 'chess.js';
import { applyUciMove } from '../stockfish';

interface Base {
  /** Posizione in notazione FEN. */
  f: string;
  /** Spiegazione mostrata alla fine: chiave del testo, poi i valori da inserire. */
  why?: string[][];
}

/** Problema con una linea sola. La prima mossa è dell'avversario, poi si alternano. */
export interface LineExercise extends Base { k: 'line'; m: string }
/** Una mossa sola, fra quelle accettate. */
export interface AnyExercise extends Base { k: 'any'; ask: string; ok: string }
/** Si muove sempre lo stesso pezzo fino a toccare tutte le case d'arrivo. */
export interface TourExercise extends Base { k: 'tour'; ask: string; goals: string; max: number; avoid?: boolean }
/** Si toccano tutte le case giuste. */
export interface TapExercise extends Base { k: 'tap'; ask: string; ok: string; mark?: string }
/** Domanda sulla posizione con una risposta giusta. */
export interface QuizExercise extends Base { k: 'quiz'; ask: string; options: string[]; ok: number; mark?: string }

export type Exercise = LineExercise | AnyExercise | TourExercise | TapExercise | QuizExercise;

export type MatchGoal = 'keep' | 'mate' | 'promote' | 'opening' | 'game';

export interface MatchSetup {
  f: string;
  me: Color;
  goal: MatchGoal;
}

export interface Lesson {
  /** Schede da leggere prima, in più rispetto a quelle dell'argomento. */
  cards?: string[];
  x?: Exercise[];
  match?: MatchSetup;
}

export interface UnitContent { lessons: Lesson[] }

export interface PlayState {
  fen: string;
  /** Mosse giuste già fatte da chi risolve. */
  step: number;
  /** Case d'arrivo o case giuste già toccate. */
  reached: string[];
  lastMove: { from: Square; to: Square } | null;
}

export type Verdict = 'right' | 'wrong' | 'solved';

export interface Outcome {
  verdict: Verdict;
  state: PlayState;
  san?: string;
  /** Mossa con cui l'avversario risponde, da mostrare dopo un momento. */
  reply?: { state: PlayState; san: string };
}

// Gli esercizi sui movimenti hanno scacchiere senza re, che chess.js di norma rifiuta.
export const readPosition = (fen: string) => new Chess(fen, { skipValidation: true });

const words = (text: string) => text.split(' ').filter(Boolean);

function withTurn(fen: string, color: Color): string {
  const parts = fen.split(' ');
  parts[1] = color;
  parts[3] = '-';
  return parts.join(' ');
}

/** Posizione in cui tocca a chi risolve. */
export function startExercise(exercise: Exercise): PlayState {
  const start: PlayState = { fen: exercise.f, step: 0, reached: [], lastMove: null };
  if (exercise.k !== 'line') return start;
  const { fen, move } = applyUciMove(exercise.f, words(exercise.m)[0]);
  return { ...start, fen, lastMove: { from: move.from, to: move.to } };
}

/** Colore di chi risolve. */
export function solverColor(exercise: Exercise): Color {
  const turn = exercise.f.split(' ')[1] as Color;
  if (exercise.k !== 'line') return turn;
  return turn === 'w' ? 'b' : 'w';
}

/** Mossa attesa adesso. Vuota se gli spostamenti possibili sono molti. */
export function expectedMove(exercise: Exercise, state: PlayState): string | null {
  if (exercise.k === 'line') return words(exercise.m)[1 + state.step * 2] ?? null;
  if (exercise.k === 'any') return words(exercise.ok)[0];
  if (exercise.k === 'tour') return findTourStep(exercise, state);
  return null;
}

/** Case dove il pezzo degli esercizi di movimento verrebbe catturato. */
export function forbiddenSquares(exercise: Exercise, fen: string): Set<string> {
  if (exercise.k !== 'tour' || !exercise.avoid) return new Set();
  const color = fen.split(' ')[1] as Color;
  const position = readPosition(fen);
  const own = position.board().flat().find((piece) => piece?.color === color && piece.type !== 'p');
  // Il pezzo in cammino non copre le case dietro di sé.
  if (own) position.remove(own.square);
  const enemy = color === 'w' ? 'b' : 'w';
  return new Set(position.board().flatMap((row, rank) => row.map((_, file) => `${'abcdefgh'[file]}${8 - rank}` as Square))
    .filter((square) => position.isAttacked(square, enemy)));
}

/** Il pezzo in cammino negli esercizi di movimento: i pedoni attorno fanno solo da ostacolo. */
export function tourPiece(fen: string): Square {
  const color = fen.split(' ')[1];
  const own = readPosition(fen).board().flat().filter((piece) => piece?.color === color);
  return (own.find((piece) => piece!.type !== 'p') ?? own[0])!.square;
}

function tourMoves(exercise: TourExercise, fen: string) {
  const forbidden = forbiddenSquares(exercise, fen);
  return readPosition(fen).moves({ square: tourPiece(fen), verbose: true }).filter((move) => !forbidden.has(move.to));
}

function findTourStep(exercise: TourExercise, state: PlayState): string | null {
  const goals = words(exercise.goals);
  const color = state.fen.split(' ')[1] as Color;
  let frontier = [{ fen: state.fen, reached: state.reached, first: '' }];
  const visited = new Set<string>();
  for (let depth = 0; depth <= exercise.max && frontier.length; depth += 1) {
    const next: typeof frontier = [];
    for (const node of frontier) {
      for (const move of tourMoves(exercise, node.fen)) {
        const reached = goals.includes(move.to) && !node.reached.includes(move.to)
          ? [...node.reached, move.to] : node.reached;
        const first = node.first || `${move.from}${move.to}`;
        if (reached.length === goals.length) return first;
        const fen = withTurn(move.after, color);
        const key = `${fen.split(' ')[0]} ${[...reached].sort().join()}`;
        if (visited.has(key)) continue;
        visited.add(key);
        next.push({ fen, reached, first });
      }
    }
    frontier = next;
  }
  return null;
}

/** Applica una mossa. I pedoni diventano sempre donna. */
export function judgeMove(exercise: Exercise, state: PlayState, from: Square, to: Square): Outcome | null {
  const position = readPosition(state.fen);
  const legal = position.moves({ square: from, verbose: true }).filter((move) => move.to === to);
  const move = legal.find((candidate) => candidate.promotion === 'q') ?? legal[0];
  if (!move) return null;
  const uci = `${from}${to}${move.promotion ?? ''}`;
  const after: PlayState = { ...state, fen: move.after, lastMove: { from, to } };

  if (exercise.k === 'any') {
    return { verdict: words(exercise.ok).includes(uci) ? 'solved' : 'wrong', state: after, san: move.san };
  }

  if (exercise.k === 'tour') {
    const goals = words(exercise.goals);
    const reached = goals.includes(to) && !state.reached.includes(to) ? [...state.reached, to] : state.reached;
    const next = { ...after, fen: withTurn(move.after, move.color), step: state.step + 1, reached };
    if (forbiddenSquares(exercise, state.fen).has(to)) return { verdict: 'wrong', state: next, san: move.san };
    if (reached.length === goals.length) return { verdict: 'solved', state: next, san: move.san };
    return { verdict: next.step >= exercise.max ? 'wrong' : 'right', state: next, san: move.san };
  }

  if (exercise.k !== 'line') return null;
  const moves = words(exercise.m);
  const index = 1 + state.step * 2;
  // Un matto diverso da quello previsto vale comunque.
  const isMate = readPosition(move.after).isCheckmate();
  if (uci !== moves[index] && !isMate) return { verdict: 'wrong', state: after, san: move.san };
  if (isMate || index >= moves.length - 1) return { verdict: 'solved', state: after, san: move.san };
  const reply = applyUciMove(move.after, moves[index + 1]);
  return {
    verdict: 'right',
    state: after,
    san: move.san,
    reply: {
      san: reply.move.san,
      state: { ...after, step: state.step + 1, fen: reply.fen, lastMove: { from: reply.move.from, to: reply.move.to } },
    },
  };
}

/** Tocca una casa negli esercizi «trova tutte le case». */
export function judgeTap(exercise: TapExercise, state: PlayState, square: string): Outcome | null {
  if (state.reached.includes(square)) return null;
  const right = words(exercise.ok);
  if (!right.includes(square)) return { verdict: 'wrong', state };
  const reached = [...state.reached, square];
  return { verdict: reached.length === right.length ? 'solved' : 'right', state: { ...state, reached } };
}
