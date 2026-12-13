"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Send, Sparkles, X } from "lucide-react";
import type { BudgetJar, Expense } from "@/types/database";
import type { AppTabId } from "@/components/tabs/home-tab";
import { formatCurrency, formatShortDate } from "@/lib/utils";
import { Input } from "@/components/ui/input";

interface AskSpendliPanelProps {
  jars: BudgetJar[];
  tab: AppTabId;
  open: boolean;
  onClose: () => void;
  onToggle: () => void;
}

const PAGE_QUESTIONS: Record<AppTabId, string[]> = {
  home: [
    "How much did we spend this month?",
    "How much is left in the family budget?",
    "Why was this month higher than last month?",
    "How much did we save in the last 3 months?",
  ],
  add: [
    "Which category costs us the most?",
    "How much did we spend on groceries this month?",
    "How much did we spend on milk?",
    "How much did we spend on medical this year?",
  ],
  forecast: [
    "Which bills repeat every month?",
    "How much did we spend on rent this year?",
    "Why was this month higher than last month?",
    "How much is left in the family budget?",
  ],
  jars: [
    "Which budget is almost used up?",
    "How much is left in groceries?",
    "Which category costs us the most?",
    "How much did we save in the last 3 months?",
  ],
  vendors: [
    "How much did we pay for home help this month?",
    "How much did we spend on milk?",
    "Which category costs us the most?",
    "How much did we spend this month?",
  ],
  shopping: [
    "Which grocery items cost us the most?",
    "How much did we spend on groceries this month?",
    "How much did we spend on vegetables?",
    "How much is left in the family budget?",
  ],
  market: [
    "How much did the last market run cost?",
    "Which grocery items cost us the most?",
    "How much did we spend on vegetables?",
    "How much did we spend on groceries this month?",
  ],
  reports: [
    "Why was this month higher than last month?",
    "Which category grew the most?",
    "How much did we spend on medical this year?",
    "How much did we save in the last 3 months?",
  ],
  family: [
    "Who spent the most this month?",
    "How much did we spend this month?",
    "How much did we save in the last 3 months?",
    "Which category costs us the most?",
  ],
  profile: [
    "How much did I spend this month?",
    "How much is left in the family budget?",
    "How much did we save in the last 3 months?",
    "Which category costs us the most?",
  ],
};

const PAGE_LABEL: Record<AppTabId, string> = {
  home: "Home",
  add: "Add Spend",
  forecast: "Upcoming Bills",
  jars: "Monthly Budgets",
  vendors: "Bill & Payment",
  shopping: "Shopping List",
  market: "Bring Home",
  reports: "Past Months",
  family: "Family",
  profile: "Profile",
};

export function AskSpendliPanel({
  jars,
  tab,
  open,
  onClose,
  onToggle,
}: AskSpendliPanelProps) {
  const [question, setQuestion] = useState("");
  const [asking, setAsking] = useState(false);
  const [answer, setAnswer] = useState<string | null>(null);
  const [matchedExpenses, setMatchedExpenses] = useState<Expense[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [mounted, setMounted] = useState(false);

  const questions = PAGE_QUESTIONS[tab];
  const jarMap = new Map(jars.map((j) => [j.id, j.name]));

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    setQuestion("");
    setAnswer(null);
    setError(null);
    setMatchedExpenses([]);
  }, [tab]);

  async function runQuery(qText: string) {
    const clean = qText.trim();
    if (!clean) return;
    setQuestion(clean);
    setAsking(true);
    setError(null);

    try {
      const res = await fetch("/api/ask-spending", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: clean }),
      });
      const data = (await res.json()) as {
        answer?: string;
        matchedExpenses?: Expense[];
        error?: string;
      };
      if (!res.ok) {
        setError(data.error || "Could not get an answer right now.");
        return;
      }
      setAnswer(data.answer || null);
      setMatchedExpenses(data.matchedExpenses || []);
    } catch {
      setError("Could not reach Spendli right now. Please try again.");
    } finally {
      setAsking(false);
    }
  }

  if (!mounted) return null;

  const panel = (
    <>
      <button
        type="button"
        aria-label="Close Ask Spendli"
        onClick={onClose}
        className={`fixed inset-x-0 top-0 z-30 bg-black/25 transition-opacity md:inset-0 md:z-40 ${
          open ? "opacity-100" : "pointer-events-none opacity-0"
        } bottom-[84px] md:bottom-0`}
      />

      <section
        aria-label="Ask Spendli"
        className={`fixed z-30 flex flex-col overflow-hidden rounded-[24px] border border-[#E6EAF0] bg-[#FFFFFF] shadow-[0_18px_50px_-12px_rgba(15,23,42,0.28)] transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] md:bottom-24 md:right-6 md:z-40 md:w-[380px] ${
          open
            ? "translate-y-0 opacity-100"
            : "pointer-events-none translate-y-4 opacity-0"
        } inset-x-3 bottom-[92px] max-h-[min(68vh,520px)] md:inset-x-auto md:max-h-[min(70vh,560px)]`}
      >
        <div className="flex items-center justify-between gap-3 border-b border-[#E6EAF0] bg-gradient-to-r from-[#390099] to-[#9e0059] px-4 py-3 text-[#FFFFFF]">
          <div className="min-w-0">
            <p className="text-sm font-medium">Ask Spendli</p>
            <p className="truncate text-[11px] font-normal text-white/85">
              Questions for {PAGE_LABEL[tab]}
            </p>
          </div>
          <button
            type="button"
            aria-label="Close chat"
            onClick={onClose}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/15"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto px-3.5 py-3">
          <div className="flex flex-col gap-2">
            {questions.map((q) => (
              <button
                key={q}
                type="button"
                disabled={asking}
                onClick={() => runQuery(q)}
                className={`flex min-h-[44px] items-center gap-2 rounded-2xl border px-3 py-2 text-left text-xs font-medium transition-colors ${
                  question === q && answer
                    ? "border-[#390099] bg-[#390099]/10 text-[#390099]"
                    : "border-[#E6EAF0] bg-[#F8F9FA] text-[#000000]"
                }`}
              >
                <Sparkles className="h-3.5 w-3.5 shrink-0 text-[#390099]" />
                <span>{q}</span>
              </button>
            ))}
          </div>

          {error && (
            <div className="rounded-xl border border-[#ff0054]/30 bg-[#ff0054]/5 px-3 py-2 text-xs font-medium text-[#ff0054]">
              {error}
            </div>
          )}

          {asking && (
            <p className="rounded-2xl bg-[#F4F6F8] px-3 py-3 text-sm font-medium text-[#000000]">
              Checking your family spends...
            </p>
          )}

          {answer && !asking && (
            <div className="space-y-3 rounded-2xl border border-[#390099]/25 bg-[#F8F9FA] p-3">
              <p className="text-sm font-normal leading-relaxed text-[#000000]">
                {answer}
              </p>
              {matchedExpenses.length > 0 && (
                <div className="space-y-2 border-t border-dashed border-[#DFE3E8] pt-2">
                  {matchedExpenses.map((exp) => (
                    <div
                      key={exp.id}
                      className="flex items-center justify-between gap-2 rounded-xl bg-[#FFFFFF] px-2.5 py-2"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-xs font-medium text-[#000000]">
                          {exp.note ||
                            (exp.jar_id ? jarMap.get(exp.jar_id) : null) ||
                            exp.category}
                        </p>
                        <p className="text-[11px] text-[#000000]/65">
                          {formatShortDate(exp.expense_date)}
                        </p>
                      </div>
                      <span className="shrink-0 text-sm font-medium tabular-nums text-[#000000]">
                        {formatCurrency(Number(exp.amount || 0))}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            runQuery(question);
          }}
          className="flex gap-2 border-t border-[#E6EAF0] p-3"
        >
          <Input
            placeholder={`Ask about ${PAGE_LABEL[tab].toLowerCase()}`}
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            className="min-h-[44px] flex-1"
          />
          <button
            type="submit"
            disabled={asking || !question.trim()}
            aria-label="Send question"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#390099] text-[#FFFFFF] disabled:opacity-50"
          >
            <Send className="h-4 w-4" />
          </button>
        </form>
      </section>

      <button
        type="button"
        aria-label={open ? "Close Ask Spendli" : "Ask Spendli"}
        aria-expanded={open}
        onClick={onToggle}
        className="fixed bottom-6 right-6 z-40 hidden h-14 w-14 items-center justify-center rounded-full bg-gradient-to-br from-[#390099] to-[#9e0059] text-[#FFFFFF] shadow-[0_10px_24px_-6px_rgba(57,0,153,0.7)] md:flex"
      >
        {open ? <X className="h-6 w-6" /> : <Sparkles className="h-6 w-6" />}
      </button>
    </>
  );

  return createPortal(panel, document.body);
}
