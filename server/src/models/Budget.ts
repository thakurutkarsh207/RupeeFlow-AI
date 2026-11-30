import { Schema, model } from "mongoose";

const budgetSchema = new Schema(
  {
    owner: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    category: { type: String, required: true, trim: true, maxlength: 48 },
    month: { type: String, required: true, match: /^\d{4}-(0[1-9]|1[0-2])$/ },
    amountMinor: { type: Number, required: true, min: 1, validate: Number.isSafeInteger },
  },
  { timestamps: true },
);

budgetSchema.index({ owner: 1, month: 1, category: 1 }, { unique: true });

export const Budget = model("Budget", budgetSchema);
