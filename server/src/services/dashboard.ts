import type { PipelineStage } from "mongoose";
import mongoose from "mongoose";
import { Budget } from "../models/Budget.js";
import { StudentExpenseGroup } from "../models/StudentExpenseGroup.js";
import { StudentSavingsGoal } from "../models/StudentSavingsGoal.js";
import { Transaction } from "../models/Transaction.js";
import { calculateGroupBalances } from "./groupSplits.js";

export type DashboardPeriod = "day" | "week" | "month" | "year";

function periodBounds(period: DashboardPeriod, now: Date) {
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  if (period === "week") start.setUTCDate(start.getUTCDate() - ((start.getUTCDay() + 6) % 7));
  if (period === "month") start.setUTCDate(1);
  if (period === "year") {
    start.setUTCMonth(0, 1);
  }
  const end = new Date(start);
  if (period === "day") end.setUTCDate(end.getUTCDate() + 1);
  if (period === "week") end.setUTCDate(end.getUTCDate() + 7);
  if (period === "month") end.setUTCMonth(end.getUTCMonth() + 1);
  if (period === "year") end.setUTCFullYear(end.getUTCFullYear() + 1);

  const previousStart = new Date(start);
  if (period === "day") previousStart.setUTCDate(previousStart.getUTCDate() - 1);
  if (period === "week") previousStart.setUTCDate(previousStart.getUTCDate() - 7);
  if (period === "month") previousStart.setUTCMonth(previousStart.getUTCMonth() - 1);
  if (period === "year") previousStart.setUTCFullYear(previousStart.getUTCFullYear() - 1);
  return { start, end, previousStart };
}

export async function getDashboard(userId: string, period: DashboardPeriod, now = new Date()) {
  const { start, end, previousStart } = periodBounds(period, now);
  const month = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const nextMonthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
  const ownerId = new mongoose.Types.ObjectId(userId);
  const dateFormat = period === "year" ? "%Y-%m" : "%Y-%m-%d";
  const pipeline: PipelineStage[] = [
    { $match: { owner: new mongoose.Types.ObjectId(userId), occurredAt: { $gte: previousStart, $lt: end } } },
    {
      $facet: {
        current: [
          { $match: { occurredAt: { $gte: start } } },
          { $group: { _id: "$type", total: { $sum: "$amountMinor" } } },
        ],
        previous: [
          { $match: { occurredAt: { $lt: start } } },
          { $group: { _id: "$type", total: { $sum: "$amountMinor" } } },
        ],
        trend: [
          { $match: { occurredAt: { $gte: start } } },
          {
            $group: {
              _id: { $dateToString: { format: dateFormat, date: "$occurredAt", timezone: "UTC" } },
              incomeMinor: { $sum: { $cond: [{ $eq: ["$type", "income"] }, "$amountMinor", 0] } },
              expenseMinor: { $sum: { $cond: [{ $eq: ["$type", "expense"] }, "$amountMinor", 0] } },
            },
          },
          { $sort: { _id: 1 } },
        ],
        categories: [
          { $match: { occurredAt: { $gte: start }, type: "expense" } },
          { $group: { _id: "$category", amountMinor: { $sum: "$amountMinor" } } },
          { $sort: { amountMinor: -1 } },
          { $limit: 8 },
        ],
        recent: [
          { $match: { occurredAt: { $gte: start } } },
          { $sort: { occurredAt: -1, _id: -1 } },
          { $limit: 5 },
          { $project: { type: 1, amountMinor: 1, category: 1, description: 1, paymentMethod: 1, occurredAt: 1, notes: 1 } },
        ],
        transactionCount: [
          { $match: { occurredAt: { $gte: start } } },
          { $count: "value" },
        ],
      },
    },
  ];
  const [result, budgets, monthSpending, savingsGoals, groups] = await Promise.all([
    Transaction.aggregate(pipeline).then(([data]) => data),
    Budget.find({ owner: ownerId, month }).sort({ category: 1 }).lean(),
    Transaction.aggregate([
      { $match: { owner: ownerId, type: "expense", occurredAt: { $gte: monthStart, $lt: nextMonthStart } } },
      { $group: { _id: "$category", spentMinor: { $sum: "$amountMinor" } } },
    ]),
    StudentSavingsGoal.find({ owner: ownerId }).sort({ createdAt: -1 }).limit(50).lean(),
    StudentExpenseGroup.find({ "members.userId": ownerId })
      .select("_id name members expenses settlements")
      .sort({ updatedAt: -1 })
      .limit(50)
      .lean(),
  ]);
  const total = (rows: { _id: string; total: number }[], type: string) => rows.find((row) => row._id === type)?.total ?? 0;
  const currentIncome = total(result?.current ?? [], "income");
  const currentExpense = total(result?.current ?? [], "expense");
  const spentByCategory = new Map((monthSpending as { _id: string; spentMinor: number }[]).map((item) => [item._id, item.spentMinor]));
  const budgetRows = budgets.map((budget) => {
    const spentMinor = spentByCategory.get(budget.category) ?? 0;
    return {
      category: budget.category,
      amountMinor: budget.amountMinor,
      spentMinor,
      remainingMinor: budget.amountMinor - spentMinor,
      utilizationPercent: Math.round(spentMinor / budget.amountMinor * 100),
    };
  });
  const budgetedCategories = new Set(budgets.map((budget) => budget.category));
  const savingsRows = savingsGoals.map((goal) => ({
    id: String(goal._id),
    title: goal.title,
    targetMinor: goal.targetMinor,
    savedMinor: goal.savedMinor,
    remainingMinor: Math.max(0, goal.targetMinor - goal.savedMinor),
    completionPercent: Math.min(100, Math.round(goal.savedMinor / goal.targetMinor * 100)),
    deadline: goal.deadline ?? null,
  }));
  const userIdString = String(ownerId);
  const splitRows = groups.map((group) => {
    const members = group.members.map((member) => ({
      userId: String(member.userId),
      displayName: member.displayName,
    }));
    const balances = calculateGroupBalances(
      members,
      group.expenses.map((expense) => ({
        amountMinor: expense.amountMinor,
        paidByMemberId: String(expense.paidByMemberId),
        shares: expense.shares.map((share) => ({
          memberId: String(share.memberId),
          amountMinor: share.amountMinor,
        })),
      })),
      group.settlements.map((settlement) => ({
        fromMemberId: String(settlement.fromMemberId),
        toMemberId: String(settlement.toMemberId),
        amountMinor: settlement.amountMinor,
      })),
    );
    return {
      id: String(group._id),
      name: group.name,
      memberCount: members.length,
      balanceMinor: balances.find((item) => item.memberId === userIdString)?.balanceMinor ?? 0,
    };
  });
  const splitTotals = splitRows.reduce((totals, group) => {
    if (group.balanceMinor < 0) totals.youOweMinor += -group.balanceMinor;
    else totals.owedToYouMinor += group.balanceMinor;
    return totals;
  }, { youOweMinor: 0, owedToYouMinor: 0 });
  const unbudgetedSpentMinor = [...spentByCategory.entries()]
    .reduce((sum, [category, amount]) => sum + (budgetedCategories.has(category) ? 0 : amount), 0);
  return {
    period,
    totals: {
      incomeMinor: currentIncome,
      expenseMinor: currentExpense,
      netMinor: currentIncome - currentExpense,
      previousIncomeMinor: total(result?.previous ?? [], "income"),
      previousExpenseMinor: total(result?.previous ?? [], "expense"),
    },
    transactionCount: result?.transactionCount?.[0]?.value ?? 0,
    trend: (result?.trend ?? []).map((item: { _id: string; incomeMinor: number; expenseMinor: number }) => ({
      label: period === "year" ? item._id.slice(5) : item._id.slice(5),
      incomeMinor: item.incomeMinor,
      expenseMinor: item.expenseMinor,
    })),
    categories: (result?.categories ?? []).map((item: { _id: string; amountMinor: number }) => ({ name: item._id, amountMinor: item.amountMinor })),
    monthlyOverview: {
      month,
      budgets: {
        budgetMinor: budgets.reduce((sum, item) => sum + item.amountMinor, 0),
        spentMinor: [...spentByCategory.values()].reduce((sum, amount) => sum + amount, 0),
        unbudgetedSpentMinor,
        categories: budgetRows,
      },
      savings: {
        savedMinor: savingsRows.reduce((sum, item) => sum + item.savedMinor, 0),
        targetMinor: savingsRows.reduce((sum, item) => sum + item.targetMinor, 0),
        goals: savingsRows,
      },
      splits: {
        ...splitTotals,
        groups: splitRows,
      },
    },
    recent: (result?.recent ?? []).map((item: { _id: unknown; type: string; amountMinor: number; category: string; description: string; paymentMethod?: string; occurredAt: Date; notes?: string }) => ({
      id: String(item._id), type: item.type, amountMinor: item.amountMinor, category: item.category,
      description: item.description, paymentMethod: item.paymentMethod, occurredAt: item.occurredAt, notes: item.notes,
    })),
  };
}

export function getPeriodBounds(period: DashboardPeriod, now: Date) {
  return periodBounds(period, now);
}
