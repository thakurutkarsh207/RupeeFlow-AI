import { describe, expect, it } from "vitest";
import { getPeriodBounds } from "./dashboard.js";

describe("dashboard period boundaries", () => {
  const now = new Date("2025-03-19T14:30:00.000Z");

  it("uses UTC calendar boundaries and Monday as the start of the week", () => {
    const week = getPeriodBounds("week", now);
    expect(week.start.toISOString()).toBe("2025-03-17T00:00:00.000Z");
    expect(week.end.toISOString()).toBe("2025-03-24T00:00:00.000Z");
    expect(week.previousStart.toISOString()).toBe("2025-03-10T00:00:00.000Z");
  });

  it("handles year rollover for the prior period", () => {
    const bounds = getPeriodBounds("year", new Date("2025-07-14T08:00:00.000Z"));
    expect(bounds.start.toISOString()).toBe("2025-01-01T00:00:00.000Z");
    expect(bounds.end.toISOString()).toBe("2026-01-01T00:00:00.000Z");
    expect(bounds.previousStart.toISOString()).toBe("2024-01-01T00:00:00.000Z");
  });
});
