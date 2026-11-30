import { Check, Laptop, Moon, Sun } from "lucide-react";
import { useAuth } from "../auth/AuthContext";
import { useTheme } from "../contexts/ThemeContext";
import type { ThemePreference } from "../contexts/ThemeContext";

const themeOptions: { value: ThemePreference; label: string; description: string; icon: typeof Sun }[] = [
  { value: "light", label: "Light", description: "Warm ivory surfaces", icon: Sun },
  { value: "dark", label: "Dark", description: "Deep forest surfaces", icon: Moon },
  { value: "system", label: "System", description: "Follow your device setting", icon: Laptop },
];

export default function SettingsPage() {
  const { user } = useAuth();
  const { theme, setTheme } = useTheme();

  return (
    <div className="mx-auto max-w-3xl space-y-7">
      <header>
        <p className="text-xs font-medium uppercase tracking-[0.16em] text-brand">Preferences</p>
        <h1 className="mt-2 text-[26px] font-semibold tracking-tight text-slate-900">Settings</h1>
        <p className="mt-1 text-sm text-slate-500">Make RupeeFlow AI feel comfortable for you.</p>
      </header>

      <section className="rounded-2xl border border-slate-100 bg-white p-5 shadow-card sm:p-6" aria-labelledby="appearance-heading">
        <div>
          <h2 id="appearance-heading" className="text-sm font-semibold text-slate-900">Appearance</h2>
          <p className="mt-1 text-xs text-slate-500">Choose how RupeeFlow AI looks on this device.</p>
        </div>
        <div className="mt-5 grid gap-3 sm:grid-cols-3">
          {themeOptions.map(({ value, label, description, icon: Icon }) => {
            const selected = theme === value;
            return (
              <button
                key={value}
                type="button"
                aria-pressed={selected}
                onClick={() => setTheme(value)}
                className={`relative rounded-2xl border p-4 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 ${selected ? "border-brand bg-surface-elevated" : "border-slate-200 bg-white hover:border-brand/50 hover:bg-slate-50"}`}
              >
                <span className={`mb-4 grid h-10 w-10 place-items-center rounded-xl ${selected ? "bg-brand text-white" : "bg-slate-100 text-slate-600"}`}><Icon size={18} strokeWidth={1.8} /></span>
                <span className="block text-sm font-semibold text-slate-800">{label}</span>
                <span className="mt-1 block text-[11px] leading-5 text-slate-500">{description}</span>
                {selected && <span className="absolute right-3 top-3 text-brand" aria-hidden="true"><Check size={16} /></span>}
              </button>
            );
          })}
        </div>
      </section>

      <section className="rounded-2xl border border-slate-100 bg-white p-5 shadow-card sm:p-6" aria-labelledby="account-heading">
        <h2 id="account-heading" className="text-sm font-semibold text-slate-900">Account</h2>
        <p className="mt-1 text-xs text-slate-500">Your signed-in profile details.</p>
        <dl className="mt-5 grid gap-4 border-t border-slate-100 pt-4 sm:grid-cols-2">
          <div><dt className="text-[11px] font-medium text-slate-400">Name</dt><dd className="mt-1 text-sm font-medium text-slate-700">{user?.name ?? "—"}</dd></div>
          <div><dt className="text-[11px] font-medium text-slate-400">Email</dt><dd className="mt-1 break-all text-sm font-medium text-slate-700">{user?.email ?? "—"}</dd></div>
          <div><dt className="text-[11px] font-medium text-slate-400">Currency</dt><dd className="mt-1 text-sm font-medium text-slate-700">Indian Rupee (INR)</dd></div>
        </dl>
      </section>

      <p className="text-xs leading-5 text-slate-400">Your appearance preference is saved in this browser. Financial data and account settings continue to use your RupeeFlow AI account.</p>
    </div>
  );
}
