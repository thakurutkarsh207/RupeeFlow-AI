import { useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import {
  ArrowLeftRight, BarChart3, Bell, ChevronDown, GraduationCap, LayoutDashboard,
  LogOut, Menu, Moon, PiggyBank, Settings, Sparkles, Sun, WalletCards, X,
} from "lucide-react";
import { useAuth } from "../auth/AuthContext";
import { useTheme } from "../contexts/ThemeContext";
import RupeeFlowMark from "./RupeeFlowMark";

const navigation = [
  { label: "Dashboards", to: "/", icon: LayoutDashboard },
  { label: "Transactions", to: "/transactions", icon: ArrowLeftRight },
  { label: "Student mode", to: "/student", icon: GraduationCap },
  { label: "Split expenses", to: "/groups", icon: WalletCards },
  { label: "Savings goals", to: "/savings", icon: PiggyBank },
  { label: "Budgets", to: "/budgets", icon: BarChart3 },
  { label: "AI assistant", to: "/assistant", icon: Sparkles },
  { label: "Settings", to: "/settings", icon: Settings },
];

export default function AppShell() {
  const { user, signOut } = useAuth();
  const { resolvedTheme, setTheme } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();
  const studentMode = location.pathname.startsWith("/student");
  const [open, setOpen] = useState(false);
  const [sidebarVisible, setSidebarVisible] = useState(true);
  const [signingOut, setSigningOut] = useState(false);
  const [error, setError] = useState("");

  async function handleSignOut() {
    setSigningOut(true);
    setError("");
    try {
      await signOut();
      navigate("/login");
    } catch {
      setError("Could not sign out. Please try again.");
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <div className="min-h-screen bg-canvas text-slate-800">
      {open && <button aria-label="Close menu" onClick={() => setOpen(false)} className="fixed inset-0 z-30 bg-slate-950/40 lg:hidden" />}
      <aside className={`fixed inset-y-0 left-0 z-40 flex w-[260px] flex-col bg-sidebar px-5 py-6 text-slate-800 shadow-card transition-transform ${open ? "translate-x-0" : "-translate-x-full"} ${sidebarVisible ? "lg:translate-x-0" : "lg:-translate-x-full"}`}>
        <div className="flex items-center justify-between px-1">
          <Link to="/" className="flex items-center gap-3" aria-label="RupeeFlow AI home">
            <span className="grid h-10 w-10 place-items-center rounded-2xl bg-brand text-white"><RupeeFlowMark size={25} /></span>
            <span className="text-[17px] font-semibold tracking-tight">rupeeflow<span className="text-champagne-300">.</span></span>
          </Link>
          <button onClick={() => setOpen(false)} className="rounded-lg p-2 text-slate-500 hover:bg-slate-50 lg:hidden" aria-label="Close navigation"><X size={19} /></button>
        </div>
        <div className="mt-10 px-3 text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-500">Workspace</div>
        <nav className="mt-3 space-y-1">
          {navigation.map(({ label, to, icon: Icon }) => (
            <NavLink key={to} to={to} onClick={() => setOpen(false)} className={({ isActive }) => `flex items-center gap-3 rounded-xl px-3 py-3 text-[13px] font-medium transition ${isActive ? "bg-emerald-50 text-brand" : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"}`}>
              <Icon size={18} strokeWidth={1.8} /><span className="flex-1">{label}</span>
            </NavLink>
          ))}
        </nav>
        <div className="mt-auto">
          <div className="mb-5 rounded-2xl border border-slate-100 bg-surface-elevated p-4">
            <div className="mb-2 flex items-center gap-2 text-xs font-medium text-slate-800"><Sparkles size={14} className="text-accent" /> A little more clarity</div>
            <p className="text-xs leading-5 text-slate-400">Your financial picture, one thoughtful step at a time.</p>
          </div>
          <div className="flex items-center gap-3 border-t border-slate-100 px-1 pt-4">
            <div className="grid h-9 w-9 place-items-center rounded-full bg-accent/15 text-sm font-semibold text-accent">{user?.name.slice(0, 1).toUpperCase()}</div>
            <div className="min-w-0 flex-1"><div className="truncate text-xs font-medium">{user?.name}</div><div className="truncate text-[10px] text-slate-500">{user?.email}</div></div>
            <button disabled={signingOut} onClick={handleSignOut} title="Sign out" aria-label="Sign out" className="rounded-lg p-2 text-slate-500 hover:bg-slate-50 hover:text-brand"><LogOut size={16} /></button>
          </div>
        </div>
      </aside>
      <div className={sidebarVisible ? "lg:pl-[260px]" : ""}>
        <header className="sticky top-0 z-20 flex h-[68px] items-center justify-between border-b border-slate-200/70 bg-canvas/90 px-5 backdrop-blur-md sm:px-8">
          <div className="flex items-center gap-3">
            <button onClick={() => setOpen(true)} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 lg:hidden" aria-label="Open navigation"><Menu size={20} /></button>
            <button type="button" onClick={() => setSidebarVisible((visible) => !visible)} aria-expanded={sidebarVisible} aria-label={sidebarVisible ? "Hide navigation" : "Show navigation"} title={sidebarVisible ? "Hide navigation" : "Show navigation"} className="hidden rounded-lg p-2 text-slate-500 transition hover:bg-slate-100 hover:text-brand lg:inline-flex">
              <Menu size={20} />
            </button>
            <span className="hidden text-xs text-slate-400 sm:inline">Your finances, in one place</span>
          </div>
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")} aria-label={resolvedTheme === "dark" ? "Switch to light mode" : "Switch to dark mode"} title={resolvedTheme === "dark" ? "Switch to light mode" : "Switch to dark mode"} className="rounded-xl p-2.5 text-slate-500 transition hover:bg-slate-100 hover:text-brand">
              {resolvedTheme === "dark" ? <Sun size={18} /> : <Moon size={18} />}
            </button>
            <button type="button" aria-label={studentMode ? "Exit Student Mode" : "Switch to Student Mode"} aria-pressed={studentMode} onClick={() => navigate(studentMode ? "/" : "/student")} className={`inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-[11px] font-semibold transition ${studentMode ? "border-violet-200 bg-violet-50 text-violet-700" : "border-slate-200 text-slate-600 hover:bg-slate-50"}`}><GraduationCap size={15} /><span className="hidden sm:inline">{studentMode ? "Student mode on" : "Student mode"}</span><span className={`h-3.5 w-6 rounded-full p-0.5 ${studentMode ? "bg-brand" : "bg-slate-300"}`}><span className={`block h-2.5 w-2.5 rounded-full bg-white transition-transform ${studentMode ? "translate-x-2.5" : ""}`} /></span></button>
            <Link to="/notifications" aria-label="Notifications" className="rounded-xl p-2.5 text-slate-500 hover:bg-slate-100"><Bell size={18} /></Link>
            <span className="mx-1 h-6 border-l border-slate-200" />
            <div className="flex items-center gap-2 rounded-xl px-2 py-1.5 text-xs font-medium text-slate-700"><span className="grid h-7 w-7 place-items-center rounded-full bg-violet-100 text-violet-800">{user?.name.slice(0, 1).toUpperCase()}</span><span className="hidden sm:inline">{user?.name}</span><ChevronDown size={14} className="hidden text-slate-400 sm:inline" /></div>
          </div>
        </header>
        {error && <div role="alert" className="mx-5 mt-4 rounded-lg bg-rose-50 px-4 py-2 text-sm text-rose-700 sm:mx-8">{error}</div>}
        <main className="mx-auto max-w-[1440px] px-5 py-7 sm:px-8 sm:py-9"><Outlet /></main>
      </div>
    </div>
  );
}
