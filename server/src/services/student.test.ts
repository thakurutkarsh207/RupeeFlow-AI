import { describe, expect, it } from "vitest";
import { makeRecommendedPlan, planCategories } from "./student.js";

describe("student allowance recommendations", () => {
  it("allocates the full allowance using integer minor units", () => {
    const plan = makeRecommendedPlan(1_000_001);
    expect(plan.map((item) => item.category)).toEqual(planCategories);
    expect(plan.reduce((sum, item) => sum + item.amountMinor, 0)).toBe(1_000_001);
    expect(plan.find((item) => item.category === "Emergency savings")?.amountMinor).toBe(100_000);
  });

  it("shifts suggested spending toward categories with logged student expenses", () => {
    const allowance = 1_000_000;
    const baseline = makeRecommendedPlan(allowance);
    const adapted = makeRecommendedPlan(allowance, [{ _id: "Breakfast", amountMinor: 500_000 }]);
    const baselineFood = baseline.find((item) => item.category === "Food")!.amountMinor;
    const adaptedFood = adapted.find((item) => item.category === "Food")!.amountMinor;
    expect(adaptedFood).toBeGreaterThan(baselineFood);
    expect(adapted.reduce((sum, item) => sum + item.amountMinor, 0)).toBe(allowance);
  });
});
