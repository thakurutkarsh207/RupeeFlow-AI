import { useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { ArrowDownLeft, ArrowUpRight, ArrowRight, CalendarDays, CircleDollarSign, Plus, Wallet, Target, Users, Sparkles } from "lucide-react";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { getErrorMessage, http } from "../api/http";
import type { Transaction } from "./TransactionsPage";

type Period = "day" | "week" | "month" | "year";
interface DashboardData {
  period: Period;
  totals: { incomeMinor: number; expenseMinor: number; netMinor: number; previousIncomeMinor: number; previousExpenseMinor: number };
  transactionCount: number;
  trend: { label: string; incomeMinor: number; expenseMinor: number }[];
  categories: { name: string; amountMinor: number }[];
  recent: Transaction[];
  monthlyOverview: {
    month: string;
    budgets: {
      budgetMinor: number;
      spentMinor: number;
      unbudgetedSpentMinor: number;
      categories: { category: string; amountMinor: number; spentMinor: number; remainingMinor: number; utilizationPercent: number }[];
    };
    savings: {
      savedMinor: number;
      targetMinor: number;
      goals: { id: string; title: string; targetMinor: number; savedMinor: number; remainingMinor: number; completionPercent: number; deadline: string | null }[];
    };
    splits: {
      youOweMinor: number;
      owedToYouMinor: number;
      groups: { id: string; name: string; memberCount: number; balanceMinor: number }[];
    };
  };
}

const money = (minor: number) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(minor / 100);
const periodLabels: Record<Period, string> = { day: "Today", week: "This week", month: "This month", year: "This year" };

export default function DashboardPage() {
  const [period, setPeriod] = useState<Period>("month");
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    http.get<DashboardData>(`/dashboard?period=${period}`)
      .then(({ data: result }) => { if (active) setData(result); })
      .catch((cause: unknown) => { if (active) setError(getErrorMessage(cause)); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [period]);

  const chartData = useMemo(() => (data?.trend ?? []).map((point) => ({
    ...point,
    income: point.incomeMinor / 100,
    expenses: point.expenseMinor / 100,
  })), [data]);

  return (
    <div className="space-y-7">
      <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
        <div><p className="text-xs font-medium text-slate-400">{new Intl.DateTimeFormat("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(new Date())}</p><h1 className="mt-2 text-[26px] font-semibold tracking-tight text-slate-900">Your financial overview<span className="text-brand">.</span></h1><p className="mt-1 text-sm text-slate-500">Your everyday money, goals, and shared expenses in one place.</p></div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-xl border border-slate-200 bg-white p-1 shadow-sm" aria-label="Select dashboard period">
            {(["day", "week", "month", "year"] as Period[]).map((value) => <button key={value} onClick={() => setPeriod(value)} aria-pressed={period === value} className={`rounded-lg px-3 py-2 text-[11px] font-medium capitalize transition ${period === value ? "bg-ink text-white shadow-sm" : "text-slate-500 hover:text-slate-800"}`}>{value}</button>)}
          </div>
          <Link to="/transactions" className="inline-flex items-center gap-2 rounded-xl bg-brand px-4 py-3 text-xs font-semibold text-white shadow-sm shadow-violet-200 hover:bg-violet-700"><Plus size={15} /> Add transaction</Link>
        </div>
      </div>

      {error && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">We couldn’t load your financial overview: {error}</div>}
      {loading && <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"><div className="skeleton h-32" /><div className="skeleton h-32" /><div className="skeleton h-32" /><div className="skeleton h-32" /></div>}

      {!loading && data && <>
        <section className="relative overflow-hidden rounded-2xl bg-ink p-6 text-white shadow-card sm:p-8">
          <div className="pointer-events-none absolute -right-12 -top-24 h-72 w-72 rounded-full border border-white/10" />
          <div className="pointer-events-none absolute -right-1 -top-12 h-52 w-52 rounded-full border border-white/10" />
          <div className="relative grid gap-7 lg:grid-cols-[1fr_auto] lg:items-end">
            <div>
              <p className="flex items-center gap-2 text-xs font-medium text-emerald-100"><Sparkles size={14} /> {periodLabels[period]} · Recorded cash flow</p>
              <p className="mt-4 text-[11px] font-medium text-emerald-100/70">Net cash flow</p>
              <p className="mt-1 text-4xl font-semibold tracking-tight sm:text-5xl">{money(data.totals.netMinor)}</p>
              <p className="mt-3 max-w-lg text-xs leading-5 text-emerald-50/75">Income minus recorded expenses. Shared balances and savings goals are shown separately below, so your finances stay clear and aren’t double-counted.</p>
            </div>
            <div className="flex flex-wrap gap-3 lg:justify-end">
              <div className="min-w-[130px] rounded-xl border border-white/10 bg-white/[0.06] px-4 py-3"><p className="text-[10px] text-emerald-100/70">Income</p><p className="mt-1 text-lg font-semibold">{money(data.totals.incomeMinor)}</p></div>
              <div className="min-w-[130px] rounded-xl border border-white/10 bg-white/[0.06] px-4 py-3"><p className="text-[10px] text-emerald-100/70">Expenses</p><p className="mt-1 text-lg font-semibold">{money(data.totals.expenseMinor)}</p></div>
            </div>
          </div>
        </section>

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <MetricCard title="Income" value={money(data.totals.incomeMinor)} caption={periodLabels[period]} icon={<ArrowDownLeft size={17} />} tone="green" />
          <MetricCard title="Expenses" value={money(data.totals.expenseMinor)} caption={periodLabels[period]} icon={<ArrowUpRight size={17} />} tone="rose" />
          <MetricCard title="Net cash flow" value={money(data.totals.netMinor)} caption="Income minus expenses" icon={<Wallet size={17} />} tone="violet" />
          <MetricCard title="Transactions" value={data.transactionCount.toLocaleString("en-IN")} caption={periodLabels[period]} icon={<CircleDollarSign size={17} />} tone="amber" />
        </div>
        <div className="grid gap-5 xl:grid-cols-[1.65fr_1fr]">
          <section className="rounded-2xl border border-slate-100 bg-white p-5 shadow-card sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-sm font-semibold text-slate-900">Cash flow</h2><p className="mt-1 text-xs text-slate-400">Income and spending over {periodLabels[period].toLowerCase()}</p></div><div className="flex gap-4 text-[11px] text-slate-500"><span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-brand" /> Income</span><span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-rose-300" /> Expenses</span></div></div>
            <div className="mt-6 h-[250px]">
              {chartData.length ? <ResponsiveContainer width="100%" height="100%"><AreaChart data={chartData} margin={{ left: -16, right: 6, top: 8, bottom: 0 }}><defs><linearGradient id="incomeFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#087F5B" stopOpacity={0.17} /><stop offset="95%" stopColor="#087F5B" stopOpacity={0} /></linearGradient><linearGradient id="expenseFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#fb7185" stopOpacity={0.16} /><stop offset="95%" stopColor="#fb7185" stopOpacity={0} /></linearGradient></defs><CartesianGrid stroke="#DFE8DF" strokeDasharray="3 5" vertical={false} /><XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fill: "#94a3b8", fontSize: 10 }} dy={10} /><YAxis axisLine={false} tickLine={false} tick={{ fill: "#94a3b8", fontSize: 10 }} tickFormatter={(value: number) => value >= 1000 ? `₹${value / 1000}k` : `₹${value}`} /><Tooltip formatter={(value: number) => money(Math.round(value * 100))} contentStyle={{ borderRadius: 14, border: "1px solid #DFE8DF", fontSize: 12 }} /><Area type="monotone" dataKey="income" stroke="#087F5B" strokeWidth={2.5} fill="url(#incomeFill)" /><Area type="monotone" dataKey="expenses" stroke="#fb7185" strokeWidth={2.5} fill="url(#expenseFill)" /></AreaChart></ResponsiveContainer> : <div className="grid h-full place-items-center text-sm text-slate-400">Add a transaction to see your cash flow.</div>}
            </div>
          </section>
          <section className="rounded-2xl border border-slate-100 bg-white p-5 shadow-card sm:p-6">
            <div className="flex items-start justify-between"><div><h2 className="text-sm font-semibold text-slate-900">Spending by category</h2><p className="mt-1 text-xs text-slate-400">{periodLabels[period]}</p></div><CalendarDays size={17} className="text-slate-400" /></div>
            <div className="mt-5 space-y-4">
              {data.categories.length ? data.categories.slice(0, 5).map((category, index) => {
                const total = data.totals.expenseMinor;
                const percent = total ? Math.round(category.amountMinor / total * 100) : 0;
                const colors = ["bg-brand", "bg-emerald-400", "bg-amber-400", "bg-sky-400", "bg-rose-400"];
                return <div key={category.name}><div className="mb-1.5 flex justify-between text-xs"><span className="font-medium text-slate-700">{category.name}</span><span className="text-slate-500">{money(category.amountMinor)} <span className="ml-1 text-slate-400">{percent}%</span></span></div><div className="h-1.5 overflow-hidden rounded-full bg-slate-100"><div className={`h-full rounded-full ${colors[index % colors.length]}`} style={{ width: `${percent}%` }} /></div></div>;
              }) : <div className="grid min-h-40 place-items-center text-center text-sm text-slate-400">Your category insights will show up after your first expense.</div>}
            </div>
            <Link to="/transactions" className="mt-6 inline-flex items-center gap-1 text-xs font-semibold text-brand hover:text-violet-800">View transactions <ArrowRight size={13} /></Link>
          </section>
        </div>

        <section className="grid gap-5 xl:grid-cols-3">
          <article className="rounded-2xl border border-slate-100 bg-white p-5 shadow-card sm:p-6">
            <div className="flex items-start justify-between gap-3">
              <div><h2 className="text-sm font-semibold text-slate-900">Monthly budgets</h2><p className="mt-1 text-xs text-slate-500">{money(data.monthlyOverview.budgets.spentMinor)} spent of {money(data.monthlyOverview.budgets.budgetMinor)}</p></div>
              <span className="grid h-9 w-9 place-items-center rounded-xl bg-surface-elevated text-brand"><Wallet size={17} /></span>
            </div>
            {data.monthlyOverview.budgets.categories.length ? <div className="mt-5 space-y-4">
              {data.monthlyOverview.budgets.categories.slice(0, 4).map((budget) => <div key={budget.category}>
                <div className="mb-1.5 flex justify-between gap-3 text-[11px]"><span className="truncate font-medium text-slate-700">{budget.category}</span><span className={budget.remainingMinor < 0 ? "shrink-0 font-semibold text-rose-600" : "shrink-0 text-slate-500"}>{budget.remainingMinor < 0 ? `${money(-budget.remainingMinor)} over` : `${money(budget.remainingMinor)} left`}</span></div>
                <div className="h-1.5 overflow-hidden rounded-full bg-slate-100"><div className={`h-full rounded-full ${budget.utilizationPercent > 100 ? "bg-rose-500" : "bg-brand"}`} style={{ width: `${Math.min(100, budget.utilizationPercent)}%` }} /></div>
              </div>)}
              {data.monthlyOverview.budgets.unbudgetedSpentMinor > 0 && <p className="text-[10px] text-amber-700">{money(data.monthlyOverview.budgets.unbudgetedSpentMinor)} spent in categories without a budget.</p>}
            </div> : <p className="mt-6 text-xs leading-5 text-slate-500">Set category limits to track spending against your plans.</p>}
            <Link to="/budgets" className="mt-5 inline-flex items-center gap-1 text-xs font-semibold text-brand hover:text-violet-800">Manage budgets <ArrowRight size={13} /></Link>
          </article>

          <article className="rounded-2xl border border-slate-100 bg-white p-5 shadow-card sm:p-6">
            <div className="flex items-start justify-between gap-3">
              <div><h2 className="text-sm font-semibold text-slate-900">Savings goals</h2><p className="mt-1 text-xs text-slate-500">{money(data.monthlyOverview.savings.savedMinor)} saved across {data.monthlyOverview.savings.goals.length} goals</p></div>
              <span className="grid h-9 w-9 place-items-center rounded-xl bg-champagne-100 text-accent"><Target size={17} /></span>
            </div>
            {data.monthlyOverview.savings.goals.length ? <div className="mt-5 space-y-4">
              {data.monthlyOverview.savings.goals.slice(0, 3).map((goal) => <div key={goal.id}>
                <div className="mb-1.5 flex justify-between gap-3 text-[11px]"><span className="truncate font-medium text-slate-700">{goal.title}</span><span className="shrink-0 text-slate-500">{goal.completionPercent}%</span></div>
                <div className="h-1.5 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-accent" style={{ width: `${goal.completionPercent}%` }} /></div>
                <p className="mt-1 text-[10px] text-slate-400">{money(goal.savedMinor)} of {money(goal.targetMinor)}</p>
              </div>)}
            </div> : <p className="mt-6 text-xs leading-5 text-slate-500">Create a savings goal and track every contribution toward it.</p>}
            <Link to="/savings" className="mt-5 inline-flex items-center gap-1 text-xs font-semibold text-brand hover:text-violet-800">View savings goals <ArrowRight size={13} /></Link>
          </article>

          <article className="rounded-2xl border border-slate-100 bg-white p-5 shadow-card sm:p-6">
            <div className="flex items-start justify-between gap-3">
              <div><h2 className="text-sm font-semibold text-slate-900">Split expenses</h2><p className="mt-1 text-xs text-slate-500">{data.monthlyOverview.splits.groups.length} shared groups</p></div>
              <span className="grid h-9 w-9 place-items-center rounded-xl bg-emerald-50 text-emerald-700"><Users size={17} /></span>
            </div>
            <div className="mt-5 grid grid-cols-2 gap-3">
              <div className="rounded-xl bg-slate-50 p-3"><p className="text-[10px] text-slate-500">You owe</p><p className="mt-1 text-sm font-semibold text-rose-600">{money(data.monthlyOverview.splits.youOweMinor)}</p></div>
              <div className="rounded-xl bg-slate-50 p-3"><p className="text-[10px] text-slate-500">Owed to you</p><p className="mt-1 text-sm font-semibold text-emerald-700">{money(data.monthlyOverview.splits.owedToYouMinor)}</p></div>
            </div>
            {data.monthlyOverview.splits.groups.length ? <div className="mt-4 space-y-2">
              {data.monthlyOverview.splits.groups.slice(0, 3).map((group) => <div key={group.id} className="flex justify-between gap-3 text-[11px]"><span className="truncate text-slate-600">{group.name}</span><span className={`shrink-0 font-semibold ${group.balanceMinor < 0 ? "text-rose-600" : group.balanceMinor > 0 ? "text-emerald-700" : "text-slate-500"}`}>{group.balanceMinor < 0 ? `You owe ${money(-group.balanceMinor)}` : group.balanceMinor > 0 ? `Owed ${money(group.balanceMinor)}` : "Settled"}</span></div>)}
            </div> : <p className="mt-4 text-xs leading-5 text-slate-500">Create a group to share rent, utilities, groceries, and food fairly.</p>}
            <Link to="/groups" className="mt-5 inline-flex items-center gap-1 text-xs font-semibold text-brand hover:text-violet-800">Settle up <ArrowRight size={13} /></Link>
          </article>
        </section>

        <section className="flex flex-col justify-between gap-3 rounded-2xl border border-ai/20 bg-ai/10 p-5 sm:flex-row sm:items-center sm:px-6">
          <div className="flex items-start gap-3"><Sparkles size={18} className="mt-0.5 shrink-0 text-ai" /><div><h2 className="text-sm font-semibold text-slate-900">Want a clearer next step?</h2><p className="mt-1 text-xs text-slate-600">Ask about your category budgets, goal progress, or roommate balances using your recorded data.</p></div></div>
          <Link to="/assistant" className="inline-flex shrink-0 items-center gap-1 self-start text-xs font-semibold text-ai hover:underline sm:self-auto">Ask RupeeFlow AI <ArrowRight size={13} /></Link>
        </section>

        <section className="overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-card">
          <div className="flex items-center justify-between px-5 py-5 sm:px-6"><div><h2 className="text-sm font-semibold text-slate-900">Recent transactions</h2><p className="mt-1 text-xs text-slate-400">Your latest money moves</p></div><Link to="/transactions" className="text-xs font-semibold text-brand hover:text-violet-800">See all</Link></div>
          {data.recent.length ? <div className="overflow-x-auto"><table className="w-full min-w-[560px] text-left"><thead><tr className="border-y border-slate-100 bg-slate-50/60 text-[10px] uppercase tracking-[0.12em] text-slate-400"><th className="px-6 py-3 font-medium">Transaction</th><th className="px-4 py-3 font-medium">Category</th><th className="px-4 py-3 font-medium">Date</th><th className="px-6 py-3 text-right font-medium">Amount</th></tr></thead><tbody>{data.recent.slice(0, 5).map((tx) => <tr key={tx.id} className="border-b border-slate-50 last:border-0"><td className="px-6 py-3.5"><div className="flex items-center gap-3"><span className={`grid h-9 w-9 place-items-center rounded-xl ${tx.type === "income" ? "bg-emerald-50 text-emerald-600" : "bg-rose-50 text-rose-500"}`}>{tx.type === "income" ? <ArrowDownLeft size={17} /> : <ArrowUpRight size={17} />}</span><span className="text-xs font-medium text-slate-800">{tx.description}</span></div></td><td className="px-4 py-3.5 text-xs text-slate-500">{tx.category}</td><td className="px-4 py-3.5 text-xs text-slate-500">{new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short" }).format(new Date(tx.occurredAt))}</td><td className={`px-6 py-3.5 text-right text-xs font-semibold ${tx.type === "income" ? "text-emerald-600" : "text-slate-800"}`}>{tx.type === "income" ? "+" : "−"}{money(tx.amountMinor)}</td></tr>)}</tbody></table></div> : <div className="px-6 py-12 text-center"><div className="mx-auto grid h-11 w-11 place-items-center rounded-2xl bg-violet-50 text-brand"><CircleDollarSign size={20} /></div><p className="mt-3 text-sm font-medium text-slate-700">A fresh start looks good on you</p><p className="mt-1 text-xs text-slate-400">Add your first income or expense to see your money picture.</p><Link to="/transactions" className="mt-4 inline-flex items-center gap-2 rounded-lg bg-brand px-3 py-2 text-xs font-semibold text-white"><Plus size={14} /> Add transaction</Link></div>}
        </section>
      </>}
    </div>
  );
}

function MetricCard({ title, value, caption, icon, tone }: { title: string; value: string; caption: string; icon: ReactNode; tone: string }) {
  const styles: Record<string, string> = { green: "bg-emerald-50 text-emerald-600", rose: "bg-rose-50 text-rose-500", violet: "bg-violet-50 text-violet-600", amber: "bg-amber-50 text-amber-600" };
  return <div className="rounded-2xl border border-slate-100 bg-white p-5 shadow-card"><div className="flex items-center justify-between"><span className="text-xs font-medium text-slate-500">{title}</span><span className={`grid h-9 w-9 place-items-center rounded-xl ${styles[tone]}`}>{icon}</span></div><div className="mt-3 text-[26px] font-semibold tracking-tight text-slate-900">{value}</div><div className="mt-1 text-[11px] text-slate-400">{caption}</div></div>;
}
