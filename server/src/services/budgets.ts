export function calculateBudgetProgress(amountMinor: number, spentMinor: number) {
  return {
    spentMinor,
    remainingMinor: amountMinor - spentMinor,
    usedPercent: Math.round(spentMinor / amountMinor * 100),
    overBudget: spentMinor > amountMinor,
  };
}
