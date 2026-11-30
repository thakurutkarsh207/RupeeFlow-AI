import { describe, expect, it } from "vitest";
import { calculateBudgetProgress } from "./budgets.js";

describe("monthly budget progress", () => {
  it("reports remaining funds while under the category limit", () => {
    expect(calculateBudgetProgress(10_000, 4_000)).toEqual({
      spentMinor: 4_000,
      remainingMinor: 6_000,
      usedPercent: 40,
      overBudget: false,
    });
  });

  it("marks overspending without capping the percentage", () => {
    expect(calculateBudgetProgress(10_000, 12_500)).toEqual({
      spentMinor: 12_500,
      remainingMinor: -2_500,
      usedPercent: 125,
      overBudget: true,
    });
  });
});
