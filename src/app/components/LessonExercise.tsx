"use client";

import type { Square } from 'chess.js';
import { Lightbulb } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { askStockfish } from '../../lib/engine';
import { formatText, localizeSan } from '../../lib/formatText';
import {
  expectedMove, forbiddenSquares, judgeMove, judgeTap, readPosition, solverColor, startExercise, tourPiece,
  type Exercise, type PlayState,
} from '../../lib/learn/exercise';
import { askText, explainExercise, type CourseTexts } from '../../lib/learn/texts';
import { areSoundsEnabled, playSound, soundForMove, type GameSound } from '../../lib/sounds';
import { applyUciMove } from '../../lib/stockfish';
import LessonCoach from './LessonCoach';
import { usePieceContext } from './PieceContext';
import PuzzleBoard, { type SquareMark } from './PuzzleBoard';

const REPLY_DELAY_MS = 550;
const WHY_DEPTH = 12;
const FULL_HINT = 3;

type Status = 'play' | 'waiting' | 'wrong' | 'solved' | 'failed';

interface LessonExerciseProps {
  exercise: Exercise;
  texts: CourseTexts;
  /** Suggerimento dell'argomento, il primo dei tre. */
  topicHint: string;
  /** Aiuto già mostrato all'inizio, da 0 a 3: le prime mosse di un argomento sono guidate. */
  startHint: number;
  /** Nelle prove si risponde una volta sola e senza suggerimenti. */
  isTest: boolean;
  onDone: (isRight: boolean) => void;
}

const sound = (name: GameSound) => { if (areSoundsEnabled()) playSound(name); };

/** Un esercizio: domanda, scacchiera, risposta e spiegazione. */
export default function LessonExercise({ exercise, texts, topicHint, startHint, isTest, onDone }: LessonExerciseProps) {
  const { t, language } = usePieceContext();
  const { ui } = texts;
  const [state, setState] = useState<PlayState>(() => startExercise(exercise));
  const [status, setStatus] = useState<Status>('play');
  const [message, setMessage] = useState('');
  const [selected, setSelected] = useState<Square | null>(null);
  const [hint, setHint] = useState(startHint);
  const [isClean, setIsClean] = useState(true);
  const [answer, setAnswer] = useState<number | null>(null);
  // Posizione da cui riprovare, e ultima mossa sbagliata da spiegare.
  const [mistake, setMistake] = useState<{ before: PlayState; san: string } | null>(null);
  const [isChecking, setIsChecking] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  const heading = useRef<HTMLHeadingElement>(null);
  const feedback = useRef<HTMLDivElement>(null);
  const nextButton = useRef<HTMLButtonElement>(null);
  const whyRequest = useRef<AbortController | null>(null);

  useEffect(() => {
    // Chi usa la tastiera o un lettore di schermo riparte dalla domanda nuova.
    heading.current?.focus({ preventScroll: true });
    return () => {
      window.clearTimeout(timer.current);
      whyRequest.current?.abort();
    };
  }, []);

  const isOver = status === 'solved' || status === 'failed';
  useEffect(() => {
    if (isOver) nextButton.current?.focus({ preventScroll: true });
    // Sugli schermi piccoli la spiegazione finirebbe sotto i pulsanti.
    if (message || hint > 0) feedback.current?.scrollIntoView({ block: 'nearest' });
  }, [hint, isOver, message]);

  const position = useMemo(() => readPosition(state.fen), [state.fen]);
  const color = solverColor(exercise);
  const isTour = exercise.k === 'tour';
  const isMoving = isTour || exercise.k === 'line' || exercise.k === 'any';
  // Nei percorsi si muove un pezzo solo: è sempre scelto.
  const active = isTour && status === 'play' ? tourPiece(state.fen) : selected;
  const targets = useMemo(
    () => new Set<string>(active && status === 'play' ? position.moves({ square: active, verbose: true }).map((move) => move.to) : []),
    [active, position, status],
  );

  const expected = status === 'play' || status === 'failed' ? expectedMove(exercise, state) : null;
  const marks = useMemo(() => {
    const found: Partial<Record<Square, SquareMark>> = {};
    if (exercise.k === 'tour' && exercise.ask === 'reach') {
      exercise.goals.split(' ').filter((square) => !state.reached.includes(square))
        .forEach((square) => { found[square as Square] = { kind: 'star', label: ui.star }; });
    }
    if ('mark' in exercise && exercise.mark) found[exercise.mark as Square] = { kind: 'focus', label: ui.marked };
    if (exercise.k === 'tap') {
      const right = exercise.ok.split(' ') as Square[];
      const shown = status === 'failed' ? right : state.reached as Square[];
      shown.forEach((square) => { found[square] = { kind: 'found', label: ui.lessonDone }; });
      if (hint >= FULL_HINT && status === 'play') {
        const missing = right.find((square) => !state.reached.includes(square));
        if (missing) found[missing] = { kind: 'hint', label: ui.marked };
      }
    }
    if (expected && (hint >= 2 || status === 'failed')) found[expected.slice(0, 2) as Square] = { kind: 'focus', label: ui.marked };
    if (expected && (hint >= FULL_HINT || status === 'failed')) {
      const square = expected.slice(2, 4) as Square;
      found[square] = found[square]?.kind === 'star'
        ? { kind: 'star is-hint', label: `${ui.star}, ${ui.marked}` }
        : { kind: 'hint', label: ui.marked };
    }
    return found;
  }, [exercise, expected, hint, state.reached, status, ui]);

  const localSan = (san: string) => localizeSan(san, t.sanPieces);

  const solve = () => {
    setStatus('solved');
    setMessage(ui.right);
    sound('end');
  };

  const miss = (text: string, before: PlayState, san: string) => {
    setIsClean(false);
    if (!isTest) {
      setMistake({ before, san });
      setStatus('wrong');
      setMessage(text);
      return;
    }
    // Nella prova si torna alla posizione di prima, con la soluzione segnata.
    const solution = exercise.k === 'line' || exercise.k === 'any' ? expectedMove(exercise, before) : null;
    setState(before);
    setStatus('failed');
    setMessage(solution
      ? `${text} ${formatText(ui.solutionIs, { move: localSan(applyUciMove(before.fen, solution).move.san) })}`
      : text);
  };

  const move = (from: Square, to: Square) => {
    const outcome = judgeMove(exercise, state, from, to);
    if (!outcome) return;
    const san = localSan(outcome.san ?? '');
    setSelected(null);
    setState(outcome.state);
    setMessage('');
    sound(soundForMove(outcome.san ?? ''));
    if (outcome.verdict === 'solved') {
      solve();
      return;
    }
    if (outcome.verdict === 'wrong') {
      const isUnsafe = forbiddenSquares(exercise, state.fen).has(to);
      if (exercise.k !== 'tour') miss(formatText(ui.wrong, { move: san }), state, san);
      else miss(isUnsafe ? formatText(ui.tourUnsafe, { square: to }) : ui.tourLong, startExercise(exercise), san);
      return;
    }
    // L'aiuto completo vale per una mossa sola, tranne quando l'esercizio è guidato.
    setHint(startHint);
    const { reply } = outcome;
    if (!reply) return;
    setStatus('waiting');
    timer.current = window.setTimeout(() => {
      setState(reply.state);
      setStatus('play');
      setMessage(ui.goOn);
      sound(soundForMove(reply.san));
    }, REPLY_DELAY_MS);
  };

  const tap = (square: Square) => {
    if (exercise.k !== 'tap') return;
    const outcome = judgeTap(exercise, state, square);
    if (!outcome) return;
    if (outcome.verdict === 'wrong') {
      setIsClean(false);
      setMessage(`${formatText(ui.wrongTap, { square })}${isTest ? ` ${ui.solutionSquares}` : ''}`);
      if (isTest) setStatus('failed');
      return;
    }
    setState(outcome.state);
    setMessage('');
    if (outcome.verdict === 'solved') solve();
    else sound('move');
  };

  const chooseSquare = (square: Square) => {
    if (status !== 'play') return;
    if (exercise.k === 'tap') tap(square);
    else if (active && targets.has(square)) move(active, square);
    else if (!isTour) setSelected(position.get(square)?.color === color && square !== selected ? square : null);
  };

  const chooseAnswer = (index: number) => {
    if (exercise.k !== 'quiz' || status !== 'play') return;
    setAnswer(index);
    if (index === exercise.ok) {
      solve();
      return;
    }
    setIsClean(false);
    setStatus('failed');
    setMessage(formatText(ui.wrongAnswer, { answer: texts.options[exercise.options[exercise.ok]] }));
  };

  const askHint = () => {
    // Case da trovare e percorsi mostrano subito dove andare, dopo il consiglio a parole.
    const next = hint === 1 && !(exercise.k === 'line' || exercise.k === 'any') ? FULL_HINT : hint + 1;
    setHint(next);
    if (next >= FULL_HINT) setIsClean(false);
  };

  const retry = () => {
    whyRequest.current?.abort();
    if (mistake) setState(mistake.before);
    setMistake(null);
    setIsChecking(false);
    setMessage('');
    setStatus('play');
  };

  const askWhy = async () => {
    if (!mistake) return;
    const { fen } = state;
    const values = { move: mistake.san };
    if (position.isGameOver()) {
      setMessage(formatText(ui.replyNone, values));
      setMistake({ ...mistake, san: '' });
      return;
    }
    const request = new AbortController();
    whyRequest.current = request;
    setIsChecking(true);
    try {
      const { best, mate } = await askStockfish(fen, WHY_DEPTH, request.signal);
      if (request.signal.aborted) return;
      const reply = applyUciMove(fen, best);
      const isMated = mate !== null && Math.sign(mate) === (color === 'w' ? -1 : 1);
      const template = isMated ? ui.replyMate : reply.move.captured ? ui.replyTakes : ui.replyMissed;
      setState({ ...state, fen: reply.fen, lastMove: { from: reply.move.from, to: reply.move.to } });
      setMessage(formatText(template, {
        ...values, reply: localSan(reply.move.san), piece: reply.move.captured ? texts.pieces[reply.move.captured] : '',
      }));
      setMistake({ ...mistake, san: '' });
      sound(soundForMove(reply.move.san));
    } catch (error) {
      if (request.signal.aborted) return;
      console.warn('Spiegazione non disponibile:', error);
      setMessage(ui.whyFailed);
    } finally {
      if (!request.signal.aborted) setIsChecking(false);
    }
  };

  const hintText = hint === 0 ? '' : [
    hint === 1 || (hint >= FULL_HINT && !expected && exercise.k === 'quiz') ? topicHint : '',
    hint === 2 ? ui.hintPiece : '',
    hint >= FULL_HINT ? (exercise.k === 'tap' ? ui.hintSquare : exercise.k === 'quiz' ? '' : `${ui.hintPiece} ${ui.hintMove}`) : '',
  ].filter(Boolean).join(' ');
  const canHint = !isTest && status === 'play' && hint < (exercise.k === 'quiz' ? 1 : FULL_HINT);

  let counter = '';
  if (exercise.k === 'tour') counter = formatText(ui.movesUsed, { n: state.step, max: exercise.max });
  else if (exercise.k === 'tap') counter = formatText(ui.found, { n: state.reached.length, total: exercise.ok.split(' ').length });

  return (
    <div className="lesson-stage">
      <LessonCoach
        headingRef={heading}
        text={askText(exercise, texts, state.step)}
        mood={status === 'solved' ? 'right' : status === 'wrong' || status === 'failed' ? 'wrong' : 'play'}
      />

      <div className="lesson-board">
        <PuzzleBoard
          position={position}
          playable={isMoving && status === 'play' ? color : null}
          selected={status === 'play' ? active : null}
          targets={targets}
          lastMove={state.lastMove}
          onSquare={chooseSquare}
          isFlipped={color === 'b' && isMoving}
          marks={marks}
          hasCoordinates
          isTapping={exercise.k === 'tap' && status === 'play'}
        />
      </div>

      <div className="lesson-panel">
        {counter && <p className="text-base font-semibold text-[var(--bv-muted)]">{counter}</p>}

        {exercise.k === 'quiz' && (
          <div className="grid gap-2">
            {exercise.options.map((option, index) => (
              <button
                key={option}
                type="button"
                disabled={status !== 'play'}
                onClick={() => chooseAnswer(index)}
                className={`bv-button-ghost justify-start ${isOver && index === exercise.ok ? 'lesson-option-right' : ''} ${isOver && index === answer && index !== exercise.ok ? 'lesson-option-wrong' : ''}`}
              >
                {texts.options[option]}
              </button>
            ))}
          </div>
        )}

        <div ref={feedback} role="status" className={`lesson-feedback is-${status}`}>
          {message && <p className="font-bold">{message}</p>}
          {isOver && explainExercise(exercise, texts, language).map((line) => <p key={line}>{line}</p>)}
          {!message && hintText && <p>{hintText}</p>}
          {message && status === 'play' && hintText && <p>{hintText}</p>}
        </div>

        <div className="lesson-actions">
          {canHint && (
            <button type="button" onClick={askHint} className="bv-button-ghost">
              <Lightbulb aria-hidden="true" className="h-5 w-5" />
              {ui.hint}
            </button>
          )}
          {status === 'wrong' && !isTour && mistake?.san && (
            <button type="button" onClick={() => void askWhy()} disabled={isChecking} className="bv-button-ghost">
              {isChecking ? ui.thinking : ui.whyNot}
            </button>
          )}
          {status === 'wrong' && (
            <button type="button" onClick={retry} className="bv-button-primary">{ui.retry}</button>
          )}
          {isOver && (
            <button ref={nextButton} type="button" onClick={() => onDone(isClean && status === 'solved')} className="bv-button-primary">
              {ui.next}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
