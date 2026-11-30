import { useCallback, useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import {
  ArrowDownLeft, ArrowUpRight, BadgeIndianRupee, BookOpen, CalendarDays, Check,
  CircleAlert, Download, GraduationCap, Home, Plus, Printer, Save, Sparkles, Utensils, Wallet, X,
} from "lucide-react";
import type { ReactNode } from "react";
import { getErrorMessage, http } from "../api/http";
import { useAuth } from "../auth/AuthContext";

const expenseCategories = [
  "College Fees", "Semester Fees", "Examination Fees", "Books", "Stationery", "Printing and Photocopy",
  "Laboratory Fees", "Certifications", "Online Courses", "Project Expenses", "College Events",
  "Hostel Rent", "Room Rent", "Electricity Bill", "Water Bill", "Wi-Fi", "Laundry", "Mess Charges",
  "Maintenance", "Security Deposit", "Breakfast", "Lunch", "Dinner", "Snacks", "Tea and Coffee",
  "Groceries", "Online Food Orders", "Canteen Expenses", "Transportation", "Personal", "Entertainment",
];
const incomeCategories = ["Parents Allowance", "Part-time Job", "Scholarship", "Other Income"];
const billCategories = ["College Fees", "Semester Fees", "Examination Fees", "Laboratory Fees", "Hostel Rent", "Room Rent", "Electricity Bill", "Water Bill", "Wi-Fi", "Mess Charges", "Other"];
const planCategories = ["Hostel & PG", "Food", "Transportation", "College expenses", "Personal", "Emergency savings", "Entertainment", "Buffer"];

interface StudentProfile {
  id: string;
  studentName: string;
  collegeName: string;
  course: string;
  branch: string;
  academicYear: string;
  semester: string;
  livingArrangement: "Hostel" | "PG" | "Day Scholar";
  monthlyAllowanceMinor: number;
  dailySpendingLimitMinor: number;
  scholarshipInfo: string;
  emergencyContactName: string;
  emergencyContactPhone: string;
}

interface Allocation { category: string; amountMinor: number }
interface StudentTransaction {
  id: string;
  type: "income" | "expense";
  amountMinor: number;
  category: string;
  description: string;
  occurredAt: string;
}
interface StudentBill {
  id: string;
  title: string;
  category: string;
  amountMinor: number;
  paidMinor: number;
  dueDate: string;
  recurrence: "none" | "monthly";
  status: "pending" | "partial" | "paid";
}
interface StudentSavingsGoal {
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
interface StudentDashboard {
  period: { start: string; end: string };
  profile: StudentProfile & { allocationPlan: Allocation[] };
  totals: {
    monthlyAllowanceMinor: number;
    incomeMinor: number;
    expenseMinor: number;
    availablePocketMoneyMinor: number;
    allowanceUsedPercent: number;
    dailySpentMinor: number;
    weeklySpentMinor: number;
    dailyLimitMinor: number;
    dailyLimitRemainingMinor: number;
    foodExpenseMinor: number;
    collegeExpenseMinor: number;
    hostelExpenseMinor: number;
    pendingCollegeFeesMinor: number;
    pendingHostelBillsMinor: number;
  };
  categories: { name: string; amountMinor: number }[];
  incomeSources: { name: string; amountMinor: number }[];
  plan: Allocation[];
  recommendedPlan: Allocation[];
  insight: string;
  upcomingPayments: { id: string; title: string; category: string; remainingMinor: number; dueDate: string }[];
  savingsGoals: StudentSavingsGoal[];
  recent: StudentTransaction[];
}

interface ProfileForm {
  studentName: string;
  collegeName: string;
  course: string;
  branch: string;
  academicYear: string;
  semester: string;
  livingArrangement: "Hostel" | "PG" | "Day Scholar";
  monthlyAllowance: string;
  dailyLimit: string;
  scholarshipInfo: string;
  emergencyContactName: string;
  emergencyContactPhone: string;
}

const blankProfile = (name = ""): ProfileForm => ({
  studentName: name,
  collegeName: "",
  course: "",
  branch: "",
  academicYear: "",
  semester: "",
  livingArrangement: "Hostel",
  monthlyAllowance: "",
  dailyLimit: "",
  scholarshipInfo: "",
  emergencyContactName: "",
  emergencyContactPhone: "",
});

function parseMinorUnits(value: string, allowZero = false) {
  if (!/^\d+(\.\d{1,2})?$/.test(value)) return null;
  const [rupees, paise = ""] = value.split(".");
  const minor = Number(rupees) * 100 + Number(paise.padEnd(2, "0"));
  return Number.isSafeInteger(minor) && (allowZero ? minor >= 0 : minor > 0) ? minor : null;
}

const money = (minor: number) => new Intl.NumberFormat("en-IN", {
  style: "currency", currency: "INR", maximumFractionDigits: 0,
}).format(minor / 100);

function fromMinorUnits(minor: number) {
  return (minor / 100).toFixed(2);
}

export default function StudentModePage() {
  const { user } = useAuth();
  const [profile, setProfile] = useState<StudentProfile | null>(null);
  const [dashboard, setDashboard] = useState<StudentDashboard | null>(null);
  const [bills, setBills] = useState<StudentBill[]>([]);
  const [profileForm, setProfileForm] = useState<ProfileForm>(() => blankProfile(user?.name));
  const [editingProfile, setEditingProfile] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [profileError, setProfileError] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);
  const [planValues, setPlanValues] = useState<Record<string, string>>({});
  const [planError, setPlanError] = useState("");
  const [savingPlan, setSavingPlan] = useState(false);
  const [transactionOpen, setTransactionOpen] = useState(false);
  const [transactionType, setTransactionType] = useState<"income" | "expense">("expense");
  const [transactionAmount, setTransactionAmount] = useState("");
  const [transactionCategory, setTransactionCategory] = useState("Breakfast");
  const [transactionDescription, setTransactionDescription] = useState("");
  const [transactionDate, setTransactionDate] = useState(new Date().toISOString().slice(0, 10));
  const [transactionError, setTransactionError] = useState("");
  const [savingTransaction, setSavingTransaction] = useState(false);
  const [billOpen, setBillOpen] = useState(false);
  const [billTitle, setBillTitle] = useState("");
  const [billCategory, setBillCategory] = useState("College Fees");
  const [billAmount, setBillAmount] = useState("");
  const [billDueDate, setBillDueDate] = useState(new Date().toISOString().slice(0, 10));
  const [billRecurrence, setBillRecurrence] = useState<"none" | "monthly">("none");
  const [billError, setBillError] = useState("");
  const [savingBill, setSavingBill] = useState(false);
  const [goalOpen, setGoalOpen] = useState(false);
  const [goalTitle, setGoalTitle] = useState("");
  const [goalTarget, setGoalTarget] = useState("");
  const [goalDeadline, setGoalDeadline] = useState("");
  const [goalError, setGoalError] = useState("");
  const [savingGoal, setSavingGoal] = useState(false);
  const [goalContributions, setGoalContributions] = useState<Record<string, string>>({});
  const [savingContribution, setSavingContribution] = useState<string | null>(null);
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState("");
  const [asking, setAsking] = useState(false);
  const [reportError, setReportError] = useState("");

  const reload = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const { data: profileData } = await http.get<{ profile: StudentProfile | null }>("/student/profile");
      setProfile(profileData.profile);
      if (!profileData.profile) {
        setDashboard(null);
        setBills([]);
        setProfileForm(blankProfile(user?.name));
        return;
      }
      const [dashboardResponse, billsResponse] = await Promise.all([
        http.get<StudentDashboard>("/student/dashboard"),
        http.get<{ bills: StudentBill[] }>("/student/bills"),
      ]);
      setDashboard(dashboardResponse.data);
      setBills(billsResponse.data.bills);
    } catch (cause) {
      setError(getErrorMessage(cause));
    } finally {
      setLoading(false);
    }
  }, [user?.name]);

  useEffect(() => { void reload(); }, [reload]);

  useEffect(() => {
    if (!profile) return;
    setProfileForm({
      studentName: profile.studentName,
      collegeName: profile.collegeName,
      course: profile.course,
      branch: profile.branch,
      academicYear: profile.academicYear,
      semester: profile.semester,
      livingArrangement: profile.livingArrangement,
      monthlyAllowance: fromMinorUnits(profile.monthlyAllowanceMinor),
      dailyLimit: fromMinorUnits(profile.dailySpendingLimitMinor),
      scholarshipInfo: profile.scholarshipInfo,
      emergencyContactName: profile.emergencyContactName,
      emergencyContactPhone: profile.emergencyContactPhone,
    });
  }, [profile]);

  useEffect(() => {
    if (!dashboard) return;
    setPlanValues(Object.fromEntries(dashboard.plan.map((item) => [item.category, fromMinorUnits(item.amountMinor)])));
  }, [dashboard]);

  const dailyUsage = useMemo(() => {
    if (!dashboard?.totals.dailyLimitMinor) return 0;
    return Math.min(100, Math.round(dashboard.totals.dailySpentMinor / dashboard.totals.dailyLimitMinor * 100));
  }, [dashboard]);

  function changeProfile(field: keyof ProfileForm, value: string) {
    setProfileForm((current) => ({ ...current, [field]: value }));
  }

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const monthlyAllowanceMinor = parseMinorUnits(profileForm.monthlyAllowance);
    const dailySpendingLimitMinor = parseMinorUnits(profileForm.dailyLimit || "0", true);
    if (monthlyAllowanceMinor === null || dailySpendingLimitMinor === null) {
      setProfileError("Enter valid allowance and daily limit amounts (up to two decimal places).");
      return;
    }
    setSavingProfile(true);
    setProfileError("");
    try {
      await http.put("/student/profile", {
        studentName: profileForm.studentName,
        collegeName: profileForm.collegeName,
        course: profileForm.course,
        branch: profileForm.branch,
        academicYear: profileForm.academicYear,
        semester: profileForm.semester,
        livingArrangement: profileForm.livingArrangement,
        monthlyAllowanceMinor,
        dailySpendingLimitMinor,
        scholarshipInfo: profileForm.scholarshipInfo,
        emergencyContactName: profileForm.emergencyContactName,
        emergencyContactPhone: profileForm.emergencyContactPhone,
      });
      setEditingProfile(false);
      await reload();
    } catch (cause) {
      setProfileError(getErrorMessage(cause));
    } finally {
      setSavingProfile(false);
    }
  }

  async function savePlan(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!dashboard) return;
    const plan = planCategories.map((category) => ({
      category,
      amountMinor: parseMinorUnits(planValues[category] ?? "0", true),
    }));
    if (plan.some((item) => item.amountMinor === null)) {
      setPlanError("Use valid amounts with no more than two decimal places.");
      return;
    }
    const total = plan.reduce((sum, item) => sum + (item.amountMinor ?? 0), 0);
    if (total > dashboard.totals.monthlyAllowanceMinor) {
      setPlanError("Your plan cannot exceed your monthly allowance.");
      return;
    }
    setSavingPlan(true);
    setPlanError("");
    try {
      await http.patch("/student/plan", {
        plan: plan.map((item) => ({ category: item.category, amountMinor: item.amountMinor })),
      });
      await reload();
    } catch (cause) {
      setPlanError(getErrorMessage(cause));
    } finally {
      setSavingPlan(false);
    }
  }

  function openTransaction(type: "income" | "expense") {
    setTransactionType(type);
    setTransactionCategory(type === "income" ? incomeCategories[0] : expenseCategories[0]);
    setTransactionAmount("");
    setTransactionDescription("");
    setTransactionDate(new Date().toISOString().slice(0, 10));
    setTransactionError("");
    setTransactionOpen(true);
  }

  async function saveTransaction(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const amountMinor = parseMinorUnits(transactionAmount);
    if (amountMinor === null) {
      setTransactionError("Enter a valid amount greater than ₹0.");
      return;
    }
    setSavingTransaction(true);
    setTransactionError("");
    try {
      await http.post("/student/transactions", {
        type: transactionType,
        category: transactionCategory,
        amountMinor,
        description: transactionDescription,
        occurredAt: new Date(`${transactionDate}T12:00:00.000Z`).toISOString(),
        paymentMethod: "UPI",
      });
      setTransactionOpen(false);
      await reload();
    } catch (cause) {
      setTransactionError(getErrorMessage(cause));
    } finally {
      setSavingTransaction(false);
    }
  }

  async function saveBill(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const amountMinor = parseMinorUnits(billAmount);
    if (amountMinor === null) {
      setBillError("Enter a valid bill amount greater than ₹0.");
      return;
    }
    setSavingBill(true);
    setBillError("");
    try {
      await http.post("/student/bills", {
        title: billTitle,
        category: billCategory,
        amountMinor,
        dueDate: new Date(`${billDueDate}T12:00:00.000Z`).toISOString(),
        recurrence: billRecurrence,
      });
      setBillOpen(false);
      setBillTitle("");
      setBillAmount("");
      await reload();
    } catch (cause) {
      setBillError(getErrorMessage(cause));
    } finally {
      setSavingBill(false);
    }
  }

  async function markBillPaid(bill: StudentBill) {
    setError("");
    try {
      await http.patch(`/student/bills/${bill.id}`, { paidMinor: bill.amountMinor });
      await reload();
    } catch (cause) {
      setError(getErrorMessage(cause));
    }
  }

  async function saveGoal(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const targetMinor = parseMinorUnits(goalTarget);
    if (targetMinor === null) {
      setGoalError("Enter a valid savings target greater than ₹0.");
      return;
    }
    setSavingGoal(true);
    setGoalError("");
    try {
      await http.post("/student/goals", {
        title: goalTitle,
        targetMinor,
        ...(goalDeadline ? { deadline: new Date(`${goalDeadline}T12:00:00.000Z`).toISOString() } : {}),
      });
      setGoalOpen(false);
      setGoalTitle("");
      setGoalTarget("");
      setGoalDeadline("");
      await reload();
    } catch (cause) {
      setGoalError(getErrorMessage(cause));
    } finally {
      setSavingGoal(false);
    }
  }

  async function contributeToGoal(goal: StudentSavingsGoal) {
    const amountMinor = parseMinorUnits(goalContributions[goal.id] ?? "");
    if (amountMinor === null) {
      setGoalError("Enter a valid contribution greater than ₹0.");
      return;
    }
    setSavingContribution(goal.id);
    setGoalError("");
    try {
      await http.post(`/student/goals/${goal.id}/contributions`, { amountMinor });
      setGoalContributions((current) => ({ ...current, [goal.id]: "" }));
      await reload();
    } catch (cause) {
      setGoalError(getErrorMessage(cause));
    } finally {
      setSavingContribution(null);
    }
  }

  async function askAssistant(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setAsking(true);
    setAnswer("");
    try {
      const { data } = await http.post<{ answer: string }>("/student/assistant", { question });
      setAnswer(data.answer);
    } catch (cause) {
      setAnswer(getErrorMessage(cause));
    } finally {
      setAsking(false);
    }
  }

  function downloadMonthlyReport() {
    if (!dashboard) return;
    const rows = makeStudentReportRows(dashboard, bills);
    const csv = `\uFEFF${rows.map((row) => row.map(csvCell).join(",")).join("\r\n")}`;
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `rupeeflow-student-report-${dashboard.period.start.slice(0, 7)}.csv`;
    document.body.append(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    setReportError("");
  }

  function printMonthlyReport() {
    if (!dashboard) return;
    const reportWindow = window.open("", "_blank");
    if (!reportWindow) {
      setReportError("Allow pop-ups to open the printable report, then choose Save as PDF.");
      return;
    }
    reportWindow.opener = null;
    const rows = makeStudentReportRows(dashboard, bills);
    const tableRows = rows.map((row) => `<tr>${row.map((cell) => `<td>${escapeHtml(String(cell))}</td>`).join("")}</tr>`).join("");
    reportWindow.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>RupeeFlow AI student report</title><style>
      body{font:14px Arial,sans-serif;color:#172033;margin:32px}h1{font-size:22px}p{color:#64748b}table{border-collapse:collapse;width:100%;margin-top:24px}td{border:1px solid #dbe1ea;padding:8px;text-align:left;white-space:pre-wrap}tr:first-child td{font-weight:bold;background:#f1f3f8}@media print{body{margin:12mm}}
      </style></head><body><h1>RupeeFlow AI — Student monthly report</h1><p>Recorded financial activity and student expenses. Save this print view as PDF.</p><table>${tableRows}</table></body></html>`);
    reportWindow.document.close();
    window.setTimeout(() => {
      reportWindow.focus();
      reportWindow.print();
    }, 100);
    setReportError("");
  }

  const profileFormVisible = !profile || editingProfile;
  const outstandingBills = bills.filter((bill) => bill.status !== "paid");

  return (
    <div className="space-y-7">
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full bg-violet-50 px-3 py-1.5 text-[11px] font-semibold text-violet-700"><GraduationCap size={15} /> STUDENT MODE</div>
          <h1 className="mt-3 text-[26px] font-semibold tracking-tight text-slate-900">Your campus finances<span className="text-brand">.</span></h1>
          <p className="mt-1 text-sm text-slate-500">Pocket money, college costs, and the little things in between.</p>
        </div>
        {profile && !profileFormVisible && <div className="flex flex-wrap gap-2">
          <button onClick={downloadMonthlyReport} className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"><Download size={15} /> CSV report</button>
          <button onClick={printMonthlyReport} className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"><Printer size={15} /> Print / PDF</button>
          <button onClick={() => openTransaction("income")} className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"><ArrowDownLeft size={15} className="text-emerald-600" /> Money received</button>
          <button onClick={() => openTransaction("expense")} className="inline-flex items-center gap-2 rounded-xl bg-brand px-4 py-3 text-xs font-semibold text-white shadow-sm hover:bg-violet-700"><Plus size={15} /> Add expense</button>
        </div>}
      </header>

      {error && <div role="alert" className="flex items-center justify-between rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"><span>{error}</span><button onClick={() => void reload()} className="font-semibold underline">Try again</button></div>}
      {reportError && <p role="alert" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-800">{reportError}</p>}
      {loading && <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"><div className="skeleton h-32" /><div className="skeleton h-32" /><div className="skeleton h-32" /><div className="skeleton h-32" /></div>}

      {!loading && profileFormVisible && <section className="rounded-2xl border border-slate-100 bg-white p-5 shadow-card sm:p-7">
        <div className="mb-6 flex items-start justify-between gap-4"><div><h2 className="text-lg font-semibold text-slate-900">{profile ? "Update your student profile" : "Set up your student profile"}</h2><p className="mt-1 text-sm text-slate-500">Your profile personalizes your allowance overview and student expense insights.</p></div><GraduationCap size={22} className="text-brand" /></div>
        {profileError && <p role="alert" className="mb-4 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{profileError}</p>}
        <form onSubmit={saveProfile} className="grid gap-4 sm:grid-cols-2">
          <Field label="Student name"><input required maxLength={80} value={profileForm.studentName} onChange={(event) => changeProfile("studentName", event.target.value)} className="form-input mt-2" /></Field>
          <Field label="College name"><input required maxLength={120} value={profileForm.collegeName} onChange={(event) => changeProfile("collegeName", event.target.value)} className="form-input mt-2" placeholder="Your college or university" /></Field>
          <Field label="Course"><input required maxLength={80} value={profileForm.course} onChange={(event) => changeProfile("course", event.target.value)} className="form-input mt-2" placeholder="e.g. B.Tech" /></Field>
          <Field label="Branch"><input required maxLength={80} value={profileForm.branch} onChange={(event) => changeProfile("branch", event.target.value)} className="form-input mt-2" placeholder="e.g. Computer Science" /></Field>
          <Field label="Academic year"><input required maxLength={32} value={profileForm.academicYear} onChange={(event) => changeProfile("academicYear", event.target.value)} className="form-input mt-2" placeholder="e.g. 2nd year" /></Field>
          <Field label="Semester"><input required maxLength={32} value={profileForm.semester} onChange={(event) => changeProfile("semester", event.target.value)} className="form-input mt-2" placeholder="e.g. Semester 3" /></Field>
          <Field label="Living arrangement"><select value={profileForm.livingArrangement} onChange={(event) => changeProfile("livingArrangement", event.target.value)} className="form-input mt-2"><option>Hostel</option><option>PG</option><option>Day Scholar</option></select></Field>
          <Field label="Monthly allowance (₹)"><input required inputMode="decimal" value={profileForm.monthlyAllowance} onChange={(event) => changeProfile("monthlyAllowance", event.target.value)} className="form-input mt-2" placeholder="10000" /></Field>
          <Field label="Daily spending limit (₹)"><input inputMode="decimal" value={profileForm.dailyLimit} onChange={(event) => changeProfile("dailyLimit", event.target.value)} className="form-input mt-2" placeholder="Leave 0 for no limit" /></Field>
          <Field label="Scholarship information"><input maxLength={300} value={profileForm.scholarshipInfo} onChange={(event) => changeProfile("scholarshipInfo", event.target.value)} className="form-input mt-2" placeholder="Optional" /></Field>
          <Field label="Emergency contact name (optional)"><input maxLength={80} value={profileForm.emergencyContactName} onChange={(event) => changeProfile("emergencyContactName", event.target.value)} className="form-input mt-2" /></Field>
          <Field label="Emergency contact phone (optional)"><input type="tel" maxLength={24} value={profileForm.emergencyContactPhone} onChange={(event) => changeProfile("emergencyContactPhone", event.target.value)} className="form-input mt-2" /></Field>
          <div className="flex flex-wrap justify-end gap-2 pt-2 sm:col-span-2">
            {profile && <button type="button" onClick={() => setEditingProfile(false)} className="rounded-xl border border-slate-200 px-4 py-3 text-xs font-semibold text-slate-600">Cancel</button>}
            <button disabled={savingProfile} className="inline-flex items-center gap-2 rounded-xl bg-brand px-5 py-3 text-xs font-semibold text-white hover:bg-violet-700 disabled:opacity-60"><Save size={14} />{savingProfile ? "Saving…" : "Save student profile"}</button>
          </div>
        </form>
      </section>}

      {!loading && profile && dashboard && !profileFormVisible && <>
        <section className="flex flex-col justify-between gap-4 rounded-2xl bg-gradient-to-r from-[#211944] via-[#39286e] to-[#5945ae] p-5 text-white shadow-card sm:flex-row sm:items-center sm:p-6">
          <div className="flex items-start gap-4"><span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-white/10"><GraduationCap size={22} /></span><div><h2 className="font-semibold">{profile.studentName}</h2><p className="mt-1 text-xs text-violet-100/80">{profile.course} · {profile.branch} · {profile.academicYear}, {profile.semester}</p><p className="mt-1 text-xs text-violet-100/70">{profile.collegeName} · {profile.livingArrangement}</p></div></div>
          <button onClick={() => setEditingProfile(true)} className="self-start rounded-lg border border-white/20 px-3 py-2 text-xs font-medium text-white hover:bg-white/10 sm:self-auto">Edit profile</button>
        </section>

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <MetricCard title="Available pocket money" value={money(dashboard.totals.availablePocketMoneyMinor)} caption="Logged income minus spending" icon={<Wallet size={17} />} tone="violet" />
          <MetricCard title="Monthly allowance" value={money(dashboard.totals.monthlyAllowanceMinor)} caption={`${dashboard.totals.allowanceUsedPercent}% used this month`} icon={<BadgeIndianRupee size={17} />} tone="green" />
          <MetricCard title="Spent this month" value={money(dashboard.totals.expenseMinor)} caption={`of ${money(dashboard.totals.monthlyAllowanceMinor)} allowance`} icon={<ArrowUpRight size={17} />} tone="rose" />
          <MetricCard title="Spent today" value={money(dashboard.totals.dailySpentMinor)} caption={dashboard.totals.dailyLimitMinor ? `${dailyUsage}% of daily limit used` : "Set a daily limit in your profile"} icon={<CalendarDays size={17} />} tone="amber" />
        </div>

        <div className="grid gap-5 xl:grid-cols-[1.25fr_0.75fr]">
          <section className="rounded-2xl border border-slate-100 bg-white p-5 shadow-card sm:p-6">
            <div className="flex items-start justify-between"><div><h2 className="text-sm font-semibold text-slate-900">Your student spending</h2><p className="mt-1 text-xs text-slate-400">Logged expenses this month</p></div><button onClick={() => openTransaction("expense")} className="text-xs font-semibold text-brand hover:text-violet-800">Add expense</button></div>
            <div className="mt-5 grid gap-3 sm:grid-cols-3">
              <SpendCard title="College" amount={dashboard.totals.collegeExpenseMinor} icon={<BookOpen size={17} />} />
              <SpendCard title="Hostel & PG" amount={dashboard.totals.hostelExpenseMinor} icon={<Home size={17} />} />
              <SpendCard title="Food & daily" amount={dashboard.totals.foodExpenseMinor} icon={<Utensils size={17} />} />
            </div>
            <div className="mt-6"><div className="mb-2 flex justify-between text-xs"><span className="font-medium text-slate-600">Allowance used</span><span className="text-slate-500">{dashboard.totals.allowanceUsedPercent}%</span></div><div className="h-2 overflow-hidden rounded-full bg-slate-100"><div className={`h-full rounded-full ${dashboard.totals.allowanceUsedPercent > 100 ? "bg-rose-500" : "bg-brand"}`} style={{ width: `${Math.min(100, dashboard.totals.allowanceUsedPercent)}%` }} /></div><div className="mt-2 flex justify-between text-[10px] text-slate-400"><span>₹0</span><span>Monthly allowance {money(dashboard.totals.monthlyAllowanceMinor)}</span></div></div>
          </section>
          <section className="rounded-2xl border border-violet-100 bg-violet-50/60 p-5 shadow-card sm:p-6">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900"><Sparkles size={17} className="text-brand" /> Student finance insight</div>
            <p className="mt-3 text-sm leading-6 text-slate-700">{dashboard.insight}</p>
            <p className="mt-3 text-[10px] leading-5 text-slate-500">Based on transactions you logged. It does not include cash or bills you have not recorded.</p>
            <form onSubmit={askAssistant} className="mt-5 space-y-2">
              <label htmlFor="student-question" className="text-[11px] font-semibold text-slate-600">Ask about your student spending</label>
              <div className="flex gap-2"><input id="student-question" value={question} onChange={(event) => setQuestion(event.target.value)} required maxLength={500} className="form-input min-w-0 bg-white" placeholder="e.g. How much did I spend on food?" /><button disabled={asking} className="shrink-0 rounded-xl bg-ink px-3 text-xs font-semibold text-white disabled:opacity-60">{asking ? "…" : "Ask"}</button></div>
              {answer && <p role="status" className="rounded-xl border border-violet-100 bg-white p-3 text-xs leading-5 text-slate-600">{answer}</p>}
            </form>
          </section>
        </div>

        <div className="grid gap-5 xl:grid-cols-[1.1fr_0.9fr]">
          <section className="rounded-2xl border border-slate-100 bg-white p-5 shadow-card sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-sm font-semibold text-slate-900">Allowance planner</h2><p className="mt-1 text-xs text-slate-400">Suggested split adapts to your logged spending. Adjust it to fit your month.</p></div><div className="text-right"><div className="text-[10px] text-slate-400">Weekly spending</div><div className="mt-0.5 text-sm font-semibold text-slate-800">{money(dashboard.totals.weeklySpentMinor)}</div></div></div>
            <form onSubmit={savePlan} className="mt-5 space-y-3">
              {planCategories.map((category) => {
                const suggestion = dashboard.recommendedPlan.find((item) => item.category === category)?.amountMinor ?? 0;
                const amount = parseMinorUnits(planValues[category] ?? "0", true) ?? 0;
                const share = dashboard.totals.monthlyAllowanceMinor ? Math.min(100, Math.round(amount / dashboard.totals.monthlyAllowanceMinor * 100)) : 0;
                return <div key={category} className="grid grid-cols-[minmax(0,1fr)_94px] items-center gap-x-3 gap-y-1.5">
                  <div className="flex min-w-0 items-center justify-between gap-2"><label htmlFor={`plan-${category}`} className="truncate text-xs font-medium text-slate-700">{category}</label><span className="shrink-0 text-[10px] text-slate-400">suggested {money(suggestion)}</span></div>
                  <div className="relative"><span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[10px] text-slate-400">₹</span><input id={`plan-${category}`} inputMode="decimal" value={planValues[category] ?? ""} onChange={(event) => setPlanValues((current) => ({ ...current, [category]: event.target.value }))} className="form-input py-2 pl-6 text-right text-xs" /></div>
                  <div className="col-span-2 h-1 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-brand/70" style={{ width: `${share}%` }} /></div>
                </div>;
              })}
              {planError && <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">{planError}</p>}
              <div className="flex items-center justify-between border-t border-slate-100 pt-4"><span className="text-xs text-slate-500">Allowance: <strong className="text-slate-800">{money(dashboard.totals.monthlyAllowanceMinor)}</strong></span><button disabled={savingPlan} className="inline-flex items-center gap-2 rounded-lg bg-brand px-3 py-2.5 text-xs font-semibold text-white hover:bg-violet-700 disabled:opacity-60"><Save size={13} />{savingPlan ? "Saving…" : "Save plan"}</button></div>
            </form>
          </section>

          <section className="rounded-2xl border border-slate-100 bg-white p-5 shadow-card sm:p-6">
            <div className="flex items-start justify-between gap-3"><div><h2 className="text-sm font-semibold text-slate-900">Fees & upcoming payments</h2><p className="mt-1 text-xs text-slate-400">Keep due dates and paid amounts together</p></div><button onClick={() => { setBillError(""); setBillOpen(true); }} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-[11px] font-semibold text-slate-600 hover:bg-slate-50"><Plus size={13} /> Add bill</button></div>
            <div className="mt-4 grid grid-cols-2 gap-3"><div className="rounded-xl bg-slate-50 p-3"><div className="text-[10px] text-slate-400">College fees due</div><div className="mt-1 text-sm font-semibold text-slate-800">{money(dashboard.totals.pendingCollegeFeesMinor)}</div></div><div className="rounded-xl bg-slate-50 p-3"><div className="text-[10px] text-slate-400">Hostel bills due</div><div className="mt-1 text-sm font-semibold text-slate-800">{money(dashboard.totals.pendingHostelBillsMinor)}</div></div></div>
            <div className="mt-4 divide-y divide-slate-100">
              {outstandingBills.length ? outstandingBills.slice(0, 5).map((bill) => {
                const overdue = new Date(bill.dueDate).getTime() < Date.now();
                return <div key={bill.id} className="flex items-center gap-3 py-3"><span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${overdue ? "bg-rose-50 text-rose-600" : "bg-amber-50 text-amber-600"}`}><CalendarDays size={16} /></span><div className="min-w-0 flex-1"><div className="truncate text-xs font-medium text-slate-800">{bill.title}</div><div className={`mt-0.5 text-[10px] ${overdue ? "text-rose-500" : "text-slate-400"}`}>{overdue ? "Overdue" : "Due"} · {new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short" }).format(new Date(bill.dueDate))}{bill.recurrence === "monthly" ? " · Monthly" : ""}</div></div><div className="text-right"><div className="text-xs font-semibold text-slate-800">{money(bill.amountMinor - bill.paidMinor)}</div><button onClick={() => void markBillPaid(bill)} className="mt-1 text-[10px] font-semibold text-brand hover:underline">Mark paid</button></div></div>;
              }) : <div className="py-8 text-center"><Check size={19} className="mx-auto text-emerald-500" /><p className="mt-2 text-xs font-medium text-slate-600">No pending bills</p><p className="mt-1 text-[10px] text-slate-400">Add a college or hostel due date when you need a reminder.</p></div>}
            </div>
            {bills.some((bill) => bill.status === "partial") && <p className="mt-2 flex items-center gap-1.5 text-[10px] text-amber-600"><CircleAlert size={12} /> Part-paid bills remain in your outstanding total.</p>}
          </section>
        </div>

        <section className="rounded-2xl border border-slate-100 bg-white p-5 shadow-card sm:p-6">
          <div className="flex items-start justify-between gap-3"><div><h2 className="text-sm font-semibold text-slate-900">Student piggy bank</h2><p className="mt-1 text-xs text-slate-400">Small, steady contributions move a goal forward.</p></div><button onClick={() => { setGoalError(""); setGoalOpen(true); }} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-[11px] font-semibold text-slate-600 hover:bg-slate-50"><Plus size={13} /> New savings goal</button></div>
          {goalError && !goalOpen && <p role="alert" className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">{goalError}</p>}
          {dashboard.savingsGoals.length ? <div className="mt-5 grid gap-4 md:grid-cols-2">{dashboard.savingsGoals.map((goal) => <div key={goal.id} className="rounded-xl border border-slate-100 p-4">
            <div className="flex items-start justify-between gap-3"><div><h3 className="text-sm font-semibold text-slate-800">{goal.title}</h3><p className="mt-1 text-[10px] text-slate-400">{goal.deadline ? `Target date ${new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric" }).format(new Date(goal.deadline))}` : "No target date set"}</p></div><span className="rounded-lg bg-emerald-50 px-2 py-1 text-[10px] font-semibold text-emerald-700">{goal.completionPercent}%</span></div>
            <div className="mt-4 flex items-end justify-between"><div><div className="text-[10px] text-slate-400">Saved so far</div><div className="mt-1 text-base font-semibold text-slate-900">{money(goal.savedMinor)} <span className="text-xs font-normal text-slate-400">/ {money(goal.targetMinor)}</span></div></div><div className="text-right text-[10px] text-slate-400">{goal.remainingMinor ? `${money(goal.remainingMinor)} to go` : "Goal reached!"}</div></div>
            <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-emerald-500" style={{ width: `${goal.completionPercent}%` }} /></div>
            <p className="mt-2 text-[10px] text-slate-400">{goal.estimatedCompletionDate ? `Estimated completion at recent pace: ${new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric" }).format(new Date(goal.estimatedCompletionDate))}` : "Add a contribution to estimate completion."}</p>
            {goal.remainingMinor > 0 && <div className="mt-3 flex gap-2"><input aria-label={`Contribution to ${goal.title}`} inputMode="decimal" value={goalContributions[goal.id] ?? ""} onChange={(event) => setGoalContributions((current) => ({ ...current, [goal.id]: event.target.value }))} className="form-input py-2 text-xs" placeholder="Add ₹" /><button disabled={savingContribution === goal.id} onClick={() => void contributeToGoal(goal)} className="shrink-0 rounded-lg bg-emerald-600 px-3 text-[11px] font-semibold text-white hover:bg-emerald-700 disabled:opacity-60">{savingContribution === goal.id ? "Saving…" : "Contribute"}</button></div>}
          </div>)}</div> : <div className="mt-5 rounded-xl bg-slate-50 px-5 py-8 text-center"><p className="text-xs font-medium text-slate-700">Give a future plan a name</p><p className="mt-1 text-[10px] text-slate-400">Create a savings goal for a laptop, trip, certification, or your emergency fund.</p></div>}
        </section>

        <section className="overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-card">
          <div className="flex items-center justify-between px-5 py-4 sm:px-6"><div><h2 className="text-sm font-semibold text-slate-900">Recent pocket-money activity</h2><p className="mt-1 text-xs text-slate-400">Your student income and expenses this month</p></div><button onClick={() => openTransaction("expense")} className="text-xs font-semibold text-brand">Add activity</button></div>
          {dashboard.recent.length ? <div className="divide-y divide-slate-50">{dashboard.recent.map((item) => <div key={item.id} className="flex items-center gap-3 px-5 py-3.5 sm:px-6"><span className={`grid h-9 w-9 place-items-center rounded-xl ${item.type === "income" ? "bg-emerald-50 text-emerald-600" : "bg-rose-50 text-rose-500"}`}>{item.type === "income" ? <ArrowDownLeft size={17} /> : <ArrowUpRight size={17} />}</span><div className="min-w-0 flex-1"><div className="truncate text-xs font-medium text-slate-800">{item.description}</div><div className="mt-0.5 text-[10px] text-slate-400">{item.category} · {new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short" }).format(new Date(item.occurredAt))}</div></div><div className={`text-xs font-semibold ${item.type === "income" ? "text-emerald-600" : "text-slate-800"}`}>{item.type === "income" ? "+" : "−"}{money(item.amountMinor)}</div></div>)}</div> : <div className="px-6 py-10 text-center text-xs text-slate-400">No activity logged this month yet. Add pocket money or a student expense to get started.</div>}
        </section>
      </>}

      {transactionOpen && <Modal title={transactionType === "income" ? "Record money received" : "Add a student expense"} onClose={() => setTransactionOpen(false)}>
        {transactionError && <p role="alert" className="mb-4 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">{transactionError}</p>}
        <form onSubmit={saveTransaction} className="space-y-4">
          <div className="grid grid-cols-2 rounded-xl bg-slate-100 p-1">{(["expense", "income"] as const).map((value) => <button type="button" key={value} onClick={() => { setTransactionType(value); setTransactionCategory(value === "income" ? incomeCategories[0] : expenseCategories[0]); }} className={`rounded-lg py-2.5 text-xs font-semibold capitalize ${transactionType === value ? "bg-white text-slate-900 shadow-sm" : "text-slate-500"}`}>{value === "income" ? "Money in" : "Expense"}</button>)}</div>
          <Field label="Amount (₹)"><input required inputMode="decimal" value={transactionAmount} onChange={(event) => setTransactionAmount(event.target.value)} className="form-input mt-2" placeholder="0.00" /></Field>
          <div className="grid grid-cols-2 gap-3"><Field label="Category"><select value={transactionCategory} onChange={(event) => setTransactionCategory(event.target.value)} className="form-input mt-2">{(transactionType === "income" ? incomeCategories : expenseCategories).map((category) => <option key={category}>{category}</option>)}</select></Field><Field label="Date"><input type="date" required value={transactionDate} onChange={(event) => setTransactionDate(event.target.value)} className="form-input mt-2" /></Field></div>
          <Field label="Description"><input required maxLength={120} value={transactionDescription} onChange={(event) => setTransactionDescription(event.target.value)} className="form-input mt-2" placeholder="e.g. Monthly allowance" /></Field>
          <button disabled={savingTransaction} className="w-full rounded-xl bg-brand py-3 text-xs font-semibold text-white hover:bg-violet-700 disabled:opacity-60">{savingTransaction ? "Saving…" : "Save activity"}</button>
        </form>
      </Modal>}

      {billOpen && <Modal title="Add a fee or payment" onClose={() => setBillOpen(false)}>
        {billError && <p role="alert" className="mb-4 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">{billError}</p>}
        <form onSubmit={saveBill} className="space-y-4">
          <Field label="Payment name"><input required maxLength={100} value={billTitle} onChange={(event) => setBillTitle(event.target.value)} className="form-input mt-2" placeholder="e.g. Semester 3 fees" /></Field>
          <div className="grid grid-cols-2 gap-3"><Field label="Category"><select value={billCategory} onChange={(event) => setBillCategory(event.target.value)} className="form-input mt-2">{billCategories.map((category) => <option key={category}>{category}</option>)}</select></Field><Field label="Amount due (₹)"><input required inputMode="decimal" value={billAmount} onChange={(event) => setBillAmount(event.target.value)} className="form-input mt-2" placeholder="0.00" /></Field></div>
          <div className="grid grid-cols-2 gap-3"><Field label="Due date"><input type="date" required value={billDueDate} onChange={(event) => setBillDueDate(event.target.value)} className="form-input mt-2" /></Field><Field label="Repeat"><select value={billRecurrence} onChange={(event) => setBillRecurrence(event.target.value as "none" | "monthly")} className="form-input mt-2"><option value="none">One-time</option><option value="monthly">Monthly</option></select></Field></div>
          <button disabled={savingBill} className="w-full rounded-xl bg-brand py-3 text-xs font-semibold text-white hover:bg-violet-700 disabled:opacity-60">{savingBill ? "Saving…" : "Save payment"}</button>
        </form>
      </Modal>}

      {goalOpen && <Modal title="Create a savings goal" onClose={() => setGoalOpen(false)}>
        {goalError && <p role="alert" className="mb-4 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">{goalError}</p>}
        <form onSubmit={saveGoal} className="space-y-4">
          <Field label="Goal name"><input required maxLength={80} value={goalTitle} onChange={(event) => setGoalTitle(event.target.value)} className="form-input mt-2" placeholder="e.g. New laptop" /></Field>
          <div className="grid grid-cols-2 gap-3"><Field label="Target amount (₹)"><input required inputMode="decimal" value={goalTarget} onChange={(event) => setGoalTarget(event.target.value)} className="form-input mt-2" placeholder="0.00" /></Field><Field label="Target date (optional)"><input type="date" value={goalDeadline} onChange={(event) => setGoalDeadline(event.target.value)} className="form-input mt-2" /></Field></div>
          <button disabled={savingGoal} className="w-full rounded-xl bg-brand py-3 text-xs font-semibold text-white hover:bg-violet-700 disabled:opacity-60">{savingGoal ? "Saving…" : "Create goal"}</button>
        </form>
      </Modal>}
    </div>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="block text-xs font-medium text-slate-700">{label}{children}</label>;
}

function MetricCard({ title, value, caption, icon, tone }: { title: string; value: string; icon: ReactNode; caption: string; tone: string }) {
  const styles: Record<string, string> = { green: "bg-emerald-50 text-emerald-600", rose: "bg-rose-50 text-rose-500", violet: "bg-violet-50 text-violet-600", amber: "bg-amber-50 text-amber-600" };
  return <div className="rounded-2xl border border-slate-100 bg-white p-5 shadow-card"><div className="flex items-center justify-between"><span className="text-xs font-medium text-slate-500">{title}</span><span className={`grid h-9 w-9 place-items-center rounded-xl ${styles[tone]}`}>{icon}</span></div><div className="mt-3 text-[26px] font-semibold tracking-tight text-slate-900">{value}</div><div className="mt-1 text-[11px] text-slate-400">{caption}</div></div>;
}

function SpendCard({ title, amount, icon }: { title: string; amount: number; icon: ReactNode }) {
  return <div className="rounded-xl border border-slate-100 p-4"><span className="grid h-8 w-8 place-items-center rounded-lg bg-violet-50 text-brand">{icon}</span><div className="mt-3 text-[11px] text-slate-500">{title}</div><div className="mt-1 text-lg font-semibold text-slate-900">{money(amount)}</div></div>;
}

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-slate-950/45 p-4" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}><section role="dialog" aria-modal="true" aria-label={title} className="my-auto w-full max-w-lg rounded-2xl bg-white p-5 shadow-2xl sm:p-7"><div className="mb-5 flex items-center justify-between gap-4"><h2 className="text-lg font-semibold text-slate-900">{title}</h2><button type="button" onClick={onClose} aria-label="Close dialog" className="rounded-lg p-2 text-slate-400 hover:bg-slate-100"><X size={17} /></button></div>{children}</section></div>;
}

function makeStudentReportRows(dashboard: StudentDashboard, bills: StudentBill[]) {
  const formatMoney = (minor: number) => (minor / 100).toFixed(2);
  const date = (value: string) => value ? new Date(value).toISOString().slice(0, 10) : "";
  const categoryRows = dashboard.categories.map((item) => [item.name, formatMoney(item.amountMinor)]);
  const incomeRows = dashboard.incomeSources.map((item) => [item.name, formatMoney(item.amountMinor)]);
  const planRows = dashboard.plan.map((item) => [item.category, formatMoney(item.amountMinor)]);
  const billRows = bills.map((bill) => [
    bill.title, bill.category, date(bill.dueDate), formatMoney(bill.amountMinor),
    formatMoney(bill.paidMinor), formatMoney(bill.amountMinor - bill.paidMinor), bill.status,
  ]);
  const goalRows = dashboard.savingsGoals.map((goal) => [
    goal.title, formatMoney(goal.targetMinor), formatMoney(goal.savedMinor),
    formatMoney(goal.remainingMinor), goal.deadline ? date(goal.deadline) : "",
  ]);
  return [
    ["RupeeFlow AI student monthly report"],
    ["Period", date(dashboard.period.start), date(dashboard.period.end)],
    [],
    ["Pocket money summary", "Amount (INR)"],
    ["Monthly allowance", formatMoney(dashboard.totals.monthlyAllowanceMinor)],
    ["Income recorded", formatMoney(dashboard.totals.incomeMinor)],
    ["Expenses recorded", formatMoney(dashboard.totals.expenseMinor)],
    ["Recorded balance", formatMoney(dashboard.totals.availablePocketMoneyMinor)],
    ["Allowance used (%)", String(dashboard.totals.allowanceUsedPercent)],
    ["Spent today", formatMoney(dashboard.totals.dailySpentMinor)],
    ["Spent in the last seven days", formatMoney(dashboard.totals.weeklySpentMinor)],
    ["College expenses", formatMoney(dashboard.totals.collegeExpenseMinor)],
    ["Hostel expenses", formatMoney(dashboard.totals.hostelExpenseMinor)],
    ["Food expenses", formatMoney(dashboard.totals.foodExpenseMinor)],
    ["Pending college fees", formatMoney(dashboard.totals.pendingCollegeFeesMinor)],
    ["Pending hostel bills", formatMoney(dashboard.totals.pendingHostelBillsMinor)],
    [],
    ["Expense category", "Amount (INR)"],
    ...categoryRows,
    [],
    ["Income source", "Amount (INR)"],
    ...incomeRows,
    [],
    ["Allowance plan category", "Planned amount (INR)"],
    ...planRows,
    [],
    ["Bill or payment", "Category", "Due date", "Amount (INR)", "Paid (INR)", "Remaining (INR)", "Status"],
    ...billRows,
    [],
    ["Savings goal", "Target (INR)", "Saved (INR)", "Remaining (INR)", "Target date"],
    ...goalRows,
    [],
    ["Amounts are based on records entered in RupeeFlow AI; unrecorded cash and expenses are not included."],
  ];
}

function csvCell(value: string) {
  const safeValue = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return `"${safeValue.replace(/"/g, '""')}"`;
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[character] ?? character);
}
