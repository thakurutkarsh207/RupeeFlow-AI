import { Schema, model } from "mongoose";

const contributionSchema = new Schema(
  {
    amountMinor: { type: Number, required: true, min: 1, validate: Number.isSafeInteger },
    contributedAt: { type: Date, required: true },
  },
  { _id: false },
);

const studentSavingsGoalSchema = new Schema(
  {
    owner: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    title: { type: String, required: true, trim: true, maxlength: 80 },
    targetMinor: { type: Number, required: true, min: 1, validate: Number.isSafeInteger },
    savedMinor: { type: Number, required: true, min: 0, validate: Number.isSafeInteger, default: 0 },
    deadline: { type: Date },
    contributions: { type: [contributionSchema], default: [] },
  },
  { timestamps: true },
);

studentSavingsGoalSchema.index({ owner: 1, deadline: 1 });

export const StudentSavingsGoal = model("StudentSavingsGoal", studentSavingsGoalSchema);
