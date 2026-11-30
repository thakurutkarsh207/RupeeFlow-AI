import mongoose from "mongoose";
import { HttpError } from "../middleware/errors.js";
import { StudentBill } from "../models/StudentBill.js";
import { StudentProfile } from "../models/StudentProfile.js";
import { StudentSavingsGoal } from "../models/StudentSavingsGoal.js";
import { Transaction } from "../models/Transaction.js";

export const studentExpenseCategories = [
  "College Fees", "Semester Fees", "Examination Fees", "Books", "Stationery", "Printing and Photocopy",
  "Laboratory Fees", "Certifications", "Online Courses", "Project Expenses", "College Events",
  "Hostel Rent", "Room Rent", "Electricity Bill", "Water Bill", "Wi-Fi", "Laundry", "Mess Charges",
  "Maintenance", "Security Deposit", "Breakfast", "Lunch", "Dinner", "Snacks", "Tea and Coffee",
  "Groceries", "Online Food Orders", "Canteen Expenses", "Transportation", "Personal", "Entertainment",
] as const;

export const studentIncomeCategories = ["Parents Allowance", "Part-time Job", "Scholarship", "Other Income"] as const;
export const planCategories = ["Hostel & PG", "Food", "Transportation", "College expenses", "Personal", "Emergency savings", "Entertainment", "Buffer"] as const;

const categoryGroups: Record<string, string[]> = {
  "Hostel & PG": ["Hostel Rent", "Room Rent", "Electricity Bill", "Water Bill", "Wi-Fi", "Laundry", "Mess Charges", "Maintenance", "Security Deposit"],
  Food: ["Breakfast", "Lunch", "Dinner", "Snacks", "Tea and Coffee", "Groceries", "Online Food Orders", "Canteen Expenses"],
  Transportation: ["Transportation"],
  "College expenses": ["College Fees", "Semester Fees", "Examination Fees", "Books", "Stationery", "Printing and Photocopy", "Laboratory Fees", "Certifications", "Online Courses", "Project Expenses", "College Events"],
  Personal: ["Personal"],
  Entertainment: ["Entertainment"],
};

interface StudentProfileRecord {
  _id: unknown;
  studentName: string;
  collegeName: string;
  course: string;
  branch: string;
  academicYear: string;
  semester: string;
  livingArrangement: "Hostel" | "PG" | "Day Scholar";
  monthlyAllowanceMinor: number;
  dailySpendingLimitMinor: number;
  scholarshipInfo?: string;
  emergencyContactName?: string;
  emergencyContactPhone?: string;
  allocationPlan: { category: string; amountMinor: number }[];
}

export function serializeStudentProfile(profile: StudentProfileRecord) {
  return {
    id: String(profile._id),
    studentName: profile.studentName,
    collegeName: profile.collegeName,
    course: profile.course,
    branch: profile.branch,
    academicYear: profile.academicYear,
    semester: profile.semester,
    livingArrangement: profile.livingArrangement,
    monthlyAllowanceMinor: profile.monthlyAllowanceMinor,
    dailySpendingLimitMinor: profile.dailySpendingLimitMinor,
    scholarshipInfo: profile.scholarshipInfo ?? "",
    emergencyContactName: profile.emergencyContactName ?? "",
    emergencyContactPhone: profile.emergencyContactPhone ?? "",
    allocationPlan: profile.allocationPlan.map(({ category, amountMinor }) => ({ category, amountMinor })),
  };
}

interface StudentGoalRecord {
  _id: unknown;
  title: string;
  targetMinor: number;
  savedMinor: number;
  deadline?: Date | null;
  contributions: { amountMinor: number; contributedAt: Date }[];
}

export function serializeStudentGoal(goal: StudentGoalRecord, now = new Date()) {
  const recentContributions = goal.contributions.filter((item) => item.contributedAt.getTime() >= now.getTime() - 90 * 24 * 60 * 60 * 1000);
  const monthlyPace = Math.floor(recentContributions.reduce((sum, item) => sum + item.amountMinor, 0) / 3);
  const remainingMinor = Math.max(0, goal.targetMinor - goal.savedMinor);
  const estimatedCompletionDate = remainingMinor === 0
    ? now
    : monthlyPace > 0
      ? new Date(now.getTime() + Math.ceil(remainingMinor / monthlyPace) * 30 * 24 * 60 * 60 * 1000)
      : null;
  return {
    id: String(goal._id),
    title: goal.title,
    targetMinor: goal.targetMinor,
    savedMinor: goal.savedMinor,
    remainingMinor,
    completionPercent: Math.min(100, Math.round(goal.savedMinor / goal.targetMinor * 100)),
    deadline: goal.deadline ?? null,
    estimatedCompletionDate,
    monthlyPaceMinor: monthlyPace,
  };
}

function sumCategories(categories: { _id: string; amountMinor: number }[], groupName: string) {
  const names = categoryGroups[groupName] ?? [];
  return categories.reduce((sum, item) => sum + (names.includes(item._id) ? item.amountMinor : 0), 0);
}

export function makeRecommendedPlan(allowanceMinor: number, expenses: { _id: string; amountMinor: number }[] = []) {
  const coreCategories = ["Hostel & PG", "Food", "Transportation", "College expenses", "Personal", "Entertainment"];
  const coreWeights = [30, 25, 8, 7, 10, 5];
  const observed = coreCategories.map((category) => sumCategories(expenses, category));
  const observedTotal = observed.reduce((sum, amount) => sum + amount, 0);
  const coreBudget = Math.floor(allowanceMinor * 0.85);
  const savings = Math.floor(allowanceMinor * 0.1);
  const baseWeightTotal = coreWeights.reduce((sum, weight) => sum + weight, 0);
  const shares = coreWeights.map((weight, index) => {
    const baselineShare = weight / baseWeightTotal;
    const actualShare = observedTotal ? observed[index] / observedTotal : baselineShare;
    return observedTotal ? actualShare * 0.8 + baselineShare * 0.2 : baselineShare;
  });
  const amounts = new Map<string, number>();
  let assigned = savings;
  coreCategories.forEach((category, index) => {
    const amount = Math.floor(coreBudget * shares[index]);
    amounts.set(category, amount);
    assigned += amount;
  });
  amounts.set("Emergency savings", savings);
  amounts.set("Buffer", allowanceMinor - assigned);
  return planCategories.map((category) => ({ category, amountMinor: amounts.get(category) ?? 0 }));
}

export async function getStudentDashboard(userId: string, now = new Date()) {
  const profile = await StudentProfile.findOne({ owner: userId }).lean();
  if (!profile) throw new HttpError(404, "Complete your student profile to open Student Mode.");

  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
  const todayStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const weekStart = new Date(todayStart);
  weekStart.setUTCDate(weekStart.getUTCDate() - 6);
  const ownerId = new mongoose.Types.ObjectId(userId);

  const [result] = await Transaction.aggregate([
    { $match: { owner: ownerId, occurredAt: { $gte: start, $lt: end } } },
    {
      $facet: {
        totals: [{ $group: { _id: "$type", amountMinor: { $sum: "$amountMinor" } } }],
        expenses: [
          { $match: { type: "expense" } },
          { $group: { _id: "$category", amountMinor: { $sum: "$amountMinor" } } },
          { $sort: { amountMinor: -1 } },
        ],
        incomeSources: [
          { $match: { type: "income" } },
          { $group: { _id: "$category", amountMinor: { $sum: "$amountMinor" } } },
          { $sort: { amountMinor: -1 } },
        ],
        today: [
          { $match: { type: "expense", occurredAt: { $gte: todayStart } } },
          { $group: { _id: null, amountMinor: { $sum: "$amountMinor" } } },
        ],
        week: [
          { $match: { type: "expense", occurredAt: { $gte: weekStart } } },
          { $group: { _id: null, amountMinor: { $sum: "$amountMinor" } } },
        ],
        recent: [
          { $sort: { occurredAt: -1, _id: -1 } },
          { $limit: 6 },
          { $project: { type: 1, amountMinor: 1, category: 1, description: 1, occurredAt: 1 } },
        ],
      },
    },
  ]);
  const [billData] = await StudentBill.aggregate([
    { $match: { owner: ownerId } },
    {
      $facet: {
        outstanding: [
          { $match: { $expr: { $lt: ["$paidMinor", "$amountMinor"] } } },
          { $group: { _id: "$category", remainingMinor: { $sum: { $subtract: ["$amountMinor", "$paidMinor"] } } } },
        ],
        upcoming: [
          { $match: { $expr: { $lt: ["$paidMinor", "$amountMinor"] } } },
          { $sort: { dueDate: 1 } },
          { $limit: 5 },
          { $project: { title: 1, category: 1, amountMinor: 1, paidMinor: 1, dueDate: 1 } },
        ],
      },
    },
  ]);
  const outstanding = (billData?.outstanding ?? []) as { _id: string; remainingMinor: number }[];
  const upcoming = (billData?.upcoming ?? []) as { _id: unknown; title: string; category: string; amountMinor: number; paidMinor: number; dueDate: Date }[];
  const savingsGoals = await StudentSavingsGoal.find({ owner: ownerId }).sort({ createdAt: -1 }).limit(50).lean();

  const totals = (result?.totals ?? []) as { _id: "income" | "expense"; amountMinor: number }[];
  const expenses = (result?.expenses ?? []) as { _id: string; amountMinor: number }[];
  const income = totals.find((item) => item._id === "income")?.amountMinor ?? 0;
  const spent = totals.find((item) => item._id === "expense")?.amountMinor ?? 0;
  const dailySpent = (result?.today?.[0]?.amountMinor as number | undefined) ?? 0;
  const savedPlan = profile.allocationPlan.map((item) => ({ category: item.category, amountMinor: item.amountMinor }));
  const plan = savedPlan.length ? savedPlan : makeRecommendedPlan(profile.monthlyAllowanceMinor);
  const largestCategory = expenses[0];
  const insight = profile.dailySpendingLimitMinor > 0 && dailySpent > profile.dailySpendingLimitMinor
    ? `You are ${formatRupees(dailySpent - profile.dailySpendingLimitMinor)} over today's spending limit, based on expenses logged today.`
    : largestCategory
      ? `${largestCategory._id} is your highest logged expense category this month at ${formatRupees(largestCategory.amountMinor)}.`
      : "Add your pocket-money and expenses to get insights based on your own spending.";

  return {
    profile: serializeStudentProfile(profile),
    period: { start, end },
    totals: {
      monthlyAllowanceMinor: profile.monthlyAllowanceMinor,
      incomeMinor: income,
      expenseMinor: spent,
      availablePocketMoneyMinor: income - spent,
      allowanceUsedPercent: profile.monthlyAllowanceMinor ? Math.round(spent / profile.monthlyAllowanceMinor * 100) : 0,
      dailySpentMinor: dailySpent,
      weeklySpentMinor: (result?.week?.[0]?.amountMinor as number | undefined) ?? 0,
      dailyLimitMinor: profile.dailySpendingLimitMinor,
      dailyLimitRemainingMinor: profile.dailySpendingLimitMinor - dailySpent,
      foodExpenseMinor: sumCategories(expenses, "Food"),
      collegeExpenseMinor: sumCategories(expenses, "College expenses"),
      hostelExpenseMinor: sumCategories(expenses, "Hostel & PG"),
      pendingCollegeFeesMinor: outstanding.reduce((sum, bill) => sum + (categoryGroups["College expenses"].includes(bill._id) ? bill.remainingMinor : 0), 0),
      pendingHostelBillsMinor: outstanding.reduce((sum, bill) => sum + (categoryGroups["Hostel & PG"].includes(bill._id) ? bill.remainingMinor : 0), 0),
    },
    categories: expenses.map((item) => ({ name: item._id, amountMinor: item.amountMinor })),
    incomeSources: (result?.incomeSources ?? []).map((item: { _id: string; amountMinor: number }) => ({ name: item._id, amountMinor: item.amountMinor })),
    plan,
    recommendedPlan: makeRecommendedPlan(profile.monthlyAllowanceMinor, expenses),
    insight,
    upcomingPayments: upcoming.map((bill) => ({
      id: String(bill._id),
      title: bill.title,
      category: bill.category,
      remainingMinor: bill.amountMinor - bill.paidMinor,
      dueDate: bill.dueDate,
    })),
    savingsGoals: savingsGoals.map((goal) => serializeStudentGoal(goal, now)),
    recent: (result?.recent ?? []).map((item: { _id: unknown; type: string; amountMinor: number; category: string; description: string; occurredAt: Date }) => ({
      id: String(item._id), type: item.type, amountMinor: item.amountMinor, category: item.category,
      description: item.description, occurredAt: item.occurredAt,
    })),
  };
}

function formatRupees(amountMinor: number) {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(amountMinor / 100);
}

export async function answerStudentQuestion(userId: string, question: string) {
  const dashboard = await getStudentDashboard(userId);
  const normalized = question.toLowerCase();
  const amountMatch = question.match(/₹\s*([\d,]+(?:\.\d{1,2})?)|([\d,]+(?:\.\d{1,2})?)\s*(?:rupees|rs\b)/i);
  const parsedAmount = amountMatch ? Math.round(Number((amountMatch[1] ?? amountMatch[2]).replace(/,/g, "")) * 100) : NaN;
  const requestedMinor = Number.isSafeInteger(parsedAmount) ? parsedAmount : null;

  if (normalized.includes("food") || normalized.includes("meal")) {
    return { answer: `You have logged ${formatRupees(dashboard.totals.foodExpenseMinor)} in food and daily meals this month. This total comes from your student expense records.` };
  }
  if (normalized.includes("daily") || normalized.includes("per day")) {
    const remaining = dashboard.totals.dailyLimitRemainingMinor;
    return { answer: dashboard.totals.dailyLimitMinor
      ? `Today's logged spending is ${formatRupees(dashboard.totals.dailySpentMinor)} against your ${formatRupees(dashboard.totals.dailyLimitMinor)} daily limit. ${remaining >= 0 ? `${formatRupees(remaining)} remains today.` : `You are ${formatRupees(-remaining)} over the limit.`}`
      : `You have spent ${formatRupees(dashboard.totals.dailySpentMinor)} today. Set a daily limit in your student profile for a daily target.` };
  }
  if ((normalized.includes("afford") || normalized.includes("buy")) && requestedMinor !== null) {
    const canAfford = dashboard.totals.availablePocketMoneyMinor >= requestedMinor;
    return { answer: `Your logged income minus expenses leaves ${formatRupees(dashboard.totals.availablePocketMoneyMinor)}. Based only on recorded transactions, you ${canAfford ? "have enough" : "do not yet have enough"} for ${formatRupees(requestedMinor)}. Upcoming bills not recorded as transactions are not included.` };
  }
  if (normalized.includes("most") || normalized.includes("category") || normalized.includes("where")) {
    const highest = dashboard.categories[0];
    return { answer: highest
      ? `${highest.name} is currently your highest logged expense category this month at ${formatRupees(highest.amountMinor)}.`
      : "There are no expenses recorded this month yet, so I can't identify a highest-spending category." };
  }
  return { answer: `This month you have logged ${formatRupees(dashboard.totals.incomeMinor)} in income and ${formatRupees(dashboard.totals.expenseMinor)} in expenses. Your recorded pocket-money balance is ${formatRupees(dashboard.totals.availablePocketMoneyMinor)}. This is calculated from your transactions; unrecorded cash and upcoming bills are not included.` };
}
