import { useState } from "react";
import type { FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { useAuth } from "../auth/AuthContext";
import { getErrorMessage } from "../api/http";
import RupeeFlowMark from "../components/RupeeFlowMark";

export default function LoginPage() {
  const { signIn, signUp, sessionError } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [register, setRegister] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      if (register) await signUp(name, email, password);
      else await signIn(email, password);
      const destination = (location.state as { from?: string } | null)?.from ?? "/";
      navigate(destination, { replace: true });
    } catch (cause) {
      setError(getErrorMessage(cause));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid min-h-screen bg-canvas lg:grid-cols-[1fr_1fr]">
      <section className="relative hidden overflow-hidden bg-ink px-12 py-10 text-white lg:flex lg:flex-col lg:justify-between xl:px-20">
        <div className="absolute -right-32 -top-32 h-[440px] w-[440px] rounded-full border border-white/5" />
        <div className="absolute -right-16 -top-16 h-[310px] w-[310px] rounded-full border border-white/5" />
        <div className="relative flex items-center gap-3"><span className="grid h-10 w-10 place-items-center rounded-2xl bg-brand text-white"><RupeeFlowMark size={25} /></span><span className="text-lg font-semibold">rupeeflow<span className="text-champagne-300">.</span></span></div>
        <div className="relative max-w-lg pb-8">
          <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-xs text-violet-200"><span className="h-1.5 w-1.5 rounded-full bg-emerald-400" /> Your calm, clear money companion</div>
          <h1 className="text-5xl font-semibold leading-[1.13] tracking-tight xl:text-[56px]">Make room for<br />what <span className="text-violet-300">matters.</span></h1>
          <p className="mt-6 max-w-md text-sm leading-7 text-slate-400">A gentler way to understand your spending, build healthy habits, and feel good about your next step.</p>
          <div className="mt-11 flex items-center gap-4"><div className="flex -space-x-2"><span className="grid h-8 w-8 place-items-center rounded-full border-2 border-ink bg-amber-200 text-xs">A</span><span className="grid h-8 w-8 place-items-center rounded-full border-2 border-ink bg-sky-200 text-xs">R</span><span className="grid h-8 w-8 place-items-center rounded-full border-2 border-ink bg-emerald-200 text-xs">M</span></div><span className="text-xs text-slate-400">A clearer view starts with you</span></div>
        </div>
        <div className="relative text-[11px] text-slate-600">Private by design · Your financial data stays yours</div>
      </section>
      <section className="flex items-center justify-center px-6 py-12">
        <div className="w-full max-w-[390px]">
          <div className="mb-10 flex items-center gap-2 text-lg font-semibold text-ink lg:hidden"><span className="grid h-9 w-9 place-items-center rounded-xl bg-brand text-white"><RupeeFlowMark size={22} /></span> rupeeflow<span className="-ml-2 text-brand">.</span></div>
          <div className="mb-8"><p className="text-xs font-semibold uppercase tracking-[0.16em] text-brand">{register ? "Your fresh start" : "Welcome back"}</p><h2 className="mt-3 text-3xl font-semibold tracking-tight text-slate-900">{register ? "Create your account" : "Sign in to RupeeFlow AI"}</h2><p className="mt-2 text-sm text-slate-500">{register ? "A more mindful money routine begins here." : "Your money picture is right where you left it."}</p></div>
          {(error || sessionError) && <div role="alert" className="mb-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error || `Could not restore your session: ${sessionError}`}</div>}
          <form onSubmit={submit} className="space-y-4">
            {register && <label className="block text-xs font-medium text-slate-700">Full name<input required autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} className="form-input mt-2" placeholder="How should we call you?" /></label>}
            <label className="block text-xs font-medium text-slate-700">Email address<input required type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} className="form-input mt-2" placeholder="you@example.com" /></label>
            <label className="block text-xs font-medium text-slate-700">Password<input required type="password" autoComplete={register ? "new-password" : "current-password"} minLength={8} value={password} onChange={(event) => setPassword(event.target.value)} className="form-input mt-2" placeholder="At least 8 characters" /></label>
            <button disabled={busy} className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand px-4 py-3.5 text-sm font-semibold text-white shadow-lg shadow-violet-200/70 transition hover:bg-violet-700 disabled:cursor-not-allowed disabled:opacity-60">{busy ? "One moment…" : register ? "Create account" : "Sign in"}{!busy && <ArrowRight size={16} />}</button>
          </form>
          <p className="mt-7 text-center text-sm text-slate-500">{register ? "Already have an account?" : "New to RupeeFlow AI?"}{" "}<button onClick={() => { setRegister(!register); setError(""); }} className="font-semibold text-brand hover:text-violet-800">{register ? "Sign in" : "Create an account"}</button></p>
          <p className="mt-10 text-center text-[11px] leading-5 text-slate-400">By continuing, you agree to keep your account details secure.<br /><Link to="/login" className="underline decoration-slate-300 underline-offset-2">Privacy is at the heart of RupeeFlow AI.</Link></p>
        </div>
      </section>
    </div>
  );
}
