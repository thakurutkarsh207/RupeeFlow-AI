import { useCallback, useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import { AlertTriangle, BarChart3, Pencil, Plus, Trash2 } from "lucide-react";
import { getErrorMessage, http } from "../api/http";

const suggestedCategories = [
  "Food", "Shopping", "Travel", "Education", "Rent", "Electricity", "Healthcare",
  "Entertainment", "Transportation", "Groceries", "Bills", "Other",
];

interface Budget {
  id: string;
  category: string;
  amountMinor: number;
  spentMinor: number;
  remainingMinor: number;
  usedPercent: number;
  overBudget: boolean;
}

interface BudgetsResponse {
  month: string;
  totals: { budgetMinor: number; spentMinor: number; unbudgetedSpentMinor: number };
  budgets: Budget[];
  categorySpending: { category: string; spentMinor: number }[];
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

function monthLabel(month: string) {
  return new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric", timeZone: "UTC" })
    .format(new Date(`${month}-01T00:00:00.000Z`));
}

export default function BudgetsPage() {
  const [month, setMonth] = useState(new Date().toISOString().slice(0, 7));
  const [data, setData] = useState<BudgetsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [editingBudgetId, setEditingBudgetId] = useState<string | null>(null);
  const [category, setCategory] = useState("");
  const [amount, setAmount] = useState("");
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const { data: response } = await http.get<BudgetsResponse>("/budgets", { params: { month } });
      setData(response);
    } catch (cause) {
      setError(getErrorMessage(cause));
    } finally {
      setLoading(false);
    }
  }, [month]);

  useEffect(() => { void load(); }, [load]);

  const categories = useMemo(() => [...new Set([
    ...suggestedCategories,
    ...(data?.categorySpending.map((item) => item.category) ?? []),
    ...(data?.budgets.map((item) => item.category) ?? []),
  ])].sort((a, b) => a.localeCompare(b)), [data]);

  const unbudgetedCategories = useMemo(() => {
    const budgeted = new Set(data?.budgets.map((budget) => budget.category) ?? []);
    return (data?.categorySpending ?? []).filter((item) => !budgeted.has(item.category));
  }, [data]);

  function openNewBudget(categoryName = "") {
    setEditingBudgetId(null);
    setCategory(categoryName);
    setAmount("");
    setError("");
    setFormOpen(true);
  }

  function openEditBudget(budget: Budget) {
    setEditingBudgetId(budget.id);
    setCategory(budget.category);
    setAmount((budget.amountMinor / 100).toFixed(2));
    setError("");
    setFormOpen(true);
  }

  async function saveBudget(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const amountMinor = parseMinorUnits(amount);
    if (amountMinor === null) {
      setError("Enter a monthly limit greater than ₹0.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      if (editingBudgetId) {
        await http.patch(`/budgets/${editingBudgetId}`, { amountMinor });
      } else {
        await http.post("/budgets", { category, amountMinor, month });
      }
      setFormOpen(false);
      setEditingBudgetId(null);
      await load();
    } catch (cause) {
      setError(getErrorMessage(cause));
    } finally {
      setSaving(false);
    }
  }

  async function deleteBudget(budget: Budget) {
    if (!window.confirm(`Delete the ${budget.category} budget for ${monthLabel(month)}?`)) return;
    setError("");
    try {
      await http.delete(`/budgets/${budget.id}`);
      await load();
    } catch (cause) {
      setError(getErrorMessage(cause));
    }
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full bg-sky-50 px-3 py-1.5 text-[11px] font-semibold text-sky-700"><BarChart3 size={15} /> MONTHLY BUDGETS</div>
          <h1 className="mt-3 text-[26px] font-semibold tracking-tight text-slate-900">Give every dollar a direction<span className="text-brand">.</span></h1>
          <p className="mt-1 text-sm text-slate-500">Set category limits and compare them with expenses you have recorded.</p>
        </div>
        <button onClick={() => openNewBudget()} className="inline-flex items-center justify-center gap-2 rounded-xl bg-brand px-4 py-3 text-xs font-semibold text-white shadow-sm hover:bg-violet-700"><Plus size={15} /> Add budget</button>
      </header>

      <div className="flex flex-col gap-3 rounded-2xl border border-slate-100 bg-white p-4 shadow-card sm:flex-row sm:items-center sm:justify-between sm:px-5">
        <div><h2 className="text-sm font-semibold text-slate-800">{monthLabel(month)}</h2><p className="mt-1 text-xs text-slate-500">Budgets and spending are scoped to this calendar month.</p></div>
        <label className="text-xs font-medium text-slate-600">Choose month<input type="month" value={month} onChange={(event) => setMonth(event.target.value)} className="form-input mt-2 sm:w-48" /></label>
      </div>

      {error && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</div>}

      {formOpen && <section className="rounded-2xl border border-sky-100 bg-white p-5 shadow-card sm:p-6">
        <h2 className="text-sm font-semibold text-slate-900">{editingBudgetId ? "Update category budget" : `Add a budget for ${monthLabel(month)}`}</h2>
        <form onSubmit={saveBudget} className="mt-4 grid gap-3 sm:grid-cols-[1fr_1fr_auto_auto] sm:items-end">
          <label className="text-xs font-medium text-slate-700">Category<input required list="budget-categories" maxLength={48} value={category} onChange={(event) => setCategory(event.target.value)} disabled={Boolean(editingBudgetId)} className="form-input mt-2 disabled:bg-slate-50" placeholder="e.g. Food" /><datalist id="budget-categories">{categories.map((item) => <option key={item} value={item} />)}</datalist></label>
          <label className="text-xs font-medium text-slate-700">Monthly limit (₹)<input required inputMode="decimal" value={amount} onChange={(event) => setAmount(event.target.value)} className="form-input mt-2" placeholder="0.00" /></label>
          <button type="button" onClick={() => setFormOpen(false)} className="rounded-xl border border-slate-200 px-4 py-3 text-xs font-semibold text-slate-600">Cancel</button>
          <button disabled={saving} className="rounded-xl bg-brand px-5 py-3 text-xs font-semibold text-white hover:bg-violet-700 disabled:opacity-60">{saving ? "Saving…" : editingBudgetId ? "Save changes" : "Create budget"}</button>
        </form>
      </section>}

      {loading ? <div className="grid gap-4 sm:grid-cols-3"><div className="skeleton h-32" /><div className="skeleton h-32" /><div className="skeleton h-32" /></div> : data && <>
        <div className="grid gap-4 sm:grid-cols-3">
          <Metric title="Monthly budget limits" value={money(data.totals.budgetMinor)} />
          <Metric title="Recorded spending" value={money(data.totals.spentMinor)} />
          <Metric title="Spending without a budget" value={money(data.totals.unbudgetedSpentMinor)} tone={data.totals.unbudgetedSpentMinor ? "amber" : "green"} />
        </div>

        {data.budgets.length ? <section className="space-y-3">
          <h2 className="text-sm font-semibold text-slate-800">Category limits</h2>
          <div className="grid gap-4 md:grid-cols-2">
            {data.budgets.map((budget) => <article key={budget.id} className="rounded-2xl border border-slate-100 bg-white p-5 shadow-card">
              <div className="flex items-start justify-between gap-4"><div><h3 className="text-sm font-semibold text-slate-900">{budget.category}</h3><p className="mt-1 text-[10px] text-slate-400">{money(budget.spentMinor)} spent of {money(budget.amountMinor)}</p></div><div className={`text-right text-xs font-semibold ${budget.overBudget ? "text-rose-600" : "text-slate-700"}`}>{budget.usedPercent}%</div></div>
              <div className="mt-4 h-2 overflow-hidden rounded-full bg-slate-100"><div className={`h-full rounded-full ${budget.overBudget ? "bg-rose-500" : "bg-sky-500"}`} style={{ width: `${Math.min(100, budget.usedPercent)}%` }} /></div>
              <div className="mt-2 flex items-center justify-between gap-3 text-[10px]">
                <span className={budget.overBudget ? "font-medium text-rose-600" : "text-slate-500"}>{budget.overBudget ? <><AlertTriangle size={12} className="mr-1 inline" />Over by {money(-budget.remainingMinor)}</> : `${money(budget.remainingMinor)} remaining`}</span>
                <span className="flex gap-2"><button onClick={() => openEditBudget(budget)} className="inline-flex items-center gap-1 rounded px-1.5 py-1 font-semibold text-slate-500 hover:bg-slate-50"><Pencil size={12} /> Edit</button><button onClick={() => void deleteBudget(budget)} className="inline-flex items-center gap-1 rounded px-1.5 py-1 font-semibold text-rose-500 hover:bg-rose-50"><Trash2 size={12} /> Delete</button></span>
              </div>
            </article>)}
          </div>
        </section> : <section className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center"><BarChart3 size={27} className="mx-auto text-sky-500" /><h2 className="mt-3 text-sm font-semibold text-slate-800">No budgets for this month</h2><p className="mt-1 text-xs text-slate-500">Create a category limit to start tracking your monthly spending.</p><button onClick={() => openNewBudget()} className="mt-4 rounded-lg bg-brand px-4 py-2.5 text-xs font-semibold text-white hover:bg-violet-700">Create a budget</button></section>}

        {unbudgetedCategories.length > 0 && <section className="rounded-2xl border border-slate-100 bg-white p-5 shadow-card sm:p-6">
          <div className="mb-3"><h2 className="text-sm font-semibold text-slate-900">Expenses without a limit</h2><p className="mt-1 text-xs text-slate-500">Add a budget for a category you are already spending in.</p></div>
          <div className="divide-y divide-slate-100">{unbudgetedCategories.map((item) => <div key={item.category} className="flex items-center gap-3 py-3"><span className="min-w-0 flex-1 truncate text-xs font-medium text-slate-700">{item.category}</span><span className="text-xs font-semibold text-slate-800">{money(item.spentMinor)}</span><button onClick={() => openNewBudget(item.category)} className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-[10px] font-semibold text-brand hover:bg-violet-50">Set limit</button></div>)}</div>
        </section>}
      </>}
    </div>
  );
}

function Metric({ title, value, tone = "blue" }: { title: string; value: string; tone?: "blue" | "green" | "amber" }) {
  const styles = { blue: "bg-sky-50 text-sky-600", green: "bg-emerald-50 text-emerald-600", amber: "bg-amber-50 text-amber-600" };
  return <section className="rounded-2xl border border-slate-100 bg-white p-5 shadow-card"><div className="flex items-center justify-between text-xs font-medium text-slate-500"><span>{title}</span><span className={`grid h-9 w-9 place-items-center rounded-xl ${styles[tone]}`}><BarChart3 size={17} /></span></div><div className="mt-3 text-2xl font-semibold tracking-tight text-slate-900">{value}</div></section>;
}
