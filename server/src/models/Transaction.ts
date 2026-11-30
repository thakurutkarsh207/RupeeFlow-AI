import { Schema, model } from "mongoose";

const transactionSchema = new Schema(
  {
    owner: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    type: { type: String, enum: ["income", "expense"], required: true },
    amountMinor: { type: Number, required: true, min: 1, validate: Number.isSafeInteger },
    category: { type: String, required: true, trim: true, maxlength: 48 },
    description: { type: String, required: true, trim: true, maxlength: 120 },
    paymentMethod: { type: String, trim: true, maxlength: 32 },
    occurredAt: { type: Date, required: true },
    notes: { type: String, trim: true, maxlength: 300 },
  },
  { timestamps: true },
);

transactionSchema.index({ owner: 1, occurredAt: -1 });
transactionSchema.index({ owner: 1, type: 1, occurredAt: -1 });

export const Transaction = model("Transaction", transactionSchema);
