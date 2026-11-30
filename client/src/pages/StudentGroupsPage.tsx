import { useCallback, useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import { ArrowDownLeft, ArrowLeftRight, Plus, Users, WalletCards } from "lucide-react";
import { getErrorMessage, http } from "../api/http";

const expenseCategories = ["Rent", "Electricity", "Wi-Fi", "Groceries", "Food", "Other"] as const;

interface GroupMember {
  id: string;
  displayName: string;
  email: string;
}

interface GroupSummary {
  id: string;
  name: string;
  members: GroupMember[];
}

interface GroupBalance {
  memberId: string;
  displayName: string;
  balanceMinor: number;
}

interface GroupExpense {
  id: string;
  description: string;
  category: string;
  amountMinor: number;
  splitMethod: "equal" | "custom";
  occurredAt: string;
  paidByMemberId: string;
  paidByName: string;
  shares: { memberId: string; memberName: string; amountMinor: number }[];
}

interface GroupSettlement {
  id: string;
  fromMemberId: string;
  fromName: string;
  toMemberId: string;
  toName: string;
  amountMinor: number;
  settledAt: string;
}

interface GroupDetail {
  group: GroupSummary;
  balances: GroupBalance[];
  expenses: GroupExpense[];
  settlements: GroupSettlement[];
}

function parseMinorUnits(value: string) {
  if (!/^\d+(\.\d{1,2})?$/.test(value)) return null;
  const [rupees, paise = ""] = value.split(".");
  const amount = Number(rupees) * 100 + Number(paise.padEnd(2, "0"));
  return Number.isSafeInteger(amount) && amount > 0 ? amount : null;
}

const money = (minor: number) => new Intl.NumberFormat("en-IN", {
  style: "currency", currency: "INR", maximumFractionDigits: 2,
}).format(minor / 100);

function dateLabel(value: string) {
  return new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric" }).format(new Date(value));
}

export default function StudentGroupsPage() {
  const [groups, setGroups] = useState<GroupSummary[]>([]);
  const [selectedGroupId, setSelectedGroupId] = useState("");
  const [detail, setDetail] = useState<GroupDetail | null>(null);
  const [loadingGroups, setLoadingGroups] = useState(true);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [error, setError] = useState("");

  const [groupName, setGroupName] = useState("");
  const [memberEmails, setMemberEmails] = useState("");
  const [creatingGroup, setCreatingGroup] = useState(false);

  const [description, setDescription] = useState("");
  const [category, setCategory] = useState<(typeof expenseCategories)[number]>("Rent");
  const [expenseAmount, setExpenseAmount] = useState("");
  const [paidByMemberId, setPaidByMemberId] = useState("");
  const [splitMethod, setSplitMethod] = useState<"equal" | "custom">("equal");
  const [participantIds, setParticipantIds] = useState<string[]>([]);
  const [customShares, setCustomShares] = useState<Record<string, string>>({});
  const [savingExpense, setSavingExpense] = useState(false);

  const [fromMemberId, setFromMemberId] = useState("");
  const [toMemberId, setToMemberId] = useState("");
  const [settlementAmount, setSettlementAmount] = useState("");
  const [savingSettlement, setSavingSettlement] = useState(false);

  const reloadGroups = useCallback(async (preferredId?: string) => {
    setLoadingGroups(true);
    setError("");
    try {
      const { data } = await http.get<{ groups: GroupSummary[] }>("/student/groups");
      setGroups(data.groups);
      setSelectedGroupId((current) => {
        const nextId = preferredId ?? current;
        return data.groups.some((group) => group.id === nextId) ? nextId : data.groups[0]?.id ?? "";
      });
    } catch (cause) {
      setError(getErrorMessage(cause));
    } finally {
      setLoadingGroups(false);
    }
  }, []);

  const reloadDetail = useCallback(async (groupId: string, isActive: () => boolean = () => true) => {
    setLoadingDetail(true);
    try {
      const { data } = await http.get<GroupDetail>(`/student/groups/${groupId}`);
      if (isActive()) setDetail(data);
    } catch (cause) {
      if (isActive()) setError(getErrorMessage(cause));
    } finally {
      if (isActive()) setLoadingDetail(false);
    }
  }, []);

  useEffect(() => { void reloadGroups(); }, [reloadGroups]);

  useEffect(() => {
    if (!selectedGroupId) {
      setDetail(null);
      return;
    }
    let active = true;
    setError("");
    void reloadDetail(selectedGroupId, () => active);
    return () => { active = false; };
  }, [selectedGroupId, reloadDetail]);

  useEffect(() => {
    const members = detail?.group.members ?? [];
    setPaidByMemberId(members[0]?.id ?? "");
    setParticipantIds(members.map((member) => member.id));
    setCustomShares(Object.fromEntries(members.map((member) => [member.id, ""])));
    setFromMemberId("");
    setToMemberId("");
  }, [detail?.group.id]);

  const debtors = useMemo(() => detail?.balances.filter((item) => item.balanceMinor < 0) ?? [], [detail]);
  const creditors = useMemo(() => detail?.balances.filter((item) => item.balanceMinor > 0) ?? [], [detail]);

  useEffect(() => {
    if (!debtors.some((member) => member.memberId === fromMemberId)) setFromMemberId(debtors[0]?.memberId ?? "");
    if (!creditors.some((member) => member.memberId === toMemberId)) setToMemberId(creditors[0]?.memberId ?? "");
  }, [debtors, creditors, fromMemberId, toMemberId]);

  async function createGroup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setCreatingGroup(true);
    setError("");
    try {
      const emails = memberEmails.split(/[,;\n]/).map((value) => value.trim()).filter(Boolean);
      const { data } = await http.post<{ group: GroupSummary }>("/student/groups", { name: groupName, memberEmails: emails });
      setGroupName("");
      setMemberEmails("");
      await reloadGroups(data.group.id);
    } catch (cause) {
      setError(getErrorMessage(cause));
    } finally {
      setCreatingGroup(false);
    }
  }

  function toggleParticipant(memberId: string) {
    setParticipantIds((current) => current.includes(memberId)
      ? current.filter((id) => id !== memberId)
      : [...current, memberId]);
  }

  async function addExpense(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!detail) return;
    const amountMinor = parseMinorUnits(expenseAmount);
    if (amountMinor === null) {
      setError("Enter an expense amount greater than ₹0.");
      return;
    }
    let split: Record<string, unknown>;
    if (splitMethod === "equal") {
      if (!participantIds.length) {
        setError("Select at least one roommate to split this expense.");
        return;
      }
      split = { splitMethod, participantIds };
    } else {
      const shares: { memberId: string; amountMinor: number }[] = [];
      let invalidShare = false;
      detail.group.members.forEach((member) => {
        const value = customShares[member.id] ?? "";
        if (!value) return;
        const shareMinor = parseMinorUnits(value);
        if (shareMinor === null) invalidShare = true;
        else shares.push({ memberId: member.id, amountMinor: shareMinor });
      });
      if (invalidShare
        || shares.reduce((sum, share) => sum + (share.amountMinor ?? 0), 0) !== amountMinor) {
        setError("Custom shares must be valid amounts that add up exactly to the expense total.");
        return;
      }
      if (!shares.length) {
        setError("Enter a share for at least one roommate.");
        return;
      }
      split = { splitMethod, shares };
    }

    setSavingExpense(true);
    setError("");
    try {
      await http.post(`/student/groups/${detail.group.id}/expenses`, {
        description,
        category,
        amountMinor,
        paidByMemberId,
        occurredAt: new Date().toISOString(),
        ...split,
      });
      setDescription("");
      setExpenseAmount("");
      setCustomShares(Object.fromEntries(detail.group.members.map((member) => [member.id, ""])));
      await reloadDetail(detail.group.id);
    } catch (cause) {
      setError(getErrorMessage(cause));
    } finally {
      setSavingExpense(false);
    }
  }

  async function recordSettlement(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!detail) return;
    const amountMinor = parseMinorUnits(settlementAmount);
    if (amountMinor === null) {
      setError("Enter a settlement amount greater than ₹0.");
      return;
    }
    setSavingSettlement(true);
    setError("");
    try {
      await http.post(`/student/groups/${detail.group.id}/settlements`, {
        fromMemberId,
        toMemberId,
        amountMinor,
      });
      setSettlementAmount("");
      await reloadDetail(detail.group.id);
    } catch (cause) {
      setError(getErrorMessage(cause));
    } finally {
      setSavingSettlement(false);
    }
  }

  return (
    <div className="space-y-6">
      <header>
        <div className="inline-flex items-center gap-2 rounded-full bg-violet-50 px-3 py-1.5 text-[11px] font-semibold text-violet-700"><Users size={15} /> ROOMMATE SPLITS</div>
        <h1 className="mt-3 text-[26px] font-semibold tracking-tight text-slate-900">Shared expenses<span className="text-brand">.</span></h1>
        <p className="mt-1 text-sm text-slate-500">Split household costs fairly and keep track of who owes whom.</p>
      </header>

      {error && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</div>}

      <section className="rounded-2xl border border-slate-100 bg-white p-5 shadow-card sm:p-6">
        <div className="mb-4 flex items-center gap-2"><Plus size={17} className="text-brand" /><h2 className="text-sm font-semibold text-slate-900">Create a hostel group</h2></div>
        <p className="mb-4 text-xs leading-5 text-slate-500">Add roommates by their existing RupeeFlow AI account email. Everyone in the group can view and update shared expenses.</p>
        <form onSubmit={createGroup} className="grid gap-3 md:grid-cols-[1fr_1.5fr_auto]">
          <label className="text-xs font-medium text-slate-700">Group name<input required maxLength={80} value={groupName} onChange={(event) => setGroupName(event.target.value)} className="form-input mt-2" placeholder="e.g. Hostel room 204" /></label>
          <label className="text-xs font-medium text-slate-700">Roommate emails<input value={memberEmails} onChange={(event) => setMemberEmails(event.target.value)} className="form-input mt-2" placeholder="Separate emails with commas (optional)" /></label>
          <button disabled={creatingGroup} className="self-end rounded-xl bg-brand px-4 py-3 text-xs font-semibold text-white hover:bg-violet-700 disabled:opacity-60">{creatingGroup ? "Creating…" : "Create group"}</button>
        </form>
      </section>

      {loadingGroups ? <div className="skeleton h-32" /> : groups.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
          <WalletCards size={26} className="mx-auto text-violet-400" />
          <h2 className="mt-3 text-sm font-semibold text-slate-800">No shared groups yet</h2>
          <p className="mt-1 text-xs text-slate-500">Create a group above to start splitting rent, utilities, food, or groceries.</p>
        </div>
      ) : <div className="space-y-5">
        <label className="block max-w-sm text-xs font-medium text-slate-700">Your groups
          <select value={selectedGroupId} onChange={(event) => setSelectedGroupId(event.target.value)} className="form-input mt-2">
            {groups.map((group) => <option key={group.id} value={group.id}>{group.name} · {group.members.length} members</option>)}
          </select>
        </label>

        {loadingDetail || !detail ? <div className="skeleton h-48" /> : <>
          <section className="rounded-2xl border border-slate-100 bg-white p-5 shadow-card sm:p-6">
            <div className="flex items-start justify-between gap-4"><div><h2 className="text-sm font-semibold text-slate-900">{detail.group.name}</h2><p className="mt-1 text-xs text-slate-500">{detail.group.members.map((member) => member.displayName).join(" · ")}</p></div><span className="rounded-lg bg-violet-50 px-2.5 py-1.5 text-[10px] font-semibold text-violet-700">{detail.group.members.length} members</span></div>
            <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {detail.balances.map((balance) => <div key={balance.memberId} className="rounded-xl border border-slate-100 p-4">
                <div className="text-xs font-medium text-slate-700">{balance.displayName}</div>
                <div className={`mt-2 text-base font-semibold ${balance.balanceMinor > 0 ? "text-emerald-600" : balance.balanceMinor < 0 ? "text-rose-600" : "text-slate-500"}`}>
                  {balance.balanceMinor > 0 ? `Gets back ${money(balance.balanceMinor)}` : balance.balanceMinor < 0 ? `Owes ${money(-balance.balanceMinor)}` : "Settled up"}
                </div>
              </div>)}
            </div>
          </section>

          <div className="grid gap-5 xl:grid-cols-2">
            <section className="rounded-2xl border border-slate-100 bg-white p-5 shadow-card sm:p-6">
              <h2 className="text-sm font-semibold text-slate-900">Add a shared expense</h2>
              <form onSubmit={addExpense} className="mt-4 space-y-3">
                <label className="block text-xs font-medium text-slate-700">Description<input required maxLength={120} value={description} onChange={(event) => setDescription(event.target.value)} className="form-input mt-2" placeholder="e.g. November rent" /></label>
                <div className="grid grid-cols-2 gap-3">
                  <label className="text-xs font-medium text-slate-700">Category<select value={category} onChange={(event) => setCategory(event.target.value as (typeof expenseCategories)[number])} className="form-input mt-2">{expenseCategories.map((item) => <option key={item}>{item}</option>)}</select></label>
                  <label className="text-xs font-medium text-slate-700">Total amount (₹)<input required inputMode="decimal" value={expenseAmount} onChange={(event) => setExpenseAmount(event.target.value)} className="form-input mt-2" placeholder="0.00" /></label>
                </div>
                <label className="block text-xs font-medium text-slate-700">Paid by<select value={paidByMemberId} onChange={(event) => setPaidByMemberId(event.target.value)} className="form-input mt-2">{detail.group.members.map((member) => <option key={member.id} value={member.id}>{member.displayName}</option>)}</select></label>
                <div className="grid grid-cols-2 rounded-xl bg-slate-100 p-1">{(["equal", "custom"] as const).map((method) => <button type="button" key={method} onClick={() => setSplitMethod(method)} className={`rounded-lg py-2 text-xs font-semibold capitalize ${splitMethod === method ? "bg-white text-slate-900 shadow-sm" : "text-slate-500"}`}>{method} split</button>)}</div>
                {splitMethod === "equal" ? <fieldset className="space-y-2"><legend className="mb-2 text-xs font-medium text-slate-700">Split between</legend>{detail.group.members.map((member) => <label key={member.id} className="flex items-center gap-2 text-xs text-slate-600"><input type="checkbox" checked={participantIds.includes(member.id)} onChange={() => toggleParticipant(member.id)} />{member.displayName}</label>)}</fieldset>
                  : <fieldset className="space-y-2"><legend className="mb-2 text-xs font-medium text-slate-700">Custom shares (must total the expense)</legend>{detail.group.members.map((member) => <label key={member.id} className="grid grid-cols-[1fr_120px] items-center gap-2 text-xs text-slate-600">{member.displayName}<input inputMode="decimal" value={customShares[member.id] ?? ""} onChange={(event) => setCustomShares((current) => ({ ...current, [member.id]: event.target.value }))} className="form-input py-2 text-right" placeholder="₹0.00" /></label>)}</fieldset>}
                <button disabled={savingExpense} className="w-full rounded-xl bg-brand py-3 text-xs font-semibold text-white hover:bg-violet-700 disabled:opacity-60">{savingExpense ? "Saving…" : "Save shared expense"}</button>
              </form>
            </section>

            <section className="rounded-2xl border border-slate-100 bg-white p-5 shadow-card sm:p-6">
              <h2 className="text-sm font-semibold text-slate-900">Record a settlement</h2>
              {debtors.length && creditors.length ? <form onSubmit={recordSettlement} className="mt-4 space-y-3">
                <p className="text-xs leading-5 text-slate-500">Record money actually paid between roommates. The amount cannot exceed the outstanding balance.</p>
                <label className="block text-xs font-medium text-slate-700">Paid by<select value={fromMemberId} onChange={(event) => setFromMemberId(event.target.value)} className="form-input mt-2">{debtors.map((member) => <option key={member.memberId} value={member.memberId}>{member.displayName} · owes {money(-member.balanceMinor)}</option>)}</select></label>
                <label className="block text-xs font-medium text-slate-700">Paid to<select value={toMemberId} onChange={(event) => setToMemberId(event.target.value)} className="form-input mt-2">{creditors.map((member) => <option key={member.memberId} value={member.memberId}>{member.displayName} · gets back {money(member.balanceMinor)}</option>)}</select></label>
                <label className="block text-xs font-medium text-slate-700">Amount paid (₹)<input required inputMode="decimal" value={settlementAmount} onChange={(event) => setSettlementAmount(event.target.value)} className="form-input mt-2" placeholder="0.00" /></label>
                <button disabled={savingSettlement} className="w-full rounded-xl border border-slate-200 py-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60">{savingSettlement ? "Recording…" : "Record payment"}</button>
              </form> : <p className="mt-3 rounded-xl bg-emerald-50 p-4 text-xs text-emerald-700">Everyone is settled up. Add a shared expense to create a balance.</p>}
            </section>
          </div>

          <section className="overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-card">
            <div className="px-5 py-4 sm:px-6"><h2 className="text-sm font-semibold text-slate-900">Shared activity</h2><p className="mt-1 text-xs text-slate-500">Recent expenses and recorded payments</p></div>
            {detail.expenses.length || detail.settlements.length ? <div className="divide-y divide-slate-100">
              {detail.expenses.map((expense) => <div key={expense.id} className="flex items-center gap-3 px-5 py-4 sm:px-6"><span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-violet-50 text-violet-600"><ArrowLeftRight size={16} /></span><div className="min-w-0 flex-1"><div className="truncate text-xs font-medium text-slate-800">{expense.description} · {expense.category}</div><div className="mt-1 text-[10px] text-slate-400">Paid by {expense.paidByName} · {expense.splitMethod} split · {dateLabel(expense.occurredAt)}</div><div className="mt-1 text-[10px] text-slate-500">{expense.shares.map((share) => `${share.memberName} ${money(share.amountMinor)}`).join(" · ")}</div></div><div className="text-xs font-semibold text-slate-800">{money(expense.amountMinor)}</div></div>)}
              {detail.settlements.map((settlement) => <div key={settlement.id} className="flex items-center gap-3 px-5 py-4 sm:px-6"><span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-emerald-50 text-emerald-600"><ArrowDownLeft size={16} /></span><div className="min-w-0 flex-1"><div className="text-xs font-medium text-slate-800">{settlement.fromName} paid {settlement.toName}</div><div className="mt-1 text-[10px] text-slate-400">{dateLabel(settlement.settledAt)}</div></div><div className="text-xs font-semibold text-emerald-600">{money(settlement.amountMinor)}</div></div>)}
            </div> : <div className="px-6 py-10 text-center text-xs text-slate-400">No shared expenses or settlements recorded yet.</div>}
          </section>
        </>}
      </div>}
    </div>
  );
}
