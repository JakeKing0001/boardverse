import { describe, expect, it } from "vitest";
import { STANDARD_START_FEN } from "./chessState";
import {
  getClocks,
  getMoveRows,
  getOnlineOutcome,
  getPgn,
  getPositionOutcome,
  getReviewPositions,
  mergeMoves,
} from "./gameRecord";

const moves = (...list: string[]) => list.map((uci, index) => ({
  id: index + 1,
  ply: index + 1,
  from_sq: uci.slice(0, 2),
  to_sq: uci.slice(2, 4),
  promotion: uci[4] ?? null,
}));
const FOOLS_MATE = moves("f2f3", "e7e5", "g2g4", "d8h4");
const REPETITION = moves("g1f3", "g8f6", "f3g1", "f6g8", "g1f3", "g8f6", "f3g1", "f6g8");

describe("elenco mosse", () => {
  it("raggruppa le mosse per numero", () => {
    expect(getMoveRows(STANDARD_START_FEN, FOOLS_MATE.slice(0, 3))).toEqual([
      { number: 1, white: "f3", black: "e5" },
      { number: 2, white: "g4", black: null },
    ]);
  });

  it("parte dal Nero quando la posizione lo richiede", () => {
    const fen = "4k3/8/8/8/8/8/4P3/4K3 b - - 0 12";
    expect(getMoveRows(fen, moves("e8e7", "e2e4"))).toEqual([
      { number: 12, white: null, black: "Ke7" },
      { number: 13, white: "e4", black: null },
    ]);
  });

  it("scrive promozione, giocatori e risultato nel PGN", () => {
    const pgn = getPgn("8/P6k/8/8/8/8/7K/8 w - - 0 1", moves("a7a8n"), {
      white: "Anna",
      black: "Bruno",
      date: new Date(2026, 11, 24),
      result: "black",
    });
    expect(pgn).toContain('[White "Anna"]');
    expect(pgn).toContain('[Date "2026.12.24"]');
    expect(pgn).toContain('[FEN "8/P6k/8/8/8/8/7K/8 w - - 0 1"]');
    expect(pgn).toContain("1. a8=N");
    expect(pgn).toMatch(/0-1$/);
  });
});

describe("esito", () => {
  it("riconosce matto e triplice ripetizione", () => {
    expect(getPositionOutcome(STANDARD_START_FEN, FOOLS_MATE)).toEqual({ result: "black", reason: "checkmate" });
    expect(getPositionOutcome(STANDARD_START_FEN, REPETITION)).toEqual({ result: "draw", reason: "repetition" });
    expect(getPositionOutcome(STANDARD_START_FEN, REPETITION.slice(0, 7))).toBeNull();
  });

  it("distingue abbandono, accordo e tempo", () => {
    const game = { status: "complete", result: "white" } as const;
    expect(getOnlineOutcome({ ...game, end_reason: "resignation" }, moves("e2e4"))?.reason).toBe("resignation");
    expect(getOnlineOutcome({ ...game, result: "draw", end_reason: "agreement" }, [])?.reason).toBe("agreement");
    expect(getOnlineOutcome(game, moves("e2e4"))?.reason).toBe("timeout");
    expect(getOnlineOutcome({ ...game, result: "black" }, FOOLS_MATE)?.reason).toBe("checkmate");
    expect(getOnlineOutcome({ status: "playing", result: null }, moves("e2e4"))).toBeNull();
  });
});

describe("orologio", () => {
  const at = (seconds: number) => new Date(Date.UTC(2026, 11, 24, 12, 0, seconds)).toISOString();

  it("è fermo prima della prima mossa", () => {
    expect(getClocks(600, [])).toEqual({ white: 600, black: 600, turn: "w", runningSince: null });
  });

  it("scala a ciascuno il tempo delle proprie mosse", () => {
    const timed = moves("e2e4", "e7e5", "g1f3").map((move, index) => ({ ...move, created_at: at([0, 10, 35][index]) }));
    expect(getClocks(600, timed)).toEqual({
      white: 575,
      black: 590,
      turn: "b",
      runningSince: Date.parse(at(35)),
    });
  });

  it("si ferma alla fine della partita", () => {
    const timed = moves("e2e4", "e7e5").map((move, index) => ({ ...move, created_at: at(index * 10) }));
    expect(getClocks(600, timed, at(40))).toEqual({ white: 570, black: 590, turn: "w", runningSince: null });
  });

  it("non scende sotto zero", () => {
    const timed = moves("e2e4", "e7e5").map((move, index) => ({ ...move, created_at: at(index * 50) }));
    expect(getClocks(30, timed).black).toBe(0);
  });
});

describe("rivedere la partita", () => {
  it("dà la posizione iniziale e una dopo ogni mossa", () => {
    const positions = getReviewPositions(STANDARD_START_FEN, FOOLS_MATE);
    expect(positions).toHaveLength(5);
    expect(positions[0]).toEqual({ fen: STANDARD_START_FEN, isCheck: false });
    expect(positions[3]).toMatchObject({ number: 2, color: "w", san: "g4", from: "g2", to: "g4", isCheck: false });
    expect(positions[4]).toMatchObject({ number: 2, color: "b", san: "Qh4#", isCheck: true });
  });

  it("si ferma alla prima mossa non valida", () => {
    expect(getReviewPositions(STANDARD_START_FEN, moves("e2e4", "e2e4", "e7e5"))).toHaveLength(2);
  });
});

describe("mergeMoves", () => {
  it("aggiunge le mosse nuove in ordine e ignora i doppioni", () => {
    const [first, second, third] = FOOLS_MATE;
    const current = [first, second];
    expect(mergeMoves(current, [second])).toBe(current);
    expect(mergeMoves([first, third], [second])).toEqual([first, second, third]);
  });
});
