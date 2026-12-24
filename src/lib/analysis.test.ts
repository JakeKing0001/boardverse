import { describe, expect, it } from "vitest";
import {
  evaluateFinished,
  flagMoves,
  getPlayedMoves,
  getPositions,
  winChance,
  type Evaluation,
} from "./analysis";
import { STANDARD_START_FEN } from "./chessState";

const moves = (...list: string[]) => list.map((uci) => ({ from_sq: uci.slice(0, 2), to_sq: uci.slice(2, 4), promotion: uci[4] ?? null }));
const FOOLS_MATE = moves("f2f3", "e7e5", "g2g4", "d8h4");
const pawns = (value: number, best: string): Evaluation => ({ pawns: value, mate: null, best });

describe("analisi", () => {
  it("prepara una posizione per ogni mossa, più quella finale", () => {
    const positions = getPositions(STANDARD_START_FEN, FOOLS_MATE);
    expect(positions).toHaveLength(5);
    expect(evaluateFinished(positions[0])).toBeNull();
    expect(evaluateFinished(positions[4])).toEqual({ pawns: null, mate: -1, best: null });
    expect(evaluateFinished("7k/5Q2/6K1/8/8/8/8/8 b - - 0 1")).toEqual({ pawns: 0, mate: null, best: null });
  });

  it("dà la stessa probabilità ai due colori quando la posizione è pari", () => {
    expect(winChance(pawns(0, "e2e4"))).toBe(50);
    expect(winChance(pawns(3, "e2e4")) + winChance(pawns(-3, "e2e4"))).toBeCloseTo(100);
    expect(winChance({ pawns: null, mate: 2, best: null })).toBeGreaterThan(97);
  });

  it("segnala l'errore grave e la mossa migliore, non le mosse giuste", () => {
    const played = getPlayedMoves(STANDARD_START_FEN, FOOLS_MATE);
    const flagged = flagMoves(played, [
      pawns(0.3, "e2e4"),
      pawns(-0.2, "e7e5"),
      pawns(-0.4, "b1c3"),
      { pawns: null, mate: -1, best: "d8h4" },
      { pawns: null, mate: -1, best: null },
    ]);
    expect(flagged).toHaveLength(1);
    expect(flagged[0]).toMatchObject({ number: 2, color: "w", san: "g4", verdict: "blunder", bestSan: "Nc3", bestFrom: "b1", bestTo: "c3" });
  });

  it("giudica il Nero dal suo punto di vista", () => {
    const played = getPlayedMoves(STANDARD_START_FEN, moves("e2e4", "f7f6"));
    const flagged = flagMoves(played, [pawns(0.3, "e2e4"), pawns(0.3, "e7e5"), pawns(1, "d2d4")]);
    expect(flagged).toMatchObject([{ color: "b", san: "f6", verdict: "inaccuracy" }]);
    expect(flagMoves(played, [pawns(0.3, "e2e4"), pawns(0.3, "e7e5"), pawns(-2, "d2d4")])).toEqual([]);
  });

  it("non giudica le mosse senza valutazione", () => {
    const played = getPlayedMoves(STANDARD_START_FEN, FOOLS_MATE);
    expect(flagMoves(played, [null, pawns(3, "e7e5"), null, null, null])).toEqual([]);
  });
});
