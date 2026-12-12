"use client";

import { useState } from "react";
import { MessageSquareText, Send, Sparkles } from "lucide-react";
import type { BudgetJar, Expense } from "@/types/database";
import { formatCurrency, formatShortDate } from "@/lib/utils";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

interface AskSpendliCardProps {
  jars: BudgetJar[];
}

const STARTER_QUESTIONS = [
  "How much did we spend on medical this year?",
  "Why was this month higher than last month?",
  "Which grocery items cost us the most?",
  "How much did we save in the last 3 months?",
];

export function AskSpendliCard({ jars }: AskSpendliCardProps) {
  const [question, setQuestion] = useState("");
  const [asking, setAsking] = useState(false);
  const [answer, setAnswer] = useState<string | null>(null);
  const [matchedExpenses, setMatchedExpenses] = useState<Expense[]>([]);
  const [error, setError] = useState<string | null>(null);

  const jarMap = new Map(jars.map((j) => [j.id, j.name]));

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

  return (
    <Card className="bg-[#FFFFFF]">
      <CardHeader className="px-4 pb-3 pt-4 sm:px-6 sm:pt-6">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#1e96fc]/10 text-[#1e96fc]">
            <MessageSquareText className="h-4 w-4" />
          </div>
          <div>
            <CardTitle className="text-base text-[#000000]">
              Ask Spendli
            </CardTitle>
            <p className="text-xs font-normal text-[#000000]/70">
              Tap a question or ask anything about your family spends
            </p>
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-4 px-4 pb-4 pt-0 sm:px-6 sm:pb-6">
        {/* 4 Zero-Typing Starter Pills */}
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {STARTER_QUESTIONS.map((q) => (
            <button
              key={q}
              type="button"
              disabled={asking}
              onClick={() => runQuery(q)}
              className={`flex min-h-[48px] items-center gap-2 rounded-xl border px-3.5 py-2.5 text-left text-xs font-medium transition-colors sm:text-sm ${
                question === q && answer
                  ? "border-[#1e96fc] bg-[#1e96fc]/10 text-[#1e96fc]"
                  : "border-[#DFE3E8] bg-[#F8F9FA] text-[#000000] hover:border-[#1e96fc]"
              }`}
            >
              <Sparkles className="h-4 w-4 shrink-0 text-[#1e96fc]" />
              <span>{q}</span>
            </button>
          ))}
        </div>

        {/* Optional Custom Question Input */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            runQuery(question);
          }}
          className="flex gap-2"
        >
          <Input
            placeholder="Ask your own question (e.g. How much on milk?)"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            className="flex-1"
          />
          <button
            type="submit"
            disabled={asking || !question.trim()}
            aria-label="Ask Spendli"
            className="inline-flex min-h-[48px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#1e96fc] px-4 text-sm font-medium text-[#FFFFFF] transition-colors hover:bg-[#1784e0] disabled:opacity-50"
          >
            <Send className="h-4 w-4" />
            <span className="hidden sm:inline">
              {asking ? "Checking..." : "Ask"}
            </span>
          </button>
        </form>

        {error && (
          <div className="rounded-xl border border-[#c00c0c]/30 bg-[#c00c0c]/5 px-3 py-2 text-xs font-medium text-[#c00c0c]">
            {error}
          </div>
        )}

        {asking && (
          <div className="rounded-2xl border border-[#DFE3E8] bg-[#F8F9FA] p-4 text-sm font-medium text-[#000000]">
            Checking your family spends...
          </div>
        )}

        {answer && !asking && (
          <div className="space-y-3 rounded-2xl border border-[#1e96fc]/30 bg-[#F8F9FA] p-4">
            <p className="text-sm font-normal leading-relaxed text-[#000000]">
              {answer}
            </p>

            {matchedExpenses.length > 0 && (
              <div className="space-y-2 border-t border-dashed border-[#DFE3E8] pt-3">
                <p className="text-[11px] font-medium uppercase tracking-wider text-[#000000]/65">
                  Matching Spends
                </p>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {matchedExpenses.map((exp) => (
                    <div
                      key={exp.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-[#DFE3E8] bg-[#FFFFFF] px-3 py-2"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-xs font-medium text-[#000000]">
                          {exp.note ||
                            (exp.jar_id ? jarMap.get(exp.jar_id) : null) ||
                            exp.category}
                        </p>
                        <p className="text-[11px] font-normal text-[#000000]/70">
                          {formatShortDate(exp.expense_date)}
                        </p>
                      </div>
                      <span className="shrink-0 text-sm font-medium tabular-nums text-[#000000]">
                        {formatCurrency(Number(exp.amount || 0))}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
