import { describe, expect, it } from "vitest";
import { serializeStudentGoal } from "./student.js";

describe("student savings goal progress", () => {
  it("reports remaining savings and estimates completion from recent contributions", () => {
    const now = new Date("2026-11-30T00:00:00.000Z");
    const goal = serializeStudentGoal({
      _id: "goal-id",
      title: "Laptop",
      targetMinor: 100_000,
      savedMinor: 40_000,
      deadline: null,
      contributions: [{ amountMinor: 30_000, contributedAt: new Date("2026-11-01T00:00:00.000Z") }],
    }, now);

    expect(goal.remainingMinor).toBe(60_000);
    expect(goal.completionPercent).toBe(40);
    expect(goal.monthlyPaceMinor).toBe(10_000);
    expect(goal.estimatedCompletionDate?.toISOString()).toBe("2027-05-29T00:00:00.000Z");
  });

  it("does not invent a completion date without contribution history", () => {
    const goal = serializeStudentGoal({
      _id: "goal-id",
      title: "Trip",
      targetMinor: 20_000,
      savedMinor: 0,
      contributions: [],
    });

    expect(goal.estimatedCompletionDate).toBeNull();
  });
});
