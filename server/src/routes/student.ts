import { Router } from "express";
import mongoose from "mongoose";
import { z } from "zod";
import { requireAuth } from "../middleware/auth.js";
import { asyncHandler, HttpError } from "../middleware/errors.js";
import { StudentBill } from "../models/StudentBill.js";
import { StudentProfile } from "../models/StudentProfile.js";
import { StudentSavingsGoal } from "../models/StudentSavingsGoal.js";
import { Transaction } from "../models/Transaction.js";
import {
  answerStudentQuestion, getStudentDashboard, planCategories,
  serializeStudentGoal, serializeStudentProfile, studentExpenseCategories, studentIncomeCategories,
} from "../services/student.js";

export const studentRouter = Router();
studentRouter.use(requireAuth);

const profileSchema = z.object({
  studentName: z.string().trim().min(1).max(80),
  collegeName: z.string().trim().min(1).max(120),
  course: z.string().trim().min(1).max(80),
  branch: z.string().trim().min(1).max(80),
  academicYear: z.string().trim().min(1).max(32),
  semester: z.string().trim().min(1).max(32),
  livingArrangement: z.enum(["Hostel", "PG", "Day Scholar"]),
  monthlyAllowanceMinor: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
  dailySpendingLimitMinor: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER),
  scholarshipInfo: z.string().trim().max(300).optional().default(""),
  emergencyContactName: z.string().trim().max(80).optional().default(""),
  emergencyContactPhone: z.string().trim().max(24).optional().default(""),
});
const planSchema = z.object({
  plan: z.array(z.object({
    category: z.enum(planCategories),
    amountMinor: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER),
  })).length(planCategories.length),
});
const studentTransactionSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("expense"),
    category: z.enum(studentExpenseCategories),
    amountMinor: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
    description: z.string().trim().min(1).max(120),
    occurredAt: z.coerce.date(),
    paymentMethod: z.string().trim().max(32).optional(),
    notes: z.string().trim().max(300).optional(),
  }),
  z.object({
    type: z.literal("income"),
    category: z.enum(studentIncomeCategories),
    amountMinor: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
    description: z.string().trim().min(1).max(120),
    occurredAt: z.coerce.date(),
    paymentMethod: z.string().trim().max(32).optional(),
    notes: z.string().trim().max(300).optional(),
  }),
]);
const billInputSchema = z.object({
  title: z.string().trim().min(1).max(100),
  category: z.enum(studentExpenseCategories),
  amountMinor: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
  paidMinor: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER).default(0),
  dueDate: z.coerce.date(),
  recurrence: z.enum(["none", "monthly"]).default("none"),
  notes: z.string().trim().max(300).optional().default(""),
});
const billUpdateSchema = billInputSchema.partial();
const goalInputSchema = z.object({
  title: z.string().trim().min(1).max(80),
  targetMinor: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
  deadline: z.coerce.date().optional(),
});
const goalUpdateSchema = z.object({
  title: z.string().trim().min(1).max(80).optional(),
  targetMinor: z.number().int().positive().max(Number.MAX_SAFE_INTEGER).optional(),
  deadline: z.coerce.date().nullable().optional(),
}).refine((input) => Object.keys(input).length > 0, "Provide at least one field to update.");
const contributionSchema = z.object({
  amountMinor: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
  contributedAt: z.coerce.date().optional().default(() => new Date()),
});

interface StudentBillRecord {
  _id: unknown;
  title: string;
  category: string;
  amountMinor: number;
  paidMinor: number;
  dueDate: Date;
  recurrence: string;
  notes?: string | null;
}

function serializeBill(bill: StudentBillRecord) {
  return {
    id: String(bill._id),
    title: bill.title,
    category: bill.category,
    amountMinor: bill.amountMinor,
    paidMinor: bill.paidMinor,
    dueDate: bill.dueDate,
    recurrence: bill.recurrence,
    notes: bill.notes ?? "",
    status: bill.paidMinor >= bill.amountMinor ? "paid" : bill.paidMinor > 0 ? "partial" : "pending",
  };
}

studentRouter.get("/profile", asyncHandler(async (request, response) => {
  const profile = await StudentProfile.findOne({ owner: request.userId }).lean();
  response.json({ profile: profile ? serializeStudentProfile(profile) : null });
}));

studentRouter.put("/profile", asyncHandler(async (request, response) => {
  const input = profileSchema.parse(request.body);
  const existing = await StudentProfile.findOne({ owner: request.userId }).select("allocationPlan").lean();
  const currentPlanTotal = existing?.allocationPlan.reduce((sum, item) => sum + item.amountMinor, 0) ?? 0;
  if (currentPlanTotal > input.monthlyAllowanceMinor) {
    throw new HttpError(400, "Lower your saved allowance plan before reducing your monthly allowance.");
  }
  const profile = await StudentProfile.findOneAndUpdate(
    { owner: request.userId },
    { $set: input, $setOnInsert: { owner: request.userId } },
    { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true },
  ).lean();
  if (!profile) throw new HttpError(500, "Could not save your student profile.");
  response.json({ profile: serializeStudentProfile(profile) });
}));

studentRouter.get("/dashboard", asyncHandler(async (request, response) => {
  const dashboard = await getStudentDashboard(request.userId!);
  response.json(dashboard);
}));

studentRouter.patch("/plan", asyncHandler(async (request, response) => {
  const { plan } = planSchema.parse(request.body);
  if (new Set(plan.map((item) => item.category)).size !== planCategories.length) {
    throw new HttpError(400, "Each allowance category must appear exactly once.");
  }
  const profile = await StudentProfile.findOne({ owner: request.userId });
  if (!profile) throw new HttpError(404, "Complete your student profile before setting an allowance plan.");
  const total = plan.reduce((sum, item) => sum + item.amountMinor, 0);
  if (!Number.isSafeInteger(total) || total > profile.monthlyAllowanceMinor) {
    throw new HttpError(400, "Your plan cannot exceed your monthly allowance.");
  }
  profile.set("allocationPlan", plan);
  await profile.save();
  response.json({ plan: profile.allocationPlan.map(({ category, amountMinor }) => ({ category, amountMinor })) });
}));

studentRouter.post("/transactions", asyncHandler(async (request, response) => {
  const input = studentTransactionSchema.parse(request.body);
  const transaction = await Transaction.create({ ...input, owner: request.userId });
  response.status(201).json({
    transaction: {
      id: String(transaction._id),
      type: transaction.type,
      amountMinor: transaction.amountMinor,
      category: transaction.category,
      description: transaction.description,
      occurredAt: transaction.occurredAt,
    },
  });
}));

studentRouter.get("/bills", asyncHandler(async (request, response) => {
  const bills = await StudentBill.find({ owner: request.userId }).sort({ dueDate: 1 }).limit(100);
  response.json({ bills: bills.map(serializeBill) });
}));

studentRouter.post("/bills", asyncHandler(async (request, response) => {
  const input = billInputSchema.parse(request.body);
  if (input.paidMinor > input.amountMinor) throw new HttpError(400, "Paid amount cannot exceed the bill total.");
  const bill = await StudentBill.create({ ...input, owner: request.userId });
  response.status(201).json({ bill: serializeBill(bill) });
}));

studentRouter.patch("/bills/:id", asyncHandler(async (request, response) => {
  if (!mongoose.isValidObjectId(request.params.id)) throw new HttpError(404, "Bill not found.");
  const input = billUpdateSchema.parse(request.body);
  if (!Object.keys(input).length) throw new HttpError(400, "Provide at least one field to update.");
  const existing = await StudentBill.findOne({ _id: request.params.id, owner: request.userId });
  if (!existing) throw new HttpError(404, "Bill not found.");
  const amountMinor = input.amountMinor ?? existing.amountMinor;
  const paidMinor = input.paidMinor ?? existing.paidMinor;
  if (paidMinor > amountMinor) throw new HttpError(400, "Paid amount cannot exceed the bill total.");
  Object.assign(existing, input);
  await existing.save();
  response.json({ bill: serializeBill(existing) });
}));

studentRouter.delete("/bills/:id", asyncHandler(async (request, response) => {
  if (!mongoose.isValidObjectId(request.params.id)) throw new HttpError(404, "Bill not found.");
  const bill = await StudentBill.findOneAndDelete({ _id: request.params.id, owner: request.userId });
  if (!bill) throw new HttpError(404, "Bill not found.");
  response.status(204).end();
}));

studentRouter.get("/goals", asyncHandler(async (request, response) => {
  const goals = await StudentSavingsGoal.find({ owner: request.userId }).sort({ createdAt: -1 }).limit(50);
  response.json({ goals: goals.map((goal) => serializeStudentGoal(goal)) });
}));

studentRouter.post("/goals", asyncHandler(async (request, response) => {
  const input = goalInputSchema.parse(request.body);
  const goal = await StudentSavingsGoal.create({ ...input, owner: request.userId });
  response.status(201).json({ goal: serializeStudentGoal(goal) });
}));

studentRouter.patch("/goals/:id", asyncHandler(async (request, response) => {
  if (!mongoose.isValidObjectId(request.params.id)) throw new HttpError(404, "Savings goal not found.");
  const input = goalUpdateSchema.parse(request.body);
  const filter: Record<string, unknown> = { _id: request.params.id, owner: request.userId };
  if (input.targetMinor !== undefined) filter.$expr = { $lte: ["$savedMinor", input.targetMinor] };
  const goal = await StudentSavingsGoal.findOneAndUpdate(
    filter,
    { $set: input },
    { new: true, runValidators: true },
  );
  if (!goal) {
    const ownedGoal = await StudentSavingsGoal.exists({ _id: request.params.id, owner: request.userId });
    if (!ownedGoal) throw new HttpError(404, "Savings goal not found.");
    throw new HttpError(400, "The target amount cannot be lower than savings already contributed.");
  }
  response.json({ goal: serializeStudentGoal(goal) });
}));

studentRouter.delete("/goals/:id", asyncHandler(async (request, response) => {
  if (!mongoose.isValidObjectId(request.params.id)) throw new HttpError(404, "Savings goal not found.");
  const goal = await StudentSavingsGoal.findOneAndDelete({ _id: request.params.id, owner: request.userId });
  if (!goal) throw new HttpError(404, "Savings goal not found.");
  response.status(204).end();
}));

studentRouter.post("/goals/:id/contributions", asyncHandler(async (request, response) => {
  if (!mongoose.isValidObjectId(request.params.id)) throw new HttpError(404, "Savings goal not found.");
  const input = contributionSchema.parse(request.body);
  const goal = await StudentSavingsGoal.findOneAndUpdate(
    { _id: request.params.id, owner: request.userId, $expr: { $lte: [{ $add: ["$savedMinor", input.amountMinor] }, "$targetMinor"] } },
    { $inc: { savedMinor: input.amountMinor }, $push: { contributions: input } },
    { new: true, runValidators: true },
  );
  if (!goal) {
    const ownedGoal = await StudentSavingsGoal.exists({ _id: request.params.id, owner: request.userId });
    if (!ownedGoal) throw new HttpError(404, "Savings goal not found.");
    throw new HttpError(400, "That contribution would exceed the goal's remaining amount.");
  }
  response.json({ goal: serializeStudentGoal(goal) });
}));

studentRouter.post("/assistant", asyncHandler(async (request, response) => {
  const { question } = z.object({ question: z.string().trim().min(1).max(500) }).parse(request.body);
  response.json(await answerStudentQuestion(request.userId!, question));
}));
