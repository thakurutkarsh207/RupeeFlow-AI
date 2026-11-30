import { Schema, model } from "mongoose";

const memberSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    displayName: { type: String, required: true, trim: true, maxlength: 80 },
    email: { type: String, required: true, lowercase: true, trim: true, maxlength: 254 },
  },
  { _id: false },
);

const shareSchema = new Schema(
  {
    memberId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    amountMinor: { type: Number, required: true, min: 0, validate: Number.isSafeInteger },
  },
  { _id: false },
);

const expenseSchema = new Schema(
  {
    createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
    description: { type: String, required: true, trim: true, maxlength: 120 },
    category: { type: String, required: true, enum: ["Rent", "Electricity", "Wi-Fi", "Groceries", "Food", "Other"] },
    amountMinor: { type: Number, required: true, min: 1, validate: Number.isSafeInteger },
    paidByMemberId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    splitMethod: { type: String, required: true, enum: ["equal", "custom"] },
    shares: { type: [shareSchema], required: true, validate: (shares: unknown[]) => shares.length >= 1 && shares.length <= 20 },
    occurredAt: { type: Date, required: true },
  },
  { timestamps: true },
);

const settlementSchema = new Schema(
  {
    fromMemberId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    toMemberId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    amountMinor: { type: Number, required: true, min: 1, validate: Number.isSafeInteger },
    settledAt: { type: Date, required: true, default: Date.now },
    recordedBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: true },
);

const studentExpenseGroupSchema = new Schema(
  {
    owner: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 80 },
    members: { type: [memberSchema], required: true, validate: (members: unknown[]) => members.length >= 1 && members.length <= 20 },
    expenses: { type: [expenseSchema], default: [], validate: (expenses: unknown[]) => expenses.length <= 1000 },
    settlements: { type: [settlementSchema], default: [], validate: (settlements: unknown[]) => settlements.length <= 1000 },
  },
  { timestamps: true, optimisticConcurrency: true },
);

studentExpenseGroupSchema.index({ "members.userId": 1 });

export const StudentExpenseGroup = model("StudentExpenseGroup", studentExpenseGroupSchema);
