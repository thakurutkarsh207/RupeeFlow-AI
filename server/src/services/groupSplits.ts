export interface GroupMember {
  userId: string;
  displayName: string;
}

export interface GroupExpense {
  amountMinor: number;
  paidByMemberId: string;
  shares: { memberId: string; amountMinor: number }[];
}

export interface GroupSettlement {
  fromMemberId: string;
  toMemberId: string;
  amountMinor: number;
}

export function splitEqually(amountMinor: number, memberIds: string[]) {
  if (!Number.isSafeInteger(amountMinor) || amountMinor <= 0) throw new Error("Expense amount must be a positive integer.");
  const uniqueIds = [...new Set(memberIds)].sort();
  if (uniqueIds.length < 1 || uniqueIds.length > 20 || uniqueIds.length !== memberIds.length) {
    throw new Error("Select between one and twenty unique group members.");
  }
  const baseShare = Math.floor(amountMinor / uniqueIds.length);
  let remainder = amountMinor - baseShare * uniqueIds.length;
  return uniqueIds.map((memberId) => ({
    memberId,
    amountMinor: baseShare + (remainder-- > 0 ? 1 : 0),
  }));
}

export function calculateGroupBalances(
  members: GroupMember[],
  expenses: GroupExpense[],
  settlements: GroupSettlement[],
) {
  const balances = new Map(members.map((member) => [member.userId, 0]));
  for (const expense of expenses) {
    if (!balances.has(expense.paidByMemberId)) throw new Error("Expense payer is not a group member.");
    balances.set(expense.paidByMemberId, balances.get(expense.paidByMemberId)! + expense.amountMinor);
    for (const share of expense.shares) {
      if (!balances.has(share.memberId)) throw new Error("Expense share is not assigned to a group member.");
      balances.set(share.memberId, balances.get(share.memberId)! - share.amountMinor);
    }
  }
  for (const settlement of settlements) {
    if (!balances.has(settlement.fromMemberId) || !balances.has(settlement.toMemberId)) {
      throw new Error("Settlement members must belong to the group.");
    }
    balances.set(settlement.fromMemberId, balances.get(settlement.fromMemberId)! + settlement.amountMinor);
    balances.set(settlement.toMemberId, balances.get(settlement.toMemberId)! - settlement.amountMinor);
  }
  return members.map((member) => ({
    memberId: member.userId,
    displayName: member.displayName,
    balanceMinor: balances.get(member.userId)!,
  }));
}

export function validateSettlement(
  balances: { memberId: string; balanceMinor: number }[],
  fromMemberId: string,
  toMemberId: string,
  amountMinor: number,
) {
  if (!Number.isSafeInteger(amountMinor) || amountMinor <= 0) return false;
  if (fromMemberId === toMemberId) return false;
  const from = balances.find((item) => item.memberId === fromMemberId);
  const to = balances.find((item) => item.memberId === toMemberId);
  return Boolean(from && to && from.balanceMinor < 0 && to.balanceMinor > 0
    && amountMinor <= Math.min(-from.balanceMinor, to.balanceMinor));
}
