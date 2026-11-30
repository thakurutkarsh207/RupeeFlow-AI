import { Schema, model } from "mongoose";

const allocationSchema = new Schema(
  {
    category: { type: String, required: true },
    amountMinor: { type: Number, required: true, min: 0, validate: Number.isSafeInteger },
  },
  { _id: false },
);

const studentProfileSchema = new Schema(
  {
    owner: { type: Schema.Types.ObjectId, ref: "User", required: true, unique: true },
    studentName: { type: String, required: true, trim: true, maxlength: 80 },
    collegeName: { type: String, required: true, trim: true, maxlength: 120 },
    course: { type: String, required: true, trim: true, maxlength: 80 },
    branch: { type: String, required: true, trim: true, maxlength: 80 },
    academicYear: { type: String, required: true, trim: true, maxlength: 32 },
    semester: { type: String, required: true, trim: true, maxlength: 32 },
    livingArrangement: { type: String, enum: ["Hostel", "PG", "Day Scholar"], required: true },
    monthlyAllowanceMinor: { type: Number, required: true, min: 1, validate: Number.isSafeInteger },
    dailySpendingLimitMinor: { type: Number, required: true, min: 0, validate: Number.isSafeInteger },
    scholarshipInfo: { type: String, trim: true, maxlength: 300, default: "" },
    emergencyContactName: { type: String, trim: true, maxlength: 80, default: "" },
    emergencyContactPhone: { type: String, trim: true, maxlength: 24, default: "" },
    allocationPlan: { type: [allocationSchema], default: [] },
  },
  { timestamps: true },
);

export const StudentProfile = model("StudentProfile", studentProfileSchema);
