import { describe, expect, it } from "vitest";
import { answerFromFinancialContext } from "./assistant.js";

const now = new Date("2026-11-30T12:00:00.000Z");
const context = {
  month: "2026-11",
  incomeMinor: 500_000,
  expenseMinor: 320_000,
  categories: [
    { category: "Food", spentMinor: 80_000 },
    { category: "Online Food Orders", spentMinor: 25_000 },
    { category: "Rent", spentMinor: 150_000 },
    { category: "Travel", spentMinor: 65_000 },
  ],
  budgets: [
    { category: "Food", amountMinor: 90_000, spentMinor: 105_000 },
    { category: "Rent", amountMinor: 180_000, spentMinor: 150_000 },
  ],
};

describe("transaction-grounded finance assistant", () => {
  it("answers category questions from recorded transactions", () => {
    const result = answerFromFinancialContext("How much did I spend on food?", context, now);
    expect(result.period).toBe("2026-11");
    expect(result.answer).toContain("₹1,050");
  });

  it("reports current budget overruns from budget and transaction records", () => {
    const result = answerFromFinancialContext("Which budgets am I over?", context, now);
    expect(result.answer).toContain("Food by ₹150");
  });

  it("compares affordability with recorded income less expenses", () => {
    const result = answerFromFinancialContext("Can I afford ₹2,000?", context, now);
    expect(result.answer).toContain("recorded funds estimate is ₹1,800");
    expect(result.answer).toContain("do not yet have enough");
  });

  it("uses bill and roommate liabilities when evaluating affordability", () => {
    const result = answerFromFinancialContext("Can I afford ₹1,000?", {
      ...context,
      pendingBillsMinor: 50_000,
      splitBalances: { youOweMinor: 40_000, owedToYouMinor: 0, groupCount: 1 },
    }, now);
    expect(result.answer).toContain("recorded funds estimate is ₹900");
    expect(result.answer).toContain("do not yet have enough");
  });

  it("explains savings goal progress and monthly contribution pace", () => {
    const result = answerFromFinancialContext("How is my laptop goal progressing?", {
      ...context,
      goals: [{ title: "Laptop", targetMinor: 100_000, savedMinor: 40_000, deadline: new Date("2026-12-30T12:00:00.000Z") }],
    }, now);
    expect(result.answer).toContain("₹400 saved");
    expect(result.answer).toContain("₹600 remaining");
    expect(result.answer).toContain("Aim for about");
  });

  it("summarizes balances from shared groups without netting the groups together", () => {
    const result = answerFromFinancialContext("What do I owe in roommate splits?", {
      ...context,
      splitBalances: { youOweMinor: 15_000, owedToYouMinor: 20_000, groupCount: 2 },
    }, now);
    expect(result.answer).toContain("you owe ₹150");
    expect(result.answer).toContain("others owe you ₹200");
    expect(result.answer).toContain("kept separate");
  });

  it("checks a monthly saving target against cash flow after obligations", () => {
    const result = answerFromFinancialContext("Can I save ₹1,000 monthly?", {
      ...context,
      pendingBillsMinor: 20_000,
      splitBalances: { youOweMinor: 10_000, owedToYouMinor: 0, groupCount: 1 },
    }, now);
    expect(result.answer).toContain("Saving ₹1,000 each month");
    expect(result.answer).toContain("That target fits the current records");
  });

  it("makes no unsupported category claims when records are empty", () => {
    const result = answerFromFinancialContext("Which category did I spend the most on?", {
      month: "2026-11", incomeMinor: 0, expenseMinor: 0, categories: [], budgets: [],
    }, now);
    expect(result.answer).toContain("No expenses are recorded");
  });
});
