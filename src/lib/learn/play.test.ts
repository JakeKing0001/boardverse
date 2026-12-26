import { Chess } from 'chess.js';
import { describe, expect, it } from 'vitest';
import italian from '../../data/learn/it.json';
import { BOT_LEVELS, pickBotMove } from './bot';
import { getUnit, lessonKind, UNITS } from './course';
import {
  expectedMove, judgeMove, judgeTap, solverColor, startExercise,
  type LineExercise, type TapExercise, type TourExercise,
} from './exercise';
import { materialLead, readMatch } from './goal';
import { askText, explainExercise, unitTitle } from './texts';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

describe('esercizi', () => {
  // Il Nero muove il re, poi il Bianco dà matto in due modi.
  const mate: LineExercise = { k: 'line', f: '7k/5ppp/8/8/8/8/Q7/3R2K1 b - - 0 1', m: 'h8g8 d1d8', why: [['mate', 'r', 'd8']] };

  it('comincia dopo la mossa dell’avversario', () => {
    const state = startExercise(mate);
    expect(solverColor(mate)).toBe('w');
    expect(state.lastMove).toEqual({ from: 'h8', to: 'g8' });
    expect(expectedMove(mate, state)).toBe('d1d8');
  });

  it('accetta anche un matto diverso da quello previsto', () => {
    const state = startExercise(mate);
    expect(judgeMove(mate, state, 'd1', 'd8')?.verdict).toBe('solved');
    expect(judgeMove(mate, state, 'a2', 'a8')?.verdict).toBe('solved');
    expect(judgeMove(mate, state, 'd1', 'd7')).toMatchObject({ verdict: 'wrong', san: 'Rd7' });
    expect(judgeMove(mate, state, 'd1', 'e2')).toBeNull();
  });

  it('nelle linee lunghe risponde l’avversario', () => {
    const line: LineExercise = { k: 'line', f: START, m: 'e2e4 e7e5 g1f3 b8c6' };
    const outcome = judgeMove(line, startExercise(line), 'e7', 'e5')!;
    expect(outcome).toMatchObject({ verdict: 'right', reply: { san: 'Nf3' } });
    expect(expectedMove(line, outcome.reply!.state)).toBe('b8c6');
    expect(judgeMove(line, outcome.reply!.state, 'b8', 'c6')?.verdict).toBe('solved');
  });

  it('nei percorsi conta le mosse e le case attaccate', () => {
    const tour: TourExercise = { k: 'tour', ask: 'reach', f: '8/8/8/8/8/8/8/R7 w - - 0 1', goals: 'h8', max: 2 };
    const first = judgeMove(tour, startExercise(tour), 'a1', 'a8')!;
    expect(first.verdict).toBe('right');
    expect(judgeMove(tour, first.state, 'a8', 'h8')?.verdict).toBe('solved');
    expect(judgeMove(tour, first.state, 'a8', 'g8')?.verdict).toBe('wrong');

    const guarded: TourExercise = { ...tour, f: '8/8/8/8/8/8/1b6/R7 w - - 0 1', goals: 'a8', max: 3, avoid: true };
    expect(judgeMove(guarded, startExercise(guarded), 'a1', 'c1')?.verdict).toBe('wrong');
  });

  it('nelle case da trovare la stessa casa conta una volta', () => {
    const tap: TapExercise = { k: 'tap', ask: 'attacked', f: START, ok: 'a3 h3' };
    const first = judgeTap(tap, startExercise(tap), 'a3')!;
    expect(first.verdict).toBe('right');
    expect(judgeTap(tap, first.state, 'a3')).toBeNull();
    expect(judgeTap(tap, first.state, 'e5')?.verdict).toBe('wrong');
    expect(judgeTap(tap, first.state, 'h3')?.verdict).toBe('solved');
  });
});

describe('partite di pratica', () => {
  const play = (fen: string, moves: string[]) => {
    const chess = new Chess(fen);
    moves.forEach((move) => chess.move(move));
    return chess;
  };

  it('il matto vince qualsiasi obiettivo, subirlo lo perde', () => {
    const mated = play(START, ['f3', 'e5', 'g4', 'Qh4']);
    expect(readMatch(mated, 'b', 'keep')).toBe('won');
    expect(readMatch(mated, 'w', 'opening')).toBe('mated');
  });

  it('lo stallo è patta', () => {
    expect(readMatch(new Chess('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1'), 'w', 'mate')).toBe('draw');
  });

  it('la promozione vale se la donna non viene catturata', () => {
    const fen = '8/P6k/8/8/8/8/r7/7K w - - 0 1';
    expect(readMatch(play('8/P6k/8/8/8/8/8/7K w - - 0 1', ['a8=Q', 'Kg7']), 'w', 'promote')).toBe('won');
    expect(readMatch(play(fen, ['a8=Q', 'Rxa8']), 'w', 'promote')).toBe('playing');
  });

  it('il vantaggio si conta dopo dieci mosse', () => {
    const shuffle = ['Kg1', 'Kg7', 'Kh1', 'Kh7'];
    const nine = Array.from({ length: 9 }, (_, index) => (index % 2 ? shuffle.slice(2) : shuffle.slice(0, 2))).flat();
    // Le stesse mosse ripetute sono patta: il conto resta aperto finché non succede.
    expect(readMatch(play('8/7k/8/8/8/8/R7/7K w - - 0 1', shuffle), 'w', 'keep')).toBe('playing');
    expect(readMatch(play('8/7k/8/8/8/8/R7/7K w - - 0 1', nine), 'w', 'keep')).toBe('draw');
    const walk = ['Rb2', 'Kg7', 'Rc2', 'Kh7', 'Rd2', 'Kg7', 'Re2', 'Kh7', 'Rf2', 'Kg7', 'Rg2+', 'Kh7', 'Rg3', 'Kh6', 'Rf3', 'Kg6', 'Re3', 'Kh7', 'Rd3', 'Kg7'];
    expect(readMatch(play('8/7k/8/8/8/8/R7/7K w - - 0 1', walk), 'w', 'keep')).toBe('won');
    expect(readMatch(play('8/7k/8/8/8/8/R7/7K w - - 0 1', walk), 'b', 'keep')).not.toBe('won');
  });

  it('conta i punti di vantaggio', () => {
    expect(materialLead(new Chess('4k3/8/8/8/8/8/P7/R3K3 w - - 0 1'), 'w')).toBe(6);
    expect(materialLead(new Chess('4k3/8/8/8/8/8/P7/R3K3 w - - 0 1'), 'b')).toBe(-6);
  });
});

describe('avversario', () => {
  const moves = [{ uci: 'a2a3', score: -300 }, { uci: 'e2e4', score: 40 }, { uci: 'h2h4', score: -80 }];

  it('senza distrazioni gioca la mossa migliore', () => {
    expect(pickBotMove(moves, { depth: 1, noise: 0, careless: 0 })).toBe('e2e4');
  });

  it('ai livelli bassi sbaglia più spesso', () => {
    const errors = BOT_LEVELS.map((level) => {
      let seed = 7;
      const random = () => { seed = (seed * 48_271) % 2_147_483_647; return seed / 2_147_483_647; };
      return Array.from({ length: 4_000 }, () => pickBotMove(moves, level, random)).filter((move) => move !== 'e2e4').length;
    });
    expect(errors).toEqual([...errors].sort((a, b) => b - a));
  });
});

describe('testi', () => {
  it('distingue gli argomenti che tornano', () => {
    const repeated = UNITS.find((unit) => unit.round === 2)!;
    expect(unitTitle(italian, repeated)).toBe(`${italian.topics[repeated.topic as keyof typeof italian.topics][0]} 2`);
    expect(unitTitle(italian, getUnit(1)!)).toBe('Come si muovono i pezzi');
  });

  it('nelle prime unità non c’è la partita', () => {
    expect(lessonKind(4, 5)).toBe('practice');
    expect(lessonKind(5, 5)).toBe('match');
    expect(lessonKind(1, 11)).toBeUndefined();
  });

  it('spiega la forchetta con i nomi dei pezzi', () => {
    const fork: LineExercise = { k: 'line', f: START, m: 'e2e4 e7e5', why: [['fork', 'n', 'c7', 'kr'], ['gain', '5']] };
    const [text, gain] = explainExercise(fork, italian, 'it');
    expect(text).toMatch(/c7.*re e .*torre/);
    expect(gain).toContain('5');
    expect(askText(fork, italian)).toBe(italian.ui.lineBlack);
  });

  it('non lascia segnaposto in nessuna domanda o spiegazione', () => {
    const asked = Object.values(italian.ask).map((_, index) => {
      const ask = Object.keys(italian.ask)[index];
      return askText({ k: 'tap', ask, f: START, ok: 'e4' }, italian);
    });
    expect(asked.filter((text) => /[{}]|undefined/.test(text))).toEqual([]);
  });
});
