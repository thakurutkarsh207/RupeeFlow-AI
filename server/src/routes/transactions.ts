import { Router } from "express";
import mongoose from "mongoose";
import { z } from "zod";
import { requireAuth } from "../middleware/auth.js";
import { asyncHandler, HttpError } from "../middleware/errors.js";
import { Transaction } from "../models/Transaction.js";

export const transactionsRouter = Router();
transactionsRouter.use(requireAuth);

const transactionInput = z.object({
  type: z.enum(["income", "expense"]),
  amountMinor: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
  category: z.string().trim().min(1).max(48),
  description: z.string().trim().min(1).max(120),
  paymentMethod: z.string().trim().max(32).optional(),
  occurredAt: z.coerce.date(),
  notes: z.string().trim().max(300).optional(),
});

function serialize(item: { _id: unknown; type: string; amountMinor: number; category: string; description: string; paymentMethod?: string | null; occurredAt: Date; notes?: string | null }) {
  return { id: String(item._id), type: item.type, amountMinor: item.amountMinor, category: item.category, description: item.description, paymentMethod: item.paymentMethod, occurredAt: item.occurredAt, notes: item.notes };
}

transactionsRouter.get("/", asyncHandler(async (request, response) => {
  const transactions = await Transaction.find({ owner: request.userId }).sort({ occurredAt: -1, _id: -1 }).limit(500).lean();
  response.json({ transactions: transactions.map(serialize) });
}));

transactionsRouter.post("/", asyncHandler(async (request, response) => {
  const input = transactionInput.parse(request.body);
  const transaction = await Transaction.create({ ...input, owner: request.userId });
  response.status(201).json({ transaction: serialize(transaction) });
}));

transactionsRouter.patch("/:id", asyncHandler(async (request, response) => {
  if (!mongoose.isValidObjectId(request.params.id)) throw new HttpError(404, "Transaction not found.");
  const input = transactionInput.partial().parse(request.body);
  if (Object.keys(input).length === 0) throw new HttpError(400, "Provide at least one field to update.");
  const transaction = await Transaction.findOneAndUpdate(
    { _id: request.params.id, owner: request.userId },
    { $set: input },
    { new: true, runValidators: true },
  );
  if (!transaction) throw new HttpError(404, "Transaction not found.");
  response.json({ transaction: serialize(transaction) });
}));

transactionsRouter.delete("/:id", asyncHandler(async (request, response) => {
  if (!mongoose.isValidObjectId(request.params.id)) throw new HttpError(404, "Transaction not found.");
  const transaction = await Transaction.findOneAndDelete({ _id: request.params.id, owner: request.userId });
  if (!transaction) throw new HttpError(404, "Transaction not found.");
  response.status(204).end();
}));
