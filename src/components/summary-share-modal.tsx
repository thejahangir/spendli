"use client";

import { useState } from "react";
import { Check, Copy, Share2 } from "lucide-react";
import type { BudgetJar, Expense, Household, Profile } from "@/types/database";
import { formatCurrency } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface SummaryShareModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  household: Household;
  monthLabel: string;
  jars: BudgetJar[];
  monthExpenses: Expense[];
  members: Profile[];
}

export function SummaryShareModal({
  open,
  onOpenChange,
  household,
  monthLabel,
  jars,
  monthExpenses,
  members,
}: SummaryShareModalProps) {
  const [copied, setCopied] = useState(false);

  const sharedExpenses = monthExpenses.filter((e) => !e.is_private);
  const totalSpent = sharedExpenses.reduce(
    (sum, e) => sum + Number(e.amount || 0),
    0
  );
  const budgetLimit = Number(household.monthly_budget_limit || 0);
  const remaining = budgetLimit - totalSpent;

  const jarBreakdown = jars.map((jar) => {
    const spent = sharedExpenses
      .filter((e) => e.jar_id === jar.id)
      .reduce((sum, e) => sum + Number(e.amount || 0), 0);
    return { ...jar, spent };
  });

  const memberContributions = members.map((member) => {
    const contributed = sharedExpenses
      .filter((e) => e.user_id === member.id)
      .reduce((sum, e) => sum + Number(e.amount || 0), 0);
    return { ...member, contributed };
  });

  function buildShareText(): string {
    const lines: string[] = [
      `🏠 *${household.name} — ${monthLabel} Summary*`,
      ``,
      `Total Family Spend: *${formatCurrency(totalSpent)}*`,
      `Monthly Budget: ${formatCurrency(budgetLimit)}`,
      remaining >= 0
        ? `Remaining: ${formatCurrency(remaining)}`
        : `Over Budget by: ${formatCurrency(Math.abs(remaining))}`,
      ``,
      `📦 *Budget Jars:*`,
      ...jarBreakdown.map(
        (j) =>
          `• ${j.name}: ${formatCurrency(j.spent)} / ${formatCurrency(
            j.monthly_limit
          )}`
      ),
      ``,
      `👨‍👩‍👧‍👦 *Member Contributions:*`,
      ...memberContributions.map(
        (m) =>
          `• ${m.full_name || "Family Member"}: ${formatCurrency(m.contributed)}`
      ),
      ``,
      `Tracked with Spendli`,
    ];
    return lines.join("\n");
  }

  async function handleCopy() {
    const text = buildShareText();
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // Fallback
    }
  }

  function handleWhatsAppShare() {
    const encoded = encodeURIComponent(buildShareText());
    window.open(`https://wa.me/?text=${encoded}`, "_blank", "noopener,noreferrer");
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="border border-[#E5E7EB] bg-[#FFFFFF] text-[#000000]">
        <DialogHeader>
          <DialogTitle>Monthly Family Summary</DialogTitle>
        </DialogHeader>

        {/* Shareable Summary Card */}
        <div className="mt-2 rounded-2xl border border-[#1e96fc]/40 bg-[#FFFFFF] p-4 text-[#000000]">
          <div className="border-b border-[#E5E7EB] pb-3">
            <p className="text-xs font-medium uppercase tracking-wider text-[#1e96fc]">
              {monthLabel}
            </p>
            <h3 className="text-xl font-medium text-[#000000]">
              {household.name}
            </h3>
          </div>

          <div className="my-4 grid grid-cols-2 gap-3 rounded-xl border border-[#E5E7EB] bg-[#F8F9FA] p-3.5">
            <div>
              <p className="text-xs font-normal text-[#000000]/75">
                Total Spent
              </p>
              <p className="text-xl font-medium text-[#000000]">
                {formatCurrency(totalSpent)}
              </p>
            </div>
            <div>
              <p className="text-xs font-normal text-[#000000]/75">
                Monthly Budget
              </p>
              <p className="text-xl font-medium text-[#000000]">
                {formatCurrency(budgetLimit)}
              </p>
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-sm font-medium text-[#000000]">
              Budget Jars Breakdown
            </p>
            {jarBreakdown.map((jar) => {
              const pct =
                jar.monthly_limit > 0
                  ? (jar.spent / Number(jar.monthly_limit)) * 100
                  : 0;
              const isAlert = pct > 85;
              return (
                <div
                  key={jar.id}
                  className="flex items-center justify-between rounded-xl border border-[#E5E7EB] bg-[#F8F9FA] px-3 py-2 text-sm"
                >
                  <span className="font-normal text-[#000000]">{jar.name}</span>
                  <span
                    className={`font-medium ${
                      isAlert ? "text-[#c00c0c]" : "text-[#000000]"
                    }`}
                  >
                    {formatCurrency(jar.spent)} /{" "}
                    {formatCurrency(jar.monthly_limit)}
                  </span>
                </div>
              );
            })}
          </div>

          <div className="mt-4 space-y-2">
            <p className="text-sm font-medium text-[#000000]">
              Member Contributions (Shared)
            </p>
            {memberContributions.map((member) => (
              <div
                key={member.id}
                className="flex items-center justify-between rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] px-3 py-2 text-sm"
              >
                <span className="font-normal text-[#000000]">
                  {member.full_name || "Family Member"}
                </span>
                <span className="font-medium text-[#000000]">
                  {formatCurrency(member.contributed)}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Button
            type="button"
            variant="green"
            size="lg"
            onClick={handleWhatsAppShare}
            className="w-full"
          >
            <Share2 className="h-5 w-5" />
            Share on WhatsApp
          </Button>
          <Button
            type="button"
            variant="outline"
            size="lg"
            onClick={handleCopy}
            className="w-full"
          >
            {copied ? (
              <>
                <Check className="h-5 w-5 text-[#008000]" />
                Copied!
              </>
            ) : (
              <>
                <Copy className="h-5 w-5" />
                Copy Summary
              </>
            )}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
