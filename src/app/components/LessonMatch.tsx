"use client";

import { Chess, type Square } from 'chess.js';
import { Undo2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { rankMoves } from '../../lib/engine';
import { formatText } from '../../lib/formatText';
import { BOT_LEVELS, pickBotMove } from '../../lib/learn/bot';
import type { MatchSetup } from '../../lib/learn/exercise';
import { GOAL_MOVES, materialLead, readMatch } from '../../lib/learn/goal';
import type { CourseTexts } from '../../lib/learn/texts';
import { areSoundsEnabled, playSound, soundForMove } from '../../lib/sounds';
import { parseUciMove } from '../../lib/stockfish';
import LessonCoach from './LessonCoach';
import PieceScene from './PieceScene';
import PuzzleBoard from './PuzzleBoard';

const BOT_DELAY_MS = 500;
/** Il ritratto dell'avversario, dal livello 1 al 7. */
const LEVEL_PIECES = 'ppnbrqk';
const wait = (duration: number) => new Promise((resolve) => { window.setTimeout(resolve, duration); });

interface LessonMatchProps {
  setup: MatchSetup;
  /** Livello di partenza, da 1 a 7. */
  level: number;
  texts: CourseTexts;
  onWon: () => void;
}

function replay(setup: MatchSetup, moves: string[]): Chess {
  const chess = new Chess(setup.f);
  moves.forEach((move) => chess.move(parseUciMove(move)!));
  return chess;
}

/** Partita breve contro il computer, con l'obiettivo dell'unità. */
export default function LessonMatch({ setup, level: startLevel, texts, onWon }: LessonMatchProps) {
  const { ui } = texts;
  const [level, setLevel] = useState(startLevel);
  const [moves, setMoves] = useState<string[]>([]);
  const [selected, setSelected] = useState<Square | null>(null);
  const [hasFailed, setHasFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  const chess = useMemo(() => replay(setup, moves), [moves, setup]);
  const result = readMatch(chess, setup.me, setup.goal);
  const isMyTurn = result === 'playing' && chess.turn() === setup.me;
  const isBotTurn = result === 'playing' && !isMyTurn;
  const history = chess.history({ verbose: true });
  const last = history.at(-1);
  const played = history.filter((move) => move.color === setup.me).length;
  const targets = new Set<string>(selected && isMyTurn ? chess.moves({ square: selected, verbose: true }).map((move) => move.to) : []);

  const add = (move: string) => {
    const next = [...moves, move];
    const san = replay(setup, next).history().at(-1)!;
    if (areSoundsEnabled()) playSound(soundForMove(san));
    setSelected(null);
    setMoves(next);
  };

  useEffect(() => {
    if (!isBotTurn) return;
    const request = new AbortController();
    setHasFailed(false);
    const bot = BOT_LEVELS[level - 1];
    void Promise.all([rankMoves(chess.fen(), bot.depth, request.signal), wait(BOT_DELAY_MS)])
      .then(([ranked]) => { if (!request.signal.aborted) add(pickBotMove(ranked, bot)); })
      .catch((error) => {
        if (request.signal.aborted) return;
        console.warn('Avversario non disponibile:', error);
        setHasFailed(true);
      });
    return () => request.abort();
    // La mossa dipende solo dalla posizione: `attempt` serve a riprovare dopo un errore.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt, chess, isBotTurn, level]);

  const restart = (nextLevel: number) => {
    setLevel(nextLevel);
    setSelected(null);
    setMoves([]);
  };

  // Si torna a quando toccava a me: due mosse, o una se la partita è finita con la mia.
  const undo = () => {
    setSelected(null);
    setMoves(moves.slice(0, chess.turn() === setup.me ? -2 : -1));
  };

  const chooseSquare = (square: Square) => {
    if (!isMyTurn) return;
    if (selected && targets.has(square)) {
      const move = chess.moves({ square: selected, verbose: true }).find((candidate) => candidate.to === square)!;
      add(`${selected}${square}${move.promotion ? 'q' : ''}`);
      return;
    }
    setSelected(chess.get(square)?.color === setup.me && square !== selected ? square : null);
  };

  const limit = GOAL_MOVES[setup.goal];
  const outcome = result === 'won' ? ui.matchWon
    : result === 'mated' ? ui.matchMated
      : result === 'draw' ? ui.matchDraw
        : result === 'failed' ? ui[`matchFailed_${setup.goal}`] : '';
  const turnText = isBotTurn ? ui.opponentTurn : chess.isCheck() ? ui.inCheck : ui.yourTurn;

  return (
    <div className="lesson-stage">
      <LessonCoach text={ui[`goal_${setup.goal}`]} mood={result === 'won' ? 'right' : outcome ? 'wrong' : 'play'} />

      <div className="lesson-board">
        <PuzzleBoard
          position={chess}
          playable={isMyTurn ? setup.me : null}
          selected={selected}
          targets={targets}
          lastMove={last ? { from: last.from, to: last.to } : null}
          onSquare={chooseSquare}
          isFlipped={setup.me === 'b'}
          hasCoordinates
        />
      </div>

      <div className="lesson-panel">
        <div className="lesson-opponent">
          <PieceScene squares={[{ piece: LEVEL_PIECES[level - 1], tone: 'light' }]} className="h-12 w-12 rounded-md" />
          <p>
            <span className="block font-bold">{formatText(ui.opponent, { n: level })}</span>
            <span className="block text-base text-[var(--bv-muted)]">
              {[
                limit && formatText(ui.matchMoves, { n: played, max: limit }),
                formatText(ui.matchLead, { n: materialLead(chess, setup.me) }),
              ].filter(Boolean).join(' · ')}
            </span>
          </p>
        </div>

        <div role="status" className={`lesson-feedback ${result === 'won' ? 'is-solved' : outcome ? 'is-wrong' : ''}`}>
          <p className="font-bold">{hasFailed ? ui.engineFailed : outcome || turnText}</p>
        </div>

        <div className="lesson-actions">
          {hasFailed && (
            <button type="button" onClick={() => { setHasFailed(false); setAttempt(attempt + 1); }} className="bv-button-primary">{ui.retry}</button>
          )}
          {played > 0 && !isBotTurn && result !== 'won' && (
            <button type="button" onClick={undo} className="bv-button-ghost">
              <Undo2 aria-hidden="true" className="h-5 w-5" />
              {ui.matchUndo}
            </button>
          )}
          {outcome && result !== 'won' && level > 1 && (
            <button type="button" onClick={() => restart(level - 1)} className="bv-button-ghost">{ui.matchEasier}</button>
          )}
          {outcome && result !== 'won' && (
            <button type="button" onClick={() => restart(level)} className="bv-button-primary">{ui.matchAgain}</button>
          )}
          {result === 'won' && (
            <button type="button" onClick={onWon} className="bv-button-primary">{ui.next}</button>
          )}
        </div>
      </div>
    </div>
  );
}
