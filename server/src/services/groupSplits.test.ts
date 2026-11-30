import { describe, expect, it } from "vitest";
import { calculateGroupBalances, splitEqually, validateSettlement } from "./groupSplits.js";

const members = [
  { userId: "a", displayName: "A" },
  { userId: "b", displayName: "B" },
  { userId: "c", displayName: "C" },
];

describe("roommate expense splits", () => {
  it("allocates every paise in an equal split", () => {
    const shares = splitEqually(1001, ["a", "b", "c"]);
    expect(shares).toEqual([
      { memberId: "a", amountMinor: 334 },
      { memberId: "b", amountMinor: 334 },
      { memberId: "c", amountMinor: 333 },
    ]);
    expect(shares.reduce((sum, share) => sum + share.amountMinor, 0)).toBe(1001);
  });

  it("calculates net balances after expenses and settlements", () => {
    const expenses = [{ amountMinor: 3000, paidByMemberId: "a", shares: [
      { memberId: "a", amountMinor: 1000 },
      { memberId: "b", amountMinor: 1000 },
      { memberId: "c", amountMinor: 1000 },
    ] }];
    const balances = calculateGroupBalances(members, expenses, [
      { fromMemberId: "b", toMemberId: "a", amountMinor: 500 },
    ]);
    expect(balances.map(({ balanceMinor }) => balanceMinor)).toEqual([1500, -500, -1000]);
    expect(validateSettlement(balances, "c", "a", 1000)).toBe(true);
    expect(validateSettlement(balances, "c", "a", 1001)).toBe(false);
    expect(validateSettlement(balances, "a", "b", 100)).toBe(false);
  });
});
