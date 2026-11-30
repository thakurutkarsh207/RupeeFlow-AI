import { Router } from "express";
import mongoose from "mongoose";
import { z } from "zod";
import { requireAuth } from "../middleware/auth.js";
import { asyncHandler, HttpError } from "../middleware/errors.js";
import { StudentExpenseGroup } from "../models/StudentExpenseGroup.js";
import { User } from "../models/User.js";
import { calculateGroupBalances, splitEqually, validateSettlement } from "../services/groupSplits.js";

export const studentGroupsRouter = Router();
studentGroupsRouter.use(requireAuth);

const groupInputSchema = z.object({
  name: z.string().trim().min(1).max(80),
  memberEmails: z.array(z.string().trim().email().max(254)).max(19).default([]),
});

const expenseBaseSchema = z.object({
  description: z.string().trim().min(1).max(120),
  category: z.enum(["Rent", "Electricity", "Wi-Fi", "Groceries", "Food", "Other"]),
  amountMinor: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
  paidByMemberId: z.string().refine(mongoose.isValidObjectId, "Choose a valid group member."),
  occurredAt: z.coerce.date().default(() => new Date()),
});
const expenseInputSchema = z.discriminatedUnion("splitMethod", [
  expenseBaseSchema.extend({
    splitMethod: z.literal("equal"),
    participantIds: z.array(z.string().refine(mongoose.isValidObjectId)).min(1).max(20),
  }),
  expenseBaseSchema.extend({
    splitMethod: z.literal("custom"),
    shares: z.array(z.object({
      memberId: z.string().refine(mongoose.isValidObjectId),
      amountMinor: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
    })).min(1).max(20),
  }),
]);
const settlementInputSchema = z.object({
  fromMemberId: z.string().refine(mongoose.isValidObjectId),
  toMemberId: z.string().refine(mongoose.isValidObjectId),
  amountMinor: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
  settledAt: z.coerce.date().optional().default(() => new Date()),
});

function serializeGroup(group: {
  _id: unknown;
  name: string;
  members: { userId: unknown; displayName: string; email: string }[];
}) {
  return {
    id: String(group._id),
    name: group.name,
    members: group.members.map((member) => ({
      id: String(member.userId),
      displayName: member.displayName,
      email: member.email,
    })),
  };
}

async function findGroup(groupId: string, userId: string) {
  if (!mongoose.isValidObjectId(groupId)) throw new HttpError(404, "Group not found.");
  const group = await StudentExpenseGroup.findOne({
    _id: groupId,
    "members.userId": userId,
  });
  if (!group) throw new HttpError(404, "Group not found.");
  return group;
}

async function saveGroup(group: Awaited<ReturnType<typeof findGroup>>) {
  try {
    await group.save();
  } catch (error) {
    if (error instanceof mongoose.Error.VersionError) {
      throw new HttpError(409, "This group changed at the same time. Refresh and try again.");
    }
    throw error;
  }
}

function assertMembers(memberIds: string[], allowed: Set<string>) {
  if (new Set(memberIds).size !== memberIds.length || memberIds.some((id) => !allowed.has(id))) {
    throw new HttpError(400, "Every selected person must be a unique member of this group.");
  }
}

studentGroupsRouter.get("/", asyncHandler(async (request, response) => {
  const groups = await StudentExpenseGroup.find({ "members.userId": request.userId })
    .select("_id name members")
    .sort({ updatedAt: -1 })
    .limit(50)
    .lean();
  response.json({ groups: groups.map(serializeGroup) });
}));

studentGroupsRouter.post("/", asyncHandler(async (request, response) => {
  const input = groupInputSchema.parse(request.body);
  const user = await User.findById(request.userId).select("name email").lean();
  if (!user) throw new HttpError(401, "Please sign in again.");
  const emails = [...new Set(input.memberEmails.map((email) => email.toLowerCase()))]
    .filter((email) => email !== user.email);
  const roommates = emails.length
    ? await User.find({ email: { $in: emails } }).select("name email").lean()
    : [];
  const foundEmails = new Set(roommates.map((roommate) => roommate.email));
  const missingEmails = emails.filter((email) => !foundEmails.has(email));
  if (missingEmails.length) {
    throw new HttpError(400, `Create RupeeFlow AI accounts for these roommates first: ${missingEmails.join(", ")}.`);
  }
  const members = [
    { userId: user._id, displayName: user.name, email: user.email },
    ...roommates.map((roommate) => ({
      userId: roommate._id,
      displayName: roommate.name,
      email: roommate.email,
    })),
  ];
  const group = await StudentExpenseGroup.create({
    owner: user._id,
    name: input.name,
    members,
  });
  response.status(201).json({ group: serializeGroup(group) });
}));

studentGroupsRouter.get("/:groupId", asyncHandler(async (request, response) => {
  const groupId = typeof request.params.groupId === "string" ? request.params.groupId : "";
  const group = await findGroup(groupId, request.userId!);
  const expenses = [...group.expenses].sort((a, b) => b.occurredAt.getTime() - a.occurredAt.getTime());
  const settlements = [...group.settlements].sort((a, b) => b.settledAt.getTime() - a.settledAt.getTime());
  const members = group.members.map((member) => ({
    userId: String(member.userId),
    displayName: member.displayName,
  }));
  const memberById = new Map(group.members.map((member) => [
    String(member.userId),
    { displayName: member.displayName, email: member.email },
  ]));
  const balances = calculateGroupBalances(
    members,
    expenses.map((expense) => ({
      amountMinor: expense.amountMinor,
      paidByMemberId: String(expense.paidByMemberId),
      shares: expense.shares.map((share) => ({
        memberId: String(share.memberId),
        amountMinor: share.amountMinor,
      })),
    })),
    settlements.map((settlement) => ({
      fromMemberId: String(settlement.fromMemberId),
      toMemberId: String(settlement.toMemberId),
      amountMinor: settlement.amountMinor,
    })),
  );
  response.json({
    group: serializeGroup(group),
    balances,
    expenses: expenses.slice(0, 200).map((expense) => ({
      id: String(expense._id),
      description: expense.description,
      category: expense.category,
      amountMinor: expense.amountMinor,
      splitMethod: expense.splitMethod,
      occurredAt: expense.occurredAt,
      paidByMemberId: String(expense.paidByMemberId),
      paidByName: memberById.get(String(expense.paidByMemberId))?.displayName ?? "Group member",
      shares: expense.shares.map((share) => ({
        memberId: String(share.memberId),
        memberName: memberById.get(String(share.memberId))?.displayName ?? "Group member",
        amountMinor: share.amountMinor,
      })),
    })),
    settlements: settlements.slice(0, 200).map((settlement) => ({
      id: String(settlement._id),
      fromMemberId: String(settlement.fromMemberId),
      fromName: memberById.get(String(settlement.fromMemberId))?.displayName ?? "Group member",
      toMemberId: String(settlement.toMemberId),
      toName: memberById.get(String(settlement.toMemberId))?.displayName ?? "Group member",
      amountMinor: settlement.amountMinor,
      settledAt: settlement.settledAt,
    })),
  });
}));

studentGroupsRouter.post("/:groupId/expenses", asyncHandler(async (request, response) => {
  const input = expenseInputSchema.parse(request.body);
  const groupId = typeof request.params.groupId === "string" ? request.params.groupId : "";
  const group = await findGroup(groupId, request.userId!);
  const allowedMembers = new Set(group.members.map((member) => String(member.userId)));
  if (!allowedMembers.has(input.paidByMemberId)) {
    throw new HttpError(400, "The payer must be a member of this group.");
  }

  const shares = input.splitMethod === "equal"
    ? (() => {
      assertMembers(input.participantIds, allowedMembers);
      return splitEqually(input.amountMinor, input.participantIds);
    })()
    : input.shares;
  if (input.splitMethod === "custom") {
    assertMembers(input.shares.map((share) => share.memberId), allowedMembers);
    const total = input.shares.reduce((sum, share) => sum + share.amountMinor, 0);
    if (!Number.isSafeInteger(total) || total !== input.amountMinor) {
      throw new HttpError(400, "Custom shares must add up exactly to the expense total.");
    }
  }

  if (group.expenses.length >= 1000) throw new HttpError(409, "This group has reached its shared-expense limit.");
  group.expenses.push({
    createdBy: request.userId,
    description: input.description,
    category: input.category,
    amountMinor: input.amountMinor,
    paidByMemberId: input.paidByMemberId,
    splitMethod: input.splitMethod,
    shares,
    occurredAt: input.occurredAt,
  });
  await saveGroup(group);
  const expense = group.expenses[group.expenses.length - 1];
  response.status(201).json({ expense: { id: String(expense._id) } });
}));

studentGroupsRouter.post("/:groupId/settlements", asyncHandler(async (request, response) => {
  const input = settlementInputSchema.parse(request.body);
  const groupId = typeof request.params.groupId === "string" ? request.params.groupId : "";
  const group = await findGroup(groupId, request.userId!);
  const members = group.members.map((member) => ({
    userId: String(member.userId),
    displayName: member.displayName,
  }));
  const allowedMembers = new Set(members.map((member) => member.userId));
  assertMembers([input.fromMemberId, input.toMemberId], allowedMembers);
  const balances = calculateGroupBalances(
    members,
    group.expenses.map((expense) => ({
      amountMinor: expense.amountMinor,
      paidByMemberId: String(expense.paidByMemberId),
      shares: expense.shares.map((share) => ({
        memberId: String(share.memberId),
        amountMinor: share.amountMinor,
      })),
    })),
    group.settlements.map((settlement) => ({
      fromMemberId: String(settlement.fromMemberId),
      toMemberId: String(settlement.toMemberId),
      amountMinor: settlement.amountMinor,
    })),
  );
  if (!validateSettlement(balances, input.fromMemberId, input.toMemberId, input.amountMinor)) {
    throw new HttpError(400, "Settlement must be between a member who owes and one who is owed, and cannot exceed the outstanding balance.");
  }
  if (group.settlements.length >= 1000) throw new HttpError(409, "This group has reached its settlement history limit.");
  group.settlements.push({
    fromMemberId: input.fromMemberId,
    toMemberId: input.toMemberId,
    amountMinor: input.amountMinor,
    settledAt: input.settledAt,
    recordedBy: request.userId,
  });
  await saveGroup(group);
  const settlement = group.settlements[group.settlements.length - 1];
  response.status(201).json({ settlement: { id: String(settlement._id) } });
}));
