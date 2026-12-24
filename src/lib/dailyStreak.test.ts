import { expect, it } from "vitest";
import { getDailyStreak } from "./dailyStreak";

it("conta i giorni di fila, anche a cavallo del mese", () => {
  expect(getDailyStreak([], "2026-12-24")).toBe(0);
  expect(getDailyStreak(["2026-12-24"], "2026-12-24")).toBe(1);
  expect(getDailyStreak(["2026-02-27", "2026-02-28", "2026-03-01"], "2026-03-01")).toBe(3);
});

it("tiene la serie di ieri finché oggi non è finito, poi riparte", () => {
  expect(getDailyStreak(["2026-12-22", "2026-12-23"], "2026-12-24")).toBe(2);
  expect(getDailyStreak(["2026-12-21", "2026-12-22"], "2026-12-24")).toBe(0);
  expect(getDailyStreak(["2026-12-20", "2026-12-21", "2026-12-24"], "2026-12-24")).toBe(1);
});
