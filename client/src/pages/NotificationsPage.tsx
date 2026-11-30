import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import type { ReactNode } from "react";
import { AlertCircle, Bell, CalendarClock, Check, CheckCheck, Clock3 } from "lucide-react";
import { useAuth } from "../auth/AuthContext";
import { getErrorMessage, http } from "../api/http";

interface Bill {
  id: string;
  title: string;
  category: string;
  amountMinor: number;
  paidMinor: number;
  dueDate: string;
  recurrence: "none" | "monthly";
  status: "pending" | "partial" | "paid";
}

type Filter = "all" | "unread" | "overdue" | "upcoming";
const money = (minor: number) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(minor / 100);
const dateFormatter = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric" });
const storageKey = (userId: string) => `finbuddy-read-notifications:${userId}`;

function dayKey(value: string | Date) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date(value));
  const get = (type: string) => Number(parts.find((part) => part.type === type)?.value);
  return Date.UTC(get("year"), get("month") - 1, get("day"));
}

function daysUntil(dueDate: string) {
  return Math.round((dayKey(dueDate) - dayKey(new Date())) / 86_400_000);
}

export default function NotificationsPage() {
  const { user } = useAuth();
  const [bills, setBills] = useState<Bill[]>([]);
  const [readIds, setReadIds] = useState<Set<string>>(new Set());
  const [filter, setFilter] = useState<Filter>("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!user) return;
    let active = true;
    setLoading(true);
    setError("");
    try {
      const saved = localStorage.getItem(storageKey(user.id));
      const parsed: unknown = saved ? JSON.parse(saved) : [];
      if (!Array.isArray(parsed) || parsed.some((item) => typeof item !== "string")) {
        throw new Error("Saved notification preferences are invalid.");
      }
      setReadIds(new Set(parsed));
    } catch (cause) {
      setError(getErrorMessage(cause));
    }

    http.get<{ bills: Bill[] }>("/student/bills")
      .then(({ data }) => { if (active) setBills(data.bills); })
      .catch((cause: unknown) => { if (active) setError(getErrorMessage(cause)); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [user]);

  const notifications = useMemo(() => bills
    .filter((bill) => bill.status !== "paid")
    .map((bill) => {
      const days = daysUntil(bill.dueDate);
      return {
        id: `${bill.id}:${dayKey(bill.dueDate)}`,
        bill,
        days,
        remainingMinor: bill.amountMinor - bill.paidMinor,
        read: readIds.has(`${bill.id}:${dayKey(bill.dueDate)}`),
      };
    })
    .sort((a, b) => a.days - b.days), [bills, readIds]);

  const unreadCount = notifications.filter((item) => !item.read).length;
  const visible = notifications.filter((item) => {
    if (filter === "unread") return !item.read;
    if (filter === "overdue") return item.days < 0;
    if (filter === "upcoming") return item.days >= 0;
    return true;
  });

  function saveReadIds(next: Set<string>) {
    if (!user) return;
    try {
      localStorage.setItem(storageKey(user.id), JSON.stringify([...next]));
      setReadIds(next);
      setError("");
    } catch (cause) {
      setError(getErrorMessage(cause));
    }
  }

  function markRead(id: string) {
    saveReadIds(new Set(readIds).add(id));
  }

  function markAllRead() {
    saveReadIds(new Set([...readIds, ...notifications.map((item) => item.id)]));
  }

  return (
    <div className="mx-auto max-w-4xl space-y-7">
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-medium uppercase tracking-[0.16em] text-brand">Reminders</p>
          <h1 className="mt-2 flex items-center gap-2 text-[26px] font-semibold tracking-tight text-slate-900"><Bell size={23} strokeWidth={1.8} /> Notifications</h1>
          <p className="mt-1 text-sm text-slate-500">Stay on top of your recorded college and hostel bills.</p>
        </div>
        {unreadCount > 0 && <button type="button" onClick={markAllRead} className="inline-flex items-center gap-2 self-start rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 sm:self-auto"><CheckCheck size={15} /> Mark all read</button>}
      </header>

      <div className="grid gap-3 sm:grid-cols-3">
        <SummaryCard icon={<Bell size={17} />} label="Unread" value={unreadCount} />
        <SummaryCard icon={<AlertCircle size={17} />} label="Overdue" value={notifications.filter((item) => item.days < 0).length} />
        <SummaryCard icon={<CalendarClock size={17} />} label="Upcoming" value={notifications.filter((item) => item.days >= 0).length} />
      </div>

      <section className="overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-card">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4 sm:px-6">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Payment reminders</h2>
            <p className="mt-1 text-xs text-slate-500">Based on due dates and unpaid balances in Student Mode.</p>
          </div>
          <label className="sr-only" htmlFor="notification-filter">Filter notifications</label>
          <select id="notification-filter" value={filter} onChange={(event) => setFilter(event.target.value as Filter)} className="form-input w-auto py-2">
            <option value="all">All</option>
            <option value="unread">Unread</option>
            <option value="overdue">Overdue</option>
            <option value="upcoming">Upcoming</option>
          </select>
        </div>

        {error && <p role="alert" className="m-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700">{error}</p>}
        {loading ? <div className="space-y-3 p-5"><div className="skeleton h-16" /><div className="skeleton h-16" /><div className="skeleton h-16" /></div> : visible.length ? (
          <div className="divide-y divide-slate-100">
            {visible.map(({ id, bill, days, remainingMinor, read }) => {
              const overdue = days < 0;
              const dueToday = days === 0;
              return (
                <article key={id} className={`flex items-start gap-3 px-5 py-4 transition sm:px-6 ${read ? "" : "bg-slate-50/60"}`}>
                  <span className={`mt-0.5 grid h-10 w-10 shrink-0 place-items-center rounded-xl ${overdue ? "bg-rose-50 text-rose-600" : dueToday ? "bg-amber-50 text-amber-600" : "bg-surface-elevated text-brand"}`}>
                    {overdue ? <AlertCircle size={18} /> : dueToday ? <Clock3 size={18} /> : <CalendarClock size={18} />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-xs font-semibold text-slate-800">{bill.title}</h3>
                      {!read && <span className="rounded-full bg-brand/10 px-2 py-0.5 text-[9px] font-semibold text-brand">New</span>}
                    </div>
                    <p className={`mt-1 text-[11px] font-medium ${overdue ? "text-rose-600" : dueToday ? "text-amber-700" : "text-slate-500"}`}>
                      {overdue ? `Overdue by ${Math.abs(days)} ${Math.abs(days) === 1 ? "day" : "days"}` : dueToday ? "Due today" : `Due in ${days} ${days === 1 ? "day" : "days"}`}
                      {" · "}{dateFormatter.format(new Date(bill.dueDate))}
                    </p>
                    <p className="mt-1 text-[10px] text-slate-400">{bill.category}{bill.recurrence === "monthly" ? " · Monthly" : ""}{bill.status === "partial" ? " · Partially paid" : ""}</p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-xs font-semibold text-slate-800">{money(remainingMinor)}</p>
                    {!read && <button type="button" onClick={() => markRead(id)} className="mt-1 inline-flex items-center gap-1 text-[10px] font-semibold text-brand hover:underline"><Check size={12} /> Mark read</button>}
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <div className="px-6 py-12 text-center">
            <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-surface-elevated text-brand"><Check size={21} /></span>
            <p className="mt-3 text-sm font-semibold text-slate-800">{notifications.length ? "No reminders match this filter" : "You’re all caught up"}</p>
            <p className="mt-1 text-xs text-slate-500">{notifications.length ? "Try another filter to see your bill reminders." : "Add a college or hostel bill in Student Mode to get due-date reminders here."}</p>
            <Link to="/student" className="mt-4 inline-flex rounded-xl bg-brand px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-brand-hover">Open Student Mode</Link>
          </div>
        )}
      </section>
      <p className="text-[11px] leading-5 text-slate-400">These are in-app reminders based on bills you have recorded. They do not send push notifications or email.</p>
    </div>
  );
}

function SummaryCard({ icon, label, value }: { icon: ReactNode; label: string; value: number }) {
  return <div className="flex items-center gap-3 rounded-2xl border border-slate-100 bg-white p-4 shadow-card"><span className="grid h-9 w-9 place-items-center rounded-xl bg-surface-elevated text-brand">{icon}</span><div><p className="text-[10px] font-medium text-slate-500">{label}</p><p className="mt-0.5 text-lg font-semibold text-slate-900">{value.toLocaleString("en-IN")}</p></div></div>;
}
