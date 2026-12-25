import { describe, expect, it } from "vitest";
import { getTimeCategory, isTimeCategory } from "./timeCategory";

describe("getTimeCategory", () => {
  it("divide le partite come il database", () => {
    const seconds = [30, 299, 300, 86_399, 86_400, 31_536_000];
    expect(seconds.map(getTimeCategory)).toEqual(["quick", "quick", "standard", "standard", "daily", "daily"]);
  });

  it("riconosce solo le tre categorie", () => {
    expect(["quick", "standard", "daily", "altro", undefined].map(isTimeCategory)).toEqual([true, true, true, false, false]);
  });
});
