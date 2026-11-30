import { Router } from "express";
import mongoose from "mongoose";
import { z } from "zod";
import { Budget } from "../models/Budget.js";
import { Transaction } from "../models/Transaction.js";
import { requireAuth } from "../middleware/auth.js";
import { asyncHandler, HttpError } from "../middleware/errors.js";
import { calculateBudgetProgress } from "../services/budgets.js";

export const budgetsRouter = Router();
budgetsRouter.use(requireAuth);

const monthSchema = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Choose a valid budget month.");
const createBudgetSchema = z.object({
  category: z.string().trim().min(1).max(48),
  amountMinor: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
  month: monthSchema,
});
const updateBudgetSchema = z.object({
  amountMinor: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
});

function monthBounds(month: string) {
  const [year, monthNumber] = month.split("-").map(Number);
  const start = new Date(Date.UTC(year, monthNumber - 1, 1));
  const end = new Date(Date.UTC(year, monthNumber, 1));
  return { start, end };
}

async function getCategorySpentMinor(ownerId: mongoose.Types.ObjectId, category: string, month: string) {
  const { start, end } = monthBounds(month);
  const [spending] = await Transaction.aggregate([
    { $match: { owner: ownerId, type: "expense", category, occurredAt: { $gte: start, $lt: end } } },
    { $group: { _id: null, spentMinor: { $sum: "$amountMinor" } } },
  ]);
  return spending?.spentMinor ?? 0;
}

function serializeBudget(budget: { _id: unknown; category: string; amountMinor: number }, spentMinor: number) {
  return {
    id: String(budget._id),
    category: budget.category,
    amountMinor: budget.amountMinor,
    ...calculateBudgetProgress(budget.amountMinor, spentMinor),
  };
}

budgetsRouter.get("/", asyncHandler(async (request, response) => {
  const requestedMonth = typeof request.query.month === "string"
    ? request.query.month
    : new Date().toISOString().slice(0, 7);
  const month = monthSchema.parse(requestedMonth);
  const { start, end } = monthBounds(month);
  const ownerId = new mongoose.Types.ObjectId(request.userId);
  const [budgets, spending] = await Promise.all([
    Budget.find({ owner: ownerId, month }).sort({ category: 1 }).lean(),
    Transaction.aggregate([
      { $match: { owner: ownerId, type: "expense", occurredAt: { $gte: start, $lt: end } } },
      { $group: { _id: "$category", spentMinor: { $sum: "$amountMinor" } } },
      { $sort: { _id: 1 } },
    ]),
  ]);
  const spentByCategory = new Map((spending as { _id: string; spentMinor: number }[]).map((item) => [item._id, item.spentMinor]));
  const categorySpending = (spending as { _id: string; spentMinor: number }[]).map((item) => ({
    category: item._id,
    spentMinor: item.spentMinor,
  }));
  const rows = budgets.map((budget) => serializeBudget(budget, spentByCategory.get(budget.category) ?? 0));
  response.json({
    month,
    totals: {
      budgetMinor: rows.reduce((sum, item) => sum + item.amountMinor, 0),
      spentMinor: categorySpending.reduce((sum, item) => sum + item.spentMinor, 0),
      unbudgetedSpentMinor: categorySpending.reduce((sum, item) => sum + (rows.some((row) => row.category === item.category) ? 0 : item.spentMinor), 0),
    },
    budgets: rows,
    categorySpending,
  });
}));

budgetsRouter.post("/", asyncHandler(async (request, response) => {
  const input = createBudgetSchema.parse(request.body);
  const owner = request.userId!;
  const existing = await Budget.exists({ owner, category: input.category, month: input.month });
  if (existing) throw new HttpError(409, "A budget already exists for this category and month.");
  const spentMinor = await getCategorySpentMinor(new mongoose.Types.ObjectId(owner), input.category, input.month);
  let budget;
  try {
    budget = await Budget.create({ ...input, owner });
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === 11000) {
      throw new HttpError(409, "A budget already exists for this category and month.");
    }
    throw error;
  }
  response.status(201).json({ budget: serializeBudget(budget, spentMinor) });
}));

budgetsRouter.patch("/:id", asyncHandler(async (request, response) => {
  if (!mongoose.isValidObjectId(request.params.id)) throw new HttpError(404, "Budget not found.");
  const input = updateBudgetSchema.parse(request.body);
  const budget = await Budget.findOneAndUpdate(
    { _id: request.params.id, owner: request.userId },
    { $set: input },
    { new: true, runValidators: true },
  ).lean();
  if (!budget) throw new HttpError(404, "Budget not found.");
  const spentMinor = await getCategorySpentMinor(new mongoose.Types.ObjectId(request.userId), budget.category, budget.month);
  response.json({ budget: serializeBudget(budget, spentMinor) });
}));

budgetsRouter.delete("/:id", asyncHandler(async (request, response) => {
  if (!mongoose.isValidObjectId(request.params.id)) throw new HttpError(404, "Budget not found.");
  const budget = await Budget.findOneAndDelete({ _id: request.params.id, owner: request.userId });
  if (!budget) throw new HttpError(404, "Budget not found.");
  response.status(204).end();
}));
