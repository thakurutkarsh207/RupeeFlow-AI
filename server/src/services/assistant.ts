import mongoose from "mongoose";
import { Budget } from "../models/Budget.js";
import { StudentBill } from "../models/StudentBill.js";
import { StudentExpenseGroup } from "../models/StudentExpenseGroup.js";
import { StudentSavingsGoal } from "../models/StudentSavingsGoal.js";
import { Transaction } from "../models/Transaction.js";
import { calculateGroupBalances } from "./groupSplits.js";

interface ExpenseCategory {
  category: string;
  spentMinor: number;
}

interface BudgetContext {
  category: string;
  amountMinor: number;
  spentMinor: number;
}

interface AssistantContext {
  month: string;
  incomeMinor: number;
  expenseMinor: number;
  categories: ExpenseCategory[];
  budgets: BudgetContext[];
  goals?: { title: string; targetMinor: number; savedMinor: number; deadline: Date | null }[];
  pendingBillsMinor?: number;
  splitBalances?: { youOweMinor: number; owedToYouMinor: number; groupCount: number };
}

function formatRupees(amountMinor: number) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(amountMinor / 100);
}

function selectedMonth(question: string, now: Date) {
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  if (/\b(last|previous) month\b/i.test(question)) start.setUTCMonth(start.getUTCMonth() - 1);
  return start;
}

function parseQuestionAmount(question: string) {
  const match = question.match(/₹\s*([\d,]+(?:\.\d{1,2})?)|([\d,]+(?:\.\d{1,2})?)\s*(?:rupees|rs\b)/i);
  if (!match) return null;
  const amountMinor = Math.round(Number((match[1] ?? match[2]).replace(/,/g, "")) * 100);
  return Number.isSafeInteger(amountMinor) ? amountMinor : null;
}

export function answerFromFinancialContext(question: string, context: AssistantContext, now = new Date()) {
  const normalized = question.toLowerCase();
  const monthDate = new Date(`${context.month}-01T00:00:00.000Z`);
  const monthName = new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric", timeZone: "UTC" }).format(monthDate);
  const mentionedCategories = context.categories.filter((item) => normalized.includes(item.category.toLowerCase()));
  const relatedFoodCategories = /\b(food|meal|meals|canteen)\b/.test(normalized)
    ? context.categories.filter((item) => /food|meal|canteen|grocer|restaurant|dining/i.test(item.category))
    : [];
  const selectedCategories = [...new Map([...mentionedCategories, ...relatedFoodCategories].map((item) => [item.category, item])).values()];
  const expenseQuestion = /\b(spent|spend|expense|expenses|cost)\b/.test(normalized);

  if (/\b(split|roommate|roommates|shared|settle|settlement)\b/.test(normalized)) {
    const splits = context.splitBalances;
    return {
      answer: !splits || splits.groupCount === 0
        ? "You are not in any roommate expense groups yet. Create a group and record shared expenses to track who owes whom."
        : `Across ${splits.groupCount} shared ${splits.groupCount === 1 ? "group" : "groups"}, you owe ${formatRupees(splits.youOweMinor)} and others owe you ${formatRupees(splits.owedToYouMinor)}. These are calculated from each group's recorded expenses and settlements; balances in separate groups are kept separate.`,
      period: context.month,
    };
  }

  if (/\b(save|savings?|saved|goal|goals|saving)\b/.test(normalized)) {
    const goals = context.goals ?? [];
    const matchingGoal = goals.find((goal) => normalized.includes(goal.title.toLowerCase()));
    if (matchingGoal) {
      const remainingMinor = Math.max(0, matchingGoal.targetMinor - matchingGoal.savedMinor);
      if (remainingMinor === 0) {
        return { answer: `You have reached your ${matchingGoal.title} goal: ${formatRupees(matchingGoal.savedMinor)} saved toward ${formatRupees(matchingGoal.targetMinor)}.`, period: context.month };
      }
      const monthlyTarget = matchingGoal.deadline
        ? Math.ceil(remainingMinor / Math.max(1, (matchingGoal.deadline.getTime() - now.getTime()) / (30.4375 * 24 * 60 * 60 * 1000)))
        : null;
      return {
        answer: `${matchingGoal.title}: ${formatRupees(matchingGoal.savedMinor)} saved, with ${formatRupees(remainingMinor)} remaining${matchingGoal.deadline ? ` by ${new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric" }).format(matchingGoal.deadline)}` : ""}${monthlyTarget !== null ? `. Aim for about ${formatRupees(monthlyTarget)} per month to meet the date` : ""}.`,
        period: context.month,
      };
    }
    if (/\b(monthly|each month|per month|every month)\b/.test(normalized)) {
      const requestedMinor = parseQuestionAmount(question);
      if (requestedMinor !== null) {
        const availableMinor = context.incomeMinor - context.expenseMinor
          - (context.pendingBillsMinor ?? 0)
          - (context.splitBalances?.youOweMinor ?? 0);
        return {
          answer: `Your recorded funds after expenses, unpaid bills, and roommate amounts you owe are about ${formatRupees(availableMinor)} for ${monthName}. Saving ${formatRupees(requestedMinor)} each month would leave about ${formatRupees(availableMinor - requestedMinor)} from this month's recorded cash flow. ${availableMinor >= requestedMinor ? "That target fits the current records; review it monthly because income and expenses can change." : "That target is higher than this month's recorded amount; consider lowering it or reviewing your budget first."}`,
          period: context.month,
        };
      }
    }
    if (!goals.length) {
      return { answer: "There are no savings goals recorded yet. Create a goal to set a target and track contributions toward it.", period: context.month };
    }
    const savedMinor = goals.reduce((sum, goal) => sum + goal.savedMinor, 0);
    const targetMinor = goals.reduce((sum, goal) => sum + goal.targetMinor, 0);
    return { answer: `Across ${goals.length} savings ${goals.length === 1 ? "goal" : "goals"}, you have saved ${formatRupees(savedMinor)} of ${formatRupees(targetMinor)}. ${formatRupees(Math.max(0, targetMinor - savedMinor))} remains to reach all current targets.`, period: context.month };
  }

  if (expenseQuestion && selectedCategories.length) {
    const spentMinor = selectedCategories.reduce((sum, item) => sum + item.spentMinor, 0);
    const categoryNames = selectedCategories.map((item) => item.category).join(", ");
    return { answer: `You recorded ${formatRupees(spentMinor)} in ${categoryNames} expenses for ${monthName}.`, period: context.month };
  }

  if (/\b(afford|buy|purchase)\b/.test(normalized)) {
    const amountMinor = parseQuestionAmount(question);
    if (amountMinor === null) {
      return { answer: "Include an amount (for example, ₹5,000) and I can compare it with your recorded income minus expenses.", period: context.month };
    }
    const balanceMinor = context.incomeMinor - context.expenseMinor
      - (context.pendingBillsMinor ?? 0)
      - (context.splitBalances?.youOweMinor ?? 0);
    return {
      answer: `After recorded expenses${context.pendingBillsMinor ? ` and ${formatRupees(context.pendingBillsMinor)} in unpaid student bills` : ""}${context.splitBalances?.youOweMinor ? ` and ${formatRupees(context.splitBalances.youOweMinor)} you owe in roommate groups` : ""}, your recorded funds estimate is ${formatRupees(balanceMinor)} for ${monthName}. Based on this conservative estimate, you ${balanceMinor >= amountMinor ? "have enough" : "do not yet have enough"} for ${formatRupees(amountMinor)}. This uses recorded data only; it may not reflect unrecorded cash or bills already included in your transactions.`,
      period: context.month,
    };
  }

  if (/\b(budgets?|limits?|over.?budget)\b/.test(normalized)) {
    const matchingBudget = context.budgets.find((item) => normalized.includes(item.category.toLowerCase()));
    if (!context.budgets.length) {
      return { answer: `There are no category budgets recorded for ${monthName}. Add a budget to track category limits against your expenses.`, period: context.month };
    }
    if (matchingBudget) {
      const remainingMinor = matchingBudget.amountMinor - matchingBudget.spentMinor;
      return {
        answer: remainingMinor >= 0
          ? `${matchingBudget.category}: ${formatRupees(matchingBudget.spentMinor)} spent of ${formatRupees(matchingBudget.amountMinor)} for ${monthName}; ${formatRupees(remainingMinor)} remains.`
          : `${matchingBudget.category}: you are ${formatRupees(-remainingMinor)} over the ${formatRupees(matchingBudget.amountMinor)} limit for ${monthName}.`,
        period: context.month,
      };
    }
    const overBudget = context.budgets.filter((item) => item.spentMinor > item.amountMinor);
    return {
      answer: overBudget.length
        ? `Over budget for ${monthName}: ${overBudget.map((item) => `${item.category} by ${formatRupees(item.spentMinor - item.amountMinor)}`).join(", ")}.`
        : `You have ${context.budgets.length} category budgets for ${monthName}; none are over their limits based on recorded expenses.`,
      period: context.month,
    };
  }

  if (/\b(daily|per day|each day)\b/.test(normalized)) {
    const daysInMonth = new Date(Date.UTC(monthDate.getUTCFullYear(), monthDate.getUTCMonth() + 1, 0)).getUTCDate();
    const currentMonth = context.month === `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
    const remainingDays = currentMonth ? Math.max(1, daysInMonth - now.getUTCDate() + 1) : daysInMonth;
    const remainingBudgetMinor = context.budgets.reduce((sum, item) => sum + Math.max(0, item.amountMinor - item.spentMinor), 0);
    if (!context.budgets.length) {
      return { answer: `I can’t estimate a daily budget without category limits for ${monthName}. Add budgets to calculate an average from the remaining amounts.`, period: context.month };
    }
    return {
      answer: currentMonth
        ? `Your recorded budgets have ${formatRupees(remainingBudgetMinor)} left across ${remainingDays} days in ${monthName}, or about ${formatRupees(Math.floor(remainingBudgetMinor / remainingDays))} per day. This is an average across budgeted categories, not a cash-balance estimate.`
        : `Your recorded budgets had ${formatRupees(remainingBudgetMinor)} left across ${daysInMonth} days in ${monthName}, or an average of ${formatRupees(Math.floor(remainingBudgetMinor / daysInMonth))} per day. This is based on recorded expenses and is not a cash-balance estimate.`,
      period: context.month,
    };
  }

  if (/\b(most|highest|biggest|top)\b|\bwhich category\b/.test(normalized)) {
    const highest = [...context.categories].sort((a, b) => b.spentMinor - a.spentMinor)[0];
    return {
      answer: highest
        ? `${highest.category} is your highest recorded expense category for ${monthName} at ${formatRupees(highest.spentMinor)}.`
        : `No expenses are recorded for ${monthName} yet.`,
      period: context.month,
    };
  }

  if (/\b(income|earned|received)\b/.test(normalized) && !/\b(balance|left|remaining)\b/.test(normalized)) {
    return { answer: `You recorded ${formatRupees(context.incomeMinor)} in income for ${monthName}.`, period: context.month };
  }

  if (/\b(balance|left|remaining|available|pocket money)\b/.test(normalized)) {
    const balanceMinor = context.incomeMinor - context.expenseMinor;
    return { answer: `Your recorded cash flow balance for ${monthName} is ${formatRupees(balanceMinor)} (${formatRupees(context.incomeMinor)} income minus ${formatRupees(context.expenseMinor)} expenses). This does not reserve money for unpaid bills, savings goals, or roommate balances.`, period: context.month };
  }

  return {
    answer: `For ${monthName}, you recorded ${formatRupees(context.incomeMinor)} in income and ${formatRupees(context.expenseMinor)} in expenses. Your recorded cash flow is ${formatRupees(context.incomeMinor - context.expenseMinor)} before bills and shared balances. Ask about a category, budget, savings goal, roommate split, daily pace, or whether you can afford a specific amount.`,
    period: context.month,
  };
}

export async function answerFinanceQuestion(userId: string, question: string, now = new Date()) {
  const monthDate = selectedMonth(question, now);
  const month = `${monthDate.getUTCFullYear()}-${String(monthDate.getUTCMonth() + 1).padStart(2, "0")}`;
  const start = new Date(Date.UTC(monthDate.getUTCFullYear(), monthDate.getUTCMonth(), 1));
  const end = new Date(Date.UTC(monthDate.getUTCFullYear(), monthDate.getUTCMonth() + 1, 1));
  const ownerId = new mongoose.Types.ObjectId(userId);
  const [result, budgets, goals, bills, groups] = await Promise.all([
    Transaction.aggregate([
      { $match: { owner: ownerId, occurredAt: { $gte: start, $lt: end } } },
      {
        $facet: {
          totals: [{ $group: { _id: "$type", amountMinor: { $sum: "$amountMinor" } } }],
          categories: [
            { $match: { type: "expense" } },
            { $group: { _id: "$category", spentMinor: { $sum: "$amountMinor" } } },
            { $sort: { spentMinor: -1 } },
          ],
        },
      },
    ]),
    Budget.find({ owner: ownerId, month }).lean(),
    StudentSavingsGoal.find({ owner: ownerId }).select("title targetMinor savedMinor deadline").sort({ createdAt: -1 }).limit(50).lean(),
    StudentBill.find({ owner: ownerId, $expr: { $lt: ["$paidMinor", "$amountMinor"] } }).select("amountMinor paidMinor").limit(100).lean(),
    StudentExpenseGroup.find({ "members.userId": ownerId }).select("members expenses settlements").limit(50).lean(),
  ]);
  const totals = (result?.[0]?.totals ?? []) as { _id: "income" | "expense"; amountMinor: number }[];
  const expenses = (result?.[0]?.categories ?? []) as { _id: string; spentMinor: number }[];
  const spentByCategory = new Map(expenses.map((item) => [item._id, item.spentMinor]));
  const splitBalances = groups.reduce((totals, group) => {
    const members = group.members.map((member) => ({ userId: String(member.userId), displayName: member.displayName }));
    const balances = calculateGroupBalances(
      members,
      group.expenses.map((expense) => ({
        amountMinor: expense.amountMinor,
        paidByMemberId: String(expense.paidByMemberId),
        shares: expense.shares.map((share) => ({ memberId: String(share.memberId), amountMinor: share.amountMinor })),
      })),
      group.settlements.map((settlement) => ({
        fromMemberId: String(settlement.fromMemberId),
        toMemberId: String(settlement.toMemberId),
        amountMinor: settlement.amountMinor,
      })),
    );
    const balance = balances.find((item) => item.memberId === String(ownerId))?.balanceMinor ?? 0;
    if (balance < 0) totals.youOweMinor += -balance;
    else totals.owedToYouMinor += balance;
    totals.groupCount += 1;
    return totals;
  }, { youOweMinor: 0, owedToYouMinor: 0, groupCount: 0 });
  const pendingBillsMinor = bills.reduce((sum, bill) => sum + bill.amountMinor - bill.paidMinor, 0);
  return {
    ...answerFromFinancialContext(question, {
      month,
      incomeMinor: totals.find((item) => item._id === "income")?.amountMinor ?? 0,
      expenseMinor: totals.find((item) => item._id === "expense")?.amountMinor ?? 0,
      categories: expenses.map((item) => ({ category: item._id, spentMinor: item.spentMinor })),
      budgets: budgets.map((item) => ({
        category: item.category,
        amountMinor: item.amountMinor,
        spentMinor: spentByCategory.get(item.category) ?? 0,
      })),
      goals: goals.map((goal) => ({
        title: goal.title,
        targetMinor: goal.targetMinor,
        savedMinor: goal.savedMinor,
        deadline: goal.deadline ?? null,
      })),
      pendingBillsMinor,
      splitBalances,
    }, now),
    basis: "recorded-transactions-and-budgets",
  };
}
