import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { Bot, RotateCcw, Send, Sparkles, UserRound } from "lucide-react";
import { getErrorMessage, http } from "../api/http";

interface AssistantMessage {
  role: "user" | "assistant";
  content: string;
  period?: string;
}

const openingMessage: AssistantMessage = {
  role: "assistant",
  content: "Hi! I can help you understand your recorded cash flow, budget limits, savings goals, unpaid student bills, and roommate balances. What would you like to know?",
};

const quickQuestions = [
  "Where did most of my money go?",
  "Am I over any budgets?",
  "How much did I spend on food this month?",
  "How is my laptop goal progressing?",
  "What do I owe in roommate splits?",
];

export default function AssistantPage() {
  const [messages, setMessages] = useState<AssistantMessage[]>([openingMessage]);
  const [question, setQuestion] = useState("");
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState("");
  const endOfMessages = useRef<HTMLDivElement>(null);

  useEffect(() => { endOfMessages.current?.scrollIntoView({ behavior: "smooth" }); }, [messages, asking]);

  async function ask(questionText: string) {
    const trimmed = questionText.trim();
    if (!trimmed || asking) return;
    setMessages((current) => [...current, { role: "user", content: trimmed }]);
    setQuestion("");
    setAsking(true);
    setError("");
    try {
      const { data } = await http.post<{ answer: string; period: string; basis: string }>("/assistant", { question: trimmed });
      setMessages((current) => [...current, { role: "assistant", content: data.answer, period: data.period }]);
    } catch (cause) {
      setError(getErrorMessage(cause));
    } finally {
      setAsking(false);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void ask(question);
  }

  function resetConversation() {
    setMessages([openingMessage]);
    setQuestion("");
    setError("");
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full bg-ai/10 px-3 py-1.5 text-[11px] font-semibold text-ai"><Sparkles size={15} /> RUPEEFLOW AI ASSISTANT</div>
          <h1 className="mt-3 text-[26px] font-semibold tracking-tight text-slate-900">Your money, explained<span className="text-brand">.</span></h1>
          <p className="mt-1 text-sm text-slate-500">Get data-grounded answers across your transactions, budgets, goals, bills, and shared expenses.</p>
        </div>
        <button onClick={resetConversation} disabled={asking} className="inline-flex items-center justify-center gap-2 self-start rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50 sm:self-auto"><RotateCcw size={14} /> New conversation</button>
      </header>

      <div className="flex items-start gap-3 rounded-xl border border-ai/20 bg-ai/10 px-4 py-3 text-xs leading-5 text-slate-700">
        <Sparkles size={15} className="mt-0.5 shrink-0 text-ai" />
        <p>Answers use your recorded transactions, budgets, savings goals, unpaid student bills, and roommate-group settlements. This assistant is rules-based and does not connect to an external AI model; unrecorded cash and expenses are not included.</p>
      </div>

      <section className="flex min-h-[420px] flex-col overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-card">
        <div className="flex items-center gap-3 border-b border-slate-100 px-5 py-4">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-ai/10 text-ai"><Bot size={19} /></span>
          <div><h2 className="text-sm font-semibold text-slate-900">RupeeFlow AI Assistant</h2><p className="mt-0.5 text-[10px] text-slate-400">Grounded in your own records</p></div>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-6" aria-live="polite">
          {messages.map((message, index) => <div key={`${message.role}-${index}`} className={`flex items-start gap-2.5 ${message.role === "user" ? "flex-row-reverse" : ""}`}>
            <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-xl ${message.role === "user" ? "bg-slate-100 text-slate-600" : "bg-ai/10 text-ai"}`}>{message.role === "user" ? <UserRound size={15} /> : <Bot size={16} />}</span>
            <div className={`max-w-[85%] rounded-2xl px-4 py-3 text-xs leading-6 sm:max-w-[75%] ${message.role === "user" ? "rounded-tr-sm bg-brand text-white" : "rounded-tl-sm bg-slate-50 text-slate-700"}`}>
              <p className="whitespace-pre-wrap">{message.content}</p>
              {message.period && <p className={`mt-2 text-[9px] ${message.role === "user" ? "text-violet-100" : "text-slate-400"}`}>Period: {message.period}</p>}
            </div>
          </div>)}
          {asking && <div className="flex items-center gap-2.5"><span className="grid h-8 w-8 place-items-center rounded-xl bg-ai/10 text-ai"><Bot size={16} /></span><div className="rounded-2xl rounded-tl-sm bg-slate-50 px-4 py-3 text-xs text-slate-500">Checking your records…</div></div>}
          <div ref={endOfMessages} />
        </div>

        {messages.length === 1 && <div className="flex flex-wrap gap-2 border-t border-slate-50 px-4 py-3 sm:px-6">{quickQuestions.map((prompt) => <button key={prompt} onClick={() => void ask(prompt)} disabled={asking} className="rounded-full border border-slate-200 px-3 py-2 text-[10px] font-medium text-slate-600 hover:border-ai/40 hover:bg-ai/10 hover:text-ai disabled:opacity-50">{prompt}</button>)}</div>}

        <form onSubmit={submit} className="flex gap-2 border-t border-slate-100 p-4 sm:p-5">
          <label className="sr-only" htmlFor="assistant-question">Ask RupeeFlow AI about your finances</label>
          <input id="assistant-question" value={question} onChange={(event) => setQuestion(event.target.value)} required maxLength={500} className="form-input min-w-0" placeholder="Ask about your spending or budgets…" />
          <button disabled={asking || !question.trim()} aria-label="Send question" className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-brand text-white hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-50"><Send size={16} /></button>
        </form>
        {error && <p role="alert" className="border-t border-rose-100 bg-rose-50 px-5 py-3 text-xs text-rose-700">{error}</p>}
      </section>
    </div>
  );
}
