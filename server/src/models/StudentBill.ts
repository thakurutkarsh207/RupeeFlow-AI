import { Schema, model } from "mongoose";

const studentBillSchema = new Schema(
  {
    owner: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    title: { type: String, required: true, trim: true, maxlength: 100 },
    category: { type: String, required: true, trim: true, maxlength: 48 },
    amountMinor: { type: Number, required: true, min: 1, validate: Number.isSafeInteger },
    paidMinor: { type: Number, required: true, min: 0, validate: Number.isSafeInteger, default: 0 },
    dueDate: { type: Date, required: true },
    recurrence: { type: String, enum: ["none", "monthly"], default: "none" },
    notes: { type: String, trim: true, maxlength: 300, default: "" },
  },
  { timestamps: true },
);

studentBillSchema.index({ owner: 1, dueDate: 1 });

export const StudentBill = model("StudentBill", studentBillSchema);
