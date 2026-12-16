"use client";

import { Button } from "@/components/ui/button";
import { useMemo, useState } from "react";
import { ArrowRight, ChevronDown, Lock, Receipt, Trash2 } from "lucide-react";
import type { BudgetJar, Expense, Profile } from "@/types/database";
import { spendLook } from "@/lib/spend-look";
import { formatCurrency, formatShortDate, getTodayIso } from "@/lib/utils";
import { CategoryIcon } from "@/components/category-icon";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { MemberAvatar } from "@/components/ui/member-avatar";
import { ReplyMarks, SpendReplies } from "@/components/replies/spend-replies";
import { Collapse } from "@/components/ui/collapse";

interface RecentActivityCardProps {
  profile: Profile;
  members: Profile[];
  jars: BudgetJar[];
  monthExpenses: Expense[];
  onDeleteExpense: (expense: Expense) => void;
  onAddClick: () => void;
  onSeeAll: () => void;
  className?: string;
}

/** Enough to see what is new. The rest is in Month Wise Summary. */
const FIRST_FEW = 3;

function addDaysToIso(baseIso: string, delta: number): string {
  const d = new Date(`${baseIso}T00:00:00`);
  d.setDate(d.getDate() + delta);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(
    2,
    "0"
  )}-${String(d.getDate()).padStart(2, "0")}`;
}

export function RecentActivityCard({
  profile,
  members,
  jars,
  monthExpenses,
  onDeleteExpense,
  onAddClick,
  onSeeAll,
  className,
}: RecentActivityCardProps) {
  const [openExpenseId, setOpenExpenseId] = useState<string | null>(null);

  const todayIso = getTodayIso();
  const yesterdayIso = useMemo(() => addDaysToIso(todayIso, -1), [todayIso]);

  const memberMap = useMemo(
    () => new Map(members.map((m) => [m.id, m])),
    [members]
  );
  const jarMap = useMemo(() => new Map(jars.map((j) => [j.id, j])), [jars]);

  const dayName = (iso: string) =>
    iso === todayIso
      ? "Today"
      : iso === yesterdayIso
        ? "Yesterday"
        : formatShortDate(iso);

  const renderSpend = (expense: Expense) => {
    const author = memberMap.get(expense.user_id);
    const authorIndex = members.findIndex((m) => m.id === expense.user_id);
    const jar = expense.jar_id ? jarMap.get(expense.jar_id) : null;
    const jarLabel = jar?.name || expense.category;
    const isCash = expense.payment_method === "cash";
    const { icon, theme } = spendLook(expense);
    const isOwn = expense.user_id === profile.id;
    const isOpen = openExpenseId === expense.id;
    const detailsId = `spend-details-${expense.id}`;

    return (
      <div key={expense.id}>
        <button
          type="button"
          aria-expanded={isOpen}
          aria-controls={detailsId}
          onClick={() => setOpenExpenseId(isOpen ? null : expense.id)}
          className="flex w-full items-center justify-between gap-3 rounded-xl py-2.5 text-left transition-colors hover:bg-[#F8F9FA]"
        >
          <div className="flex min-w-0 items-center gap-3">
            <div
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl ${theme.bgClass} ${theme.textClass}`}
            >
              <CategoryIcon name={icon} className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-[#000000]">
                {expense.note || jarLabel}
              </p>
              <div className="mt-1 flex flex-wrap items-center gap-2 text-xs font-normal text-[#000000]">
                <MemberAvatar
                  member={author}
                  colorIndex={authorIndex >= 0 ? authorIndex : undefined}
                  size="xs"
                  showName
                  isCurrentUser={expense.user_id === profile.id}
                />
                <span>{dayName(expense.expense_date)}</span>
                {expense.is_private && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#F8F9FA] px-2 py-0.5 text-[11px] font-medium">
                    <Lock className="h-3 w-3" />
                    Private
                  </span>
                )}
                <ReplyMarks spend={expense} />
              </div>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <span className="text-sm font-medium tabular-nums text-[#000000]">
              {formatCurrency(Number(expense.amount))}
            </span>

            <ChevronDown
              className={`h-4 w-4 text-[#919EAB] transition-transform ${isOpen ? "rotate-180" : ""}`}
            />
          </div>
        </button>

        <Collapse open={isOpen} id={detailsId}>
          <div className="mb-2.5 space-y-2 rounded-xl bg-[#F8F9FA] px-3.5 py-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0 flex-1 break-words text-xs font-normal text-[#000000]">
                {expense.note && <p className="font-medium">{expense.note}</p>}
                {[
                  formatShortDate(expense.expense_date),
                  jarLabel,
                  isCash ? "Paid in cash" : "Paid from bank",
                ].join(" • ")}
                {!isOwn && (
                  <p className="mt-0.5 text-[#000000]/70">
                    Only the person who added this can delete it
                  </p>
                )}
              </div>
              {isOwn && (
                <button
                  type="button"
                  onClick={() => {
                    setOpenExpenseId(null);
                    onDeleteExpense(expense);
                  }}
                  className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl px-3 text-xs font-medium text-[#c00c0c] transition-colors hover:bg-[#c00c0c]/10"
                >
                  <Trash2 className="h-4 w-4" />
                  Delete
                </button>
              )}
            </div>
            <SpendReplies spend={expense} />
          </div>
        </Collapse>
      </div>
    );
  };

  return (
    <Card className={`flex flex-col ${className ?? ""}`}>
      <CardHeader className="space-y-3 pb-3">
        <CardTitle>Recent Family Spends</CardTitle>
      </CardHeader>

      <CardContent className="flex flex-1 flex-col gap-4">
        {monthExpenses.length === 0 ? (
          <EmptyState
            icon={Receipt}
            title="No expenses logged this month yet"
            description="Keep your family budget crystal clear - tap below to log your first grocery, milk, or bill spend in 3 seconds."
            actionLabel="Log your first expense"
            onAction={onAddClick}
          />
        ) : (
          <div className="divide-y divide-dashed divide-[#DFE3E8]">
            {monthExpenses.slice(0, FIRST_FEW).map(renderSpend)}
          </div>
        )}

        {monthExpenses.length > FIRST_FEW && (
          <Button
            type="button"
            variant="outline"
            size="lg"
            onClick={onSeeAll}
            className="w-full"
          >
            See all spends
            <ArrowRight />
          </Button>
        )}
      </CardContent>
    </Card>
  );
}
