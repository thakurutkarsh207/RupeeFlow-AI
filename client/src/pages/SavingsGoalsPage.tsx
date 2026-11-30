import { useCallback, useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import type { ReactNode } from "react";
import { CalendarDays, Check, Pencil, PiggyBank, Plus, Target, Trash2 } from "lucide-react";
import { getErrorMessage, http } from "../api/http";

interface SavingsGoal {
  id: string;
  title: string;
  targetMinor: number;
  savedMinor: number;
  remainingMinor: number;
  completionPercent: number;
  deadline: string | null;
  estimatedCompletionDate: string | null;
  monthlyPaceMinor: number;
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

export default function SavingsGoalsPage() {
  const [goals, setGoals] = useState<SavingsGoal[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [editingGoalId, setEditingGoalId] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [targetAmount, setTargetAmount] = useState("");
  const [deadline, setDeadline] = useState("");
  const [savingGoal, setSavingGoal] = useState(false);
  const [contributions, setContributions] = useState<Record<string, string>>({});
  const [contributingGoalId, setContributingGoalId] = useState<string | null>(null);

  const reload = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const { data } = await http.get<{ goals: SavingsGoal[] }>("/student/goals");
      setGoals(data.goals);
    } catch (cause) {
      setError(getErrorMessage(cause));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void reload(); }, [reload]);

  const totals = useMemo(() => ({
    savedMinor: goals.reduce((sum, goal) => sum + goal.savedMinor, 0),
    targetMinor: goals.reduce((sum, goal) => sum + goal.targetMinor, 0),
    completed: goals.filter((goal) => goal.remainingMinor === 0).length,
  }), [goals]);

  function startNewGoal() {
    setEditingGoalId(null);
    setTitle("");
    setTargetAmount("");
    setDeadline("");
    setError("");
    setFormOpen(true);
  }

  function startEditing(goal: SavingsGoal) {
    setEditingGoalId(goal.id);
    setTitle(goal.title);
    setTargetAmount((goal.targetMinor / 100).toFixed(2));
    setDeadline(goal.deadline ? new Date(goal.deadline).toISOString().slice(0, 10) : "");
    setError("");
    setFormOpen(true);
  }

  async function saveGoal(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const targetMinor = parseMinorUnits(targetAmount);
    if (targetMinor === null) {
      setError("Enter a savings target greater than ₹0.");
      return;
    }
    setSavingGoal(true);
    setError("");
    try {
      const payload = {
        title,
        targetMinor,
        deadline: deadline ? new Date(`${deadline}T12:00:00.000Z`).toISOString() : null,
      };
      if (editingGoalId) await http.patch(`/student/goals/${editingGoalId}`, payload);
      else {
        const { deadline: goalDeadline, ...newGoal } = payload;
        await http.post("/student/goals", {
          ...newGoal,
          ...(goalDeadline ? { deadline: goalDeadline } : {}),
        });
      }
      setFormOpen(false);
      setEditingGoalId(null);
      await reload();
    } catch (cause) {
      setError(getErrorMessage(cause));
    } finally {
      setSavingGoal(false);
    }
  }

  async function addContribution(goal: SavingsGoal) {
    const amountMinor = parseMinorUnits(contributions[goal.id] ?? "");
    if (amountMinor === null) {
      setError("Enter a contribution greater than ₹0.");
      return;
    }
    setContributingGoalId(goal.id);
    setError("");
    try {
      await http.post(`/student/goals/${goal.id}/contributions`, { amountMinor });
      setContributions((current) => ({ ...current, [goal.id]: "" }));
      await reload();
    } catch (cause) {
      setError(getErrorMessage(cause));
    } finally {
      setContributingGoalId(null);
    }
  }

  async function deleteGoal(goal: SavingsGoal) {
    if (!window.confirm(`Delete “${goal.title}” and its contribution history?`)) return;
    setError("");
    try {
      await http.delete(`/student/goals/${goal.id}`);
      if (editingGoalId === goal.id) setFormOpen(false);
      await reload();
    } catch (cause) {
      setError(getErrorMessage(cause));
    }
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full bg-emerald-50 px-3 py-1.5 text-[11px] font-semibold text-emerald-700"><PiggyBank size={15} /> SAVINGS GOALS</div>
          <h1 className="mt-3 text-[26px] font-semibold tracking-tight text-slate-900">Make room for what matters<span className="text-brand">.</span></h1>
          <p className="mt-1 text-sm text-slate-500">Set a target, add contributions, and track your progress over time.</p>
        </div>
        <button onClick={startNewGoal} className="inline-flex items-center justify-center gap-2 rounded-xl bg-brand px-4 py-3 text-xs font-semibold text-white shadow-sm hover:bg-violet-700"><Plus size={15} /> New savings goal</button>
      </header>

      {error && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</div>}

      {formOpen && <section className="rounded-2xl border border-violet-100 bg-white p-5 shadow-card sm:p-6">
        <div className="mb-4 flex items-center justify-between gap-4"><div><h2 className="text-sm font-semibold text-slate-900">{editingGoalId ? "Update savings goal" : "Create a savings goal"}</h2><p className="mt-1 text-xs text-slate-500">Your target cannot be lower than the amount already saved.</p></div><Target size={19} className="text-brand" /></div>
        <form onSubmit={saveGoal} className="grid gap-3 sm:grid-cols-2">
          <label className="text-xs font-medium text-slate-700">Goal name<input required maxLength={80} value={title} onChange={(event) => setTitle(event.target.value)} className="form-input mt-2" placeholder="e.g. Laptop fund" /></label>
          <label className="text-xs font-medium text-slate-700">Target amount (₹)<input required inputMode="decimal" value={targetAmount} onChange={(event) => setTargetAmount(event.target.value)} className="form-input mt-2" placeholder="0.00" /></label>
          <label className="text-xs font-medium text-slate-700 sm:col-span-2">Target date (optional)<input type="date" value={deadline} onChange={(event) => setDeadline(event.target.value)} className="form-input mt-2" /></label>
          <div className="flex justify-end gap-2 pt-2 sm:col-span-2">
            <button type="button" onClick={() => setFormOpen(false)} className="rounded-xl border border-slate-200 px-4 py-3 text-xs font-semibold text-slate-600">Cancel</button>
            <button disabled={savingGoal} className="rounded-xl bg-brand px-5 py-3 text-xs font-semibold text-white hover:bg-violet-700 disabled:opacity-60">{savingGoal ? "Saving…" : editingGoalId ? "Save changes" : "Create goal"}</button>
          </div>
        </form>
      </section>}

      {loading ? <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3"><div className="skeleton h-44" /><div className="skeleton h-44" /><div className="skeleton h-44" /></div> : <>
        <div className="grid gap-4 sm:grid-cols-3">
          <Metric title="Total saved" value={money(totals.savedMinor)} icon={<PiggyBank size={17} />} />
          <Metric title="Combined goal targets" value={money(totals.targetMinor)} icon={<Target size={17} />} />
          <Metric title="Goals completed" value={`${totals.completed} / ${goals.length}`} icon={<Check size={17} />} />
        </div>

        {goals.length ? <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {goals.map((goal) => <section key={goal.id} className="rounded-2xl border border-slate-100 bg-white p-5 shadow-card">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0"><h2 className="truncate text-sm font-semibold text-slate-900">{goal.title}</h2><p className="mt-1 flex items-center gap-1 text-[10px] text-slate-400">{goal.deadline ? <><CalendarDays size={12} /> Target {dateLabel(goal.deadline)}</> : "No target date"}</p></div>
              <span className="rounded-lg bg-emerald-50 px-2 py-1 text-[10px] font-semibold text-emerald-700">{goal.completionPercent}%</span>
            </div>
            <div className="mt-5 flex items-end justify-between gap-3"><div><div className="text-[10px] text-slate-400">Saved so far</div><div className="mt-1 text-lg font-semibold text-slate-900">{money(goal.savedMinor)}</div></div><div className="text-right"><div className="text-[10px] text-slate-400">Target</div><div className="mt-1 text-sm font-medium text-slate-700">{money(goal.targetMinor)}</div></div></div>
            <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-emerald-500 transition-all" style={{ width: `${goal.completionPercent}%` }} /></div>
            <div className="mt-2 flex justify-between text-[10px] text-slate-400"><span>{goal.remainingMinor ? `${money(goal.remainingMinor)} remaining` : "Goal reached!"}</span><span>{goal.monthlyPaceMinor ? `${money(goal.monthlyPaceMinor)} / month pace` : ""}</span></div>
            <p className="mt-3 min-h-4 text-[10px] text-slate-400">{goal.estimatedCompletionDate ? `Estimated completion: ${dateLabel(goal.estimatedCompletionDate)}` : goal.remainingMinor ? "Add contributions to estimate completion." : "Congratulations on reaching your goal!"}</p>
            {goal.remainingMinor > 0 && <form className="mt-4 flex gap-2" onSubmit={(event) => { event.preventDefault(); void addContribution(goal); }}>
              <label className="sr-only" htmlFor={`contribution-${goal.id}`}>Contribution amount for {goal.title}</label>
              <input id={`contribution-${goal.id}`} inputMode="decimal" value={contributions[goal.id] ?? ""} onChange={(event) => setContributions((current) => ({ ...current, [goal.id]: event.target.value }))} className="form-input min-w-0 py-2 text-xs" placeholder="Add contribution ₹" />
              <button disabled={contributingGoalId === goal.id} className="shrink-0 rounded-lg bg-emerald-600 px-3 text-[11px] font-semibold text-white hover:bg-emerald-700 disabled:opacity-60">{contributingGoalId === goal.id ? "Saving…" : "Add"}</button>
            </form>}
            <div className="mt-4 flex justify-end gap-2 border-t border-slate-100 pt-3">
              <button onClick={() => startEditing(goal)} className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-[10px] font-semibold text-slate-500 hover:bg-slate-50"><Pencil size={12} /> Edit</button>
              <button onClick={() => void deleteGoal(goal)} className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-[10px] font-semibold text-rose-500 hover:bg-rose-50"><Trash2 size={12} /> Delete</button>
            </div>
          </section>)}
        </div> : <section className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center">
          <PiggyBank size={28} className="mx-auto text-emerald-500" />
          <h2 className="mt-3 text-sm font-semibold text-slate-800">Start with one goal</h2>
          <p className="mt-1 text-xs text-slate-500">Save toward an emergency fund, laptop, trip, or certification.</p>
          <button onClick={startNewGoal} className="mt-4 rounded-lg bg-brand px-4 py-2.5 text-xs font-semibold text-white hover:bg-violet-700">Create your first goal</button>
        </section>}
      </>}
    </div>
  );
}

function Metric({ title, value, icon }: { title: string; value: string; icon: ReactNode }) {
  return <section className="rounded-2xl border border-slate-100 bg-white p-5 shadow-card"><div className="flex items-center justify-between text-xs font-medium text-slate-500"><span>{title}</span><span className="grid h-9 w-9 place-items-center rounded-xl bg-violet-50 text-brand">{icon}</span></div><div className="mt-3 text-2xl font-semibold tracking-tight text-slate-900">{value}</div></section>;
}
