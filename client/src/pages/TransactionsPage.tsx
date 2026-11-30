import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";
import { ArrowDownLeft, ArrowUpRight, Edit3, Plus, Search, Trash2, X } from "lucide-react";
import { getErrorMessage, http } from "../api/http";

export interface Transaction {
  id: string;
  type: "income" | "expense";
  amountMinor: number;
  category: string;
  description: string;
  paymentMethod?: string;
  occurredAt: string;
  notes?: string;
}

const expenseCategories = ["Food", "Shopping", "Travel", "Education", "Rent", "Electricity", "Healthcare", "Entertainment", "Transportation", "Groceries", "Bills", "Other"];
const incomeCategories = ["Salary", "Freelancing", "Business", "Scholarship", "Investment Returns", "Other Income"];

function toMinorUnits(value: string) {
  if (!/^\d+(\.\d{1,2})?$/.test(value)) return null;
  const [rupees, paise = ""] = value.split(".");
  const minor = Number(rupees) * 100 + Number(paise.padEnd(2, "0"));
  return Number.isSafeInteger(minor) && minor > 0 ? minor : null;
}

export default function TransactionsPage() {
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [modal, setModal] = useState(false);
  const [editing, setEditing] = useState<Transaction | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const [amount, setAmount] = useState("");
  const [type, setType] = useState<"income" | "expense">("expense");
  const [category, setCategory] = useState(expenseCategories[0]);
  const [description, setDescription] = useState("");
  const [occurredAt, setOccurredAt] = useState(new Date().toISOString().slice(0, 10));
  const [paymentMethod, setPaymentMethod] = useState("UPI");
  const [notes, setNotes] = useState("");
  const [deleteId, setDeleteId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const { data } = await http.get<{ transactions: Transaction[] }>("/transactions");
      setTransactions(data.transactions);
    } catch (cause) {
      setError(getErrorMessage(cause));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  function resetForm(item?: Transaction) {
    setEditing(item ?? null);
    setType(item?.type ?? "expense");
    setCategory(item?.category ?? expenseCategories[0]);
    setAmount(item ? (item.amountMinor / 100).toFixed(2) : "");
    setDescription(item?.description ?? "");
    setOccurredAt(item ? new Date(item.occurredAt).toISOString().slice(0, 10) : new Date().toISOString().slice(0, 10));
    setPaymentMethod(item?.paymentMethod ?? "UPI");
    setNotes(item?.notes ?? "");
    setFormError("");
    setModal(true);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const amountMinor = toMinorUnits(amount);
    if (!amountMinor) { setFormError("Enter a valid amount greater than ₹0 (up to 2 decimal places)."); return; }
    setSaving(true);
    setFormError("");
    const payload = { type, amountMinor, category, description, occurredAt: new Date(`${occurredAt}T12:00:00.000Z`).toISOString(), paymentMethod, notes };
    try {
      if (editing) await http.patch(`/transactions/${editing.id}`, payload);
      else await http.post("/transactions", payload);
      setModal(false);
      await load();
    } catch (cause) {
      setFormError(getErrorMessage(cause));
    } finally {
      setSaving(false);
    }
  }

  async function remove(id: string) {
    try {
      await http.delete(`/transactions/${id}`);
      setDeleteId(null);
      await load();
    } catch (cause) {
      setError(getErrorMessage(cause));
      setDeleteId(null);
    }
  }

  const visible = transactions.filter((item) => {
    const text = `${item.description} ${item.category}`.toLowerCase();
    return text.includes(query.toLowerCase()) && (typeFilter === "all" || item.type === typeFilter);
  });
  const formatMoney = (minor: number) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: 2 }).format(minor / 100);

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end"><div><p className="text-xs font-medium text-slate-400">Your financial activity</p><h1 className="mt-2 text-[26px] font-semibold tracking-tight text-slate-900">Transactions</h1><p className="mt-1 text-sm text-slate-500">Everyday money, kept in perspective.</p></div><button onClick={() => resetForm()} className="inline-flex items-center justify-center gap-2 rounded-xl bg-brand px-4 py-3 text-xs font-semibold text-white shadow-sm hover:bg-violet-700"><Plus size={15} /> Add transaction</button></div>
      {error && <div role="alert" className="flex items-center justify-between rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"><span>{error}</span><button onClick={() => void load()} className="font-semibold underline">Try again</button></div>}
      <section className="overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-card">
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <div className="relative max-w-sm flex-1"><Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><input value={query} onChange={(event) => setQuery(event.target.value)} className="form-input pl-9" placeholder="Search transactions" aria-label="Search transactions" /></div>
          <select value={typeFilter} onChange={(event) => setTypeFilter(event.target.value)} className="form-input w-full sm:w-40" aria-label="Filter by transaction type"><option value="all">All activity</option><option value="income">Income</option><option value="expense">Expenses</option></select>
        </div>
        {loading ? <div className="space-y-3 p-5"><div className="skeleton h-12" /><div className="skeleton h-12" /><div className="skeleton h-12" /></div> : visible.length ? <div className="overflow-x-auto"><table className="w-full min-w-[700px] text-left"><thead><tr className="bg-slate-50/70 text-[10px] uppercase tracking-[0.12em] text-slate-400"><th className="px-5 py-3 font-medium">Transaction</th><th className="px-4 py-3 font-medium">Category</th><th className="px-4 py-3 font-medium">Date</th><th className="px-4 py-3 text-right font-medium">Amount</th><th className="px-5 py-3 text-right font-medium">Actions</th></tr></thead><tbody>{visible.map((item) => <tr key={item.id} className="border-t border-slate-50 hover:bg-slate-50/50"><td className="px-5 py-3.5"><div className="flex items-center gap-3"><span className={`grid h-9 w-9 place-items-center rounded-xl ${item.type === "income" ? "bg-emerald-50 text-emerald-600" : "bg-rose-50 text-rose-500"}`}>{item.type === "income" ? <ArrowDownLeft size={17} /> : <ArrowUpRight size={17} />}</span><div><div className="text-xs font-medium text-slate-800">{item.description}</div><div className="mt-0.5 text-[10px] text-slate-400">{item.paymentMethod ?? "—"}</div></div></div></td><td className="px-4 py-3.5 text-xs text-slate-500">{item.category}</td><td className="px-4 py-3.5 text-xs text-slate-500">{new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric" }).format(new Date(item.occurredAt))}</td><td className={`px-4 py-3.5 text-right text-xs font-semibold ${item.type === "income" ? "text-emerald-600" : "text-slate-800"}`}>{item.type === "income" ? "+" : "−"}{formatMoney(item.amountMinor)}</td><td className="px-5 py-3.5"><div className="flex justify-end gap-1"><button onClick={() => resetForm(item)} aria-label={`Edit ${item.description}`} className="rounded-lg p-2 text-slate-400 hover:bg-violet-50 hover:text-brand"><Edit3 size={15} /></button><button onClick={() => setDeleteId(item.id)} aria-label={`Delete ${item.description}`} className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600"><Trash2 size={15} /></button></div></td></tr>)}</tbody></table></div> : <div className="px-6 py-14 text-center"><div className="mx-auto grid h-11 w-11 place-items-center rounded-2xl bg-violet-50 text-brand"><Search size={19} /></div><p className="mt-3 text-sm font-medium text-slate-700">{query || typeFilter !== "all" ? "No transactions match these filters" : "Nothing here just yet"}</p><p className="mt-1 text-xs text-slate-400">{query || typeFilter !== "all" ? "Try another search or filter." : "Add a transaction and start building your financial picture."}</p>{!query && typeFilter === "all" && <button onClick={() => resetForm()} className="mt-4 text-xs font-semibold text-brand">Add your first transaction</button>}</div>}
      </section>

      {modal && <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-slate-950/45 p-4" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setModal(false); }}><section role="dialog" aria-modal="true" aria-labelledby="transaction-title" className="my-auto w-full max-w-lg rounded-2xl bg-white p-5 shadow-2xl sm:p-7"><div className="flex items-start justify-between"><div><h2 id="transaction-title" className="text-lg font-semibold text-slate-900">{editing ? "Edit transaction" : "Add a transaction"}</h2><p className="mt-1 text-xs text-slate-400">A clear record makes for a calmer money picture.</p></div><button onClick={() => setModal(false)} aria-label="Close" className="rounded-lg p-2 text-slate-400 hover:bg-slate-100"><X size={18} /></button></div>
        {formError && <div role="alert" className="mt-4 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">{formError}</div>}
        <form onSubmit={submit} className="mt-5 space-y-4"><div className="grid grid-cols-2 rounded-xl bg-slate-100 p-1">{(["expense", "income"] as const).map((value) => <button type="button" key={value} onClick={() => { setType(value); setCategory(value === "income" ? incomeCategories[0] : expenseCategories[0]); }} className={`rounded-lg py-2.5 text-xs font-semibold capitalize ${type === value ? "bg-white text-slate-900 shadow-sm" : "text-slate-500"}`}>{value}</button>)}</div>
          <label className="block text-xs font-medium text-slate-700">Amount (₹)<input required inputMode="decimal" value={amount} onChange={(event) => setAmount(event.target.value)} className="form-input mt-2" placeholder="0.00" /></label>
          <div className="grid gap-4 sm:grid-cols-2"><label className="block text-xs font-medium text-slate-700">Category<select value={category} onChange={(event) => setCategory(event.target.value)} className="form-input mt-2">{(type === "income" ? incomeCategories : expenseCategories).map((value) => <option key={value}>{value}</option>)}</select></label><label className="block text-xs font-medium text-slate-700">Date<input required type="date" value={occurredAt} onChange={(event) => setOccurredAt(event.target.value)} className="form-input mt-2" /></label></div>
          <label className="block text-xs font-medium text-slate-700">Description<input required maxLength={120} value={description} onChange={(event) => setDescription(event.target.value)} className="form-input mt-2" placeholder="What was this for?" /></label>
          <div className="grid gap-4 sm:grid-cols-2"><label className="block text-xs font-medium text-slate-700">Payment method<select value={paymentMethod} onChange={(event) => setPaymentMethod(event.target.value)} className="form-input mt-2">{["UPI", "Cash", "Debit card", "Credit card", "Bank transfer", "Other"].map((value) => <option key={value}>{value}</option>)}</select></label><label className="block text-xs font-medium text-slate-700">Note <span className="font-normal text-slate-400">optional</span><input maxLength={300} value={notes} onChange={(event) => setNotes(event.target.value)} className="form-input mt-2" placeholder="Add a note" /></label></div>
          <button disabled={saving} className="mt-2 w-full rounded-xl bg-brand py-3 text-xs font-semibold text-white hover:bg-violet-700 disabled:opacity-60">{saving ? "Saving…" : editing ? "Save changes" : "Save transaction"}</button>
        </form></section></div>}
      {deleteId && <div className="fixed inset-0 z-[60] grid place-items-center bg-slate-950/45 p-4"><section role="alertdialog" aria-modal="true" className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl"><h2 className="text-base font-semibold text-slate-900">Delete this transaction?</h2><p className="mt-2 text-sm leading-6 text-slate-500">This will permanently remove the transaction from your records.</p><div className="mt-6 flex justify-end gap-2"><button onClick={() => setDeleteId(null)} className="rounded-lg border border-slate-200 px-4 py-2.5 text-xs font-semibold text-slate-600">Keep it</button><button onClick={() => void remove(deleteId)} className="rounded-lg bg-rose-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-rose-700">Delete</button></div></section></div>}
    </div>
  );
}
