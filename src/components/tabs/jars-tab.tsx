"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, ChevronRight, FolderOpen, Plus } from "lucide-react";
import {
  BudgetDetails,
  DeleteBudgetDialog,
  MoveMoneyDialog,
  UnsortedSpendsDialog,
} from "@/components/budgets/budget-dialogs";
import { BudgetFormDialog } from "@/components/budgets/budget-form-dialog";
import { Pill } from "@/components/budgets/parts";
import { SavingsSection } from "@/components/budgets/savings-section";
import { budgetsSeenKey } from "@/components/first-steps-card";
import { CategoryIcon } from "@/components/category-icon";
import type { AppTabId } from "@/components/tabs/home-tab";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { PageTitle } from "@/components/ui/page-title";
import { Progress } from "@/components/ui/progress";
import type { MoneyPlace } from "@/lib/budget-actions";
import {
  getBudgetIdeas,
  getBudgetRows,
  getMonthPlan,
  getUnsorted,
  type BudgetIdea,
  type BudgetRow,
  type MonthPlan,
} from "@/lib/budget-helpers";
import { getCategoryTheme } from "@/lib/category-theme";
import { formatCurrency } from "@/lib/utils";
import type {
  BudgetJar,
  Expense,
  GoalJar,
  Household,
  Profile,
} from "@/types/database";

interface JarsTabProps {
  profile: Profile;
  members: Profile[];
  household: Household;
  jars: BudgetJar[];
  goalJars: GoalJar[];
  monthExpenses: Expense[];
  /** Also has last month, used for "you spent ... last month" */
  recentExpenses: Expense[];
  /** Budget tapped on Home: scroll to it and highlight it for a moment */
  focusJarId?: string | null;
  onFocusHandled?: () => void;
  onAddSpend: (jarId: string) => void;
  onDeleteBudget: (jar: BudgetJar, moveToId: string) => void;
  onDeleteGoal: (goal: GoalJar, place: MoneyPlace) => void;
  onNavigateTab: (tab: AppTabId) => void;
  onRefresh: () => Promise<void>;
}

type OpenDialog =
  | { kind: "form"; jarId: string | null; idea?: BudgetIdea }
  | { kind: "details" | "move" | "delete"; jarId: string }
  | { kind: "unsorted" };

function SummaryCard({
  plan,
  onSetFamilyBudget,
}: {
  plan: MonthPlan;
  onSetFamilyBudget: () => void;
}) {
  const { familyLimit, spent, left, perDay, daysLeft, planned } = plan;
  const free = familyLimit - planned;
  const percent = familyLimit > 0 ? (spent / familyLimit) * 100 : 0;
  return (
    <Card>
      <CardContent className="space-y-3 px-4 pb-3 pt-4 sm:px-6 sm:pb-4 sm:pt-6">
        {familyLimit > 0 ? (
          <>
            <div>
              <p className="text-sm text-[#000000]/75">
                {left >= 0 ? "Left this month" : "Over the family budget"}
              </p>
              <p
                className={`text-3xl font-medium tracking-tight tabular-nums ${
                  left >= 0 ? "text-[#000000]" : "text-[#ff0054]"
                }`}
              >
                {formatCurrency(Math.abs(left))}
              </p>
              <p className="text-sm text-[#000000]/75">
                {left < 0
                  ? "Try to buy only what you need."
                  : daysLeft === 1
                    ? `${formatCurrency(perDay)} for today, the last day of the month`
                    : `About ${formatCurrency(perDay)} a day for ${daysLeft} days`}
              </p>
            </div>
            <Progress
              value={percent}
              className="h-2"
              indicatorColor={percent > 85 ? "#ff0054" : "#390099"}
            />
          </>
        ) : (
          <div>
            <p className="text-sm text-[#000000]/75">Spent this month</p>
            <p className="text-3xl font-medium tracking-tight tabular-nums text-[#000000]">
              {formatCurrency(spent)}
            </p>
          </div>
        )}
        <div className="flex flex-wrap items-center justify-between gap-x-3">
          <p className="min-w-0 flex-1 basis-56 text-xs text-[#000000]/75">
            {familyLimit <= 0
              ? "Set a family budget to see what is left each day."
              : free > 0
                ? `${formatCurrency(planned)} of your ${formatCurrency(familyLimit)} family budget is planned below. ${formatCurrency(free)} is free.`
                : free === 0
                  ? `All of your ${formatCurrency(familyLimit)} family budget is planned below.`
                  : `The budgets below add up to ${formatCurrency(planned)}, which is ${formatCurrency(-free)} more than your ${formatCurrency(familyLimit)} family budget.`}
          </p>
          <button
            type="button"
            onClick={onSetFamilyBudget}
            className="min-h-[44px] text-xs font-medium text-[#390099]"
          >
            {familyLimit > 0 ? "Change family budget" : "Set family budget"}
          </button>
        </div>
      </CardContent>
    </Card>
  );
}

function BudgetListRow({
  row,
  isFocused,
  onOpen,
}: {
  row: BudgetRow;
  isFocused: boolean;
  onOpen: () => void;
}) {
  const theme = getCategoryTheme(row.jar.name);
  return (
    <button
      type="button"
      id={`budget-${row.jar.id}`}
      onClick={onOpen}
      className={`flex w-full items-center gap-3 rounded-2xl border border-[#DFE3E8] bg-[#FFFFFF] tint-purple px-3.5 py-3 text-left transition-colors hover:border-[#390099] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#390099] ${
        isFocused ? "ring-2 ring-[#390099]" : ""
      }`}
    >
      <span
        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
          row.isWarning
            ? "bg-[#ff0054]/10 text-[#ff0054]"
            : `${theme.bgClass} ${theme.textClass}`
        }`}
      >
        <CategoryIcon name={row.jar.icon} className="h-5 w-5" />
      </span>
      <span className="min-w-0 flex-1 space-y-1.5">
        <span className="flex items-baseline justify-between gap-3">
          <span className="truncate text-sm font-medium text-[#000000]">
            {row.jar.name}
          </span>
          <span className="shrink-0 text-sm font-medium tabular-nums text-[#000000]">
            {row.limit <= 0
              ? formatCurrency(row.spent)
              : row.left >= 0
                ? `${formatCurrency(row.left)} left`
                : `${formatCurrency(-row.left)} over`}
          </span>
        </span>
        <Progress
          value={row.percent}
          className="block h-1.5"
          indicatorColor={row.isWarning ? "#ff0054" : theme.color}
        />
        <span className="flex items-center justify-between gap-3 text-xs">
          <span
            className={`flex min-w-0 items-center gap-1 ${
              row.isWarning ? "font-medium text-[#ff0054]" : "text-[#000000]/75"
            }`}
          >
            {row.isWarning && <AlertTriangle className="h-3.5 w-3.5 shrink-0" />}
            {row.status}
          </span>
          {row.limit > 0 && (
            <span className="shrink-0 tabular-nums text-[#000000]/75">
              {formatCurrency(row.spent)} of {formatCurrency(row.limit)}
            </span>
          )}
        </span>
      </span>
      <ChevronRight className="h-4 w-4 shrink-0 text-[#000000]/45" />
    </button>
  );
}

export function JarsTab({
  profile,
  members,
  household,
  jars,
  goalJars,
  monthExpenses,
  recentExpenses,
  focusJarId = null,
  onFocusHandled,
  onAddSpend,
  onDeleteBudget,
  onDeleteGoal,
  onNavigateTab,
  onRefresh,
}: JarsTabProps) {
  const [dialog, setDialog] = useState<OpenDialog | null>(null);
  const close = () => setDialog(null);

  // Ticks "Check your budgets" in the first steps on Home
  useEffect(() => {
    window.localStorage.setItem(budgetsSeenKey(household.id), "1");
  }, [household.id]);

  useEffect(() => {
    if (!focusJarId) return;
    // Wait for the app to finish its own scroll-to-top on tab change
    const scrollTimer = setTimeout(() => {
      document
        .getElementById(`budget-${focusJarId}`)
        ?.scrollIntoView({ block: "center" });
    }, 60);
    const clearTimer = setTimeout(() => onFocusHandled?.(), 2500);
    return () => {
      clearTimeout(scrollTimer);
      clearTimeout(clearTimer);
    };
  }, [focusJarId, onFocusHandled]);

  const rows = getBudgetRows(jars, monthExpenses);
  const unsorted = getUnsorted(monthExpenses);
  const unsortedTotal = unsorted.reduce((t, e) => t + Number(e.amount || 0), 0);
  const plan = getMonthPlan(
    Number(household.monthly_budget_limit || 0),
    jars,
    monthExpenses
  );
  const openRow =
    dialog && "jarId" in dialog
      ? rows.find((r) => r.jar.id === dialog.jarId)
      : undefined;

  return (
    <div className="space-y-6">
      <PageTitle
        title="Monthly Budgets"
        detail="Plan your spends and see what is left"
      />

      <SummaryCard plan={plan} onSetFamilyBudget={() => onNavigateTab("family")} />

      <section aria-label="Budgets" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-base font-medium text-[#000000]">Your budgets</h3>
          {jars.length > 0 && (
            <Button
              type="button"
              onClick={() => setDialog({ kind: "form", jarId: null })}
            >
              <Plus className="h-4 w-4" />
              New Budget
            </Button>
          )}
        </div>

        {jars.length === 0 ? (
          <Card>
            <CardContent className="space-y-3 px-4 py-5 sm:px-6 sm:pt-5">
              <div>
                <p className="text-base font-medium text-[#000000]">
                  Make your first budget
                </p>
                <p className="text-sm text-[#000000]/75">
                  Pick what you want to keep an eye on. Spendli tells you before
                  it runs out.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {getBudgetIdeas(jars).map((idea) => (
                  <Pill
                    key={idea.name}
                    active={false}
                    onClick={() => setDialog({ kind: "form", jarId: null, idea })}
                  >
                    {idea.name}
                  </Pill>
                ))}
              </div>
            </CardContent>
          </Card>
        ) : (
          <div className="grid grid-cols-1 gap-2.5 lg:grid-cols-2 lg:gap-3">
            {rows.map((row) => (
              <BudgetListRow
                key={row.jar.id}
                row={row}
                isFocused={focusJarId === row.jar.id}
                onOpen={() => setDialog({ kind: "details", jarId: row.jar.id })}
              />
            ))}
            {unsorted.length > 0 && (
              <button
                type="button"
                onClick={() => setDialog({ kind: "unsorted" })}
                className="flex w-full items-center gap-3 rounded-2xl border border-dashed border-[#D1D5DB] px-3.5 py-3 text-left hover:border-[#390099]"
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#390099]/10 text-[#390099]">
                  <FolderOpen className="h-5 w-5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline justify-between gap-3 text-sm font-medium text-[#000000]">
                    <span>Not in any budget</span>
                    <span className="tabular-nums">{formatCurrency(unsortedTotal)}</span>
                  </span>
                  <span className="block text-xs text-[#000000]/75">
                    {unsorted.length} {unsorted.length === 1 ? "spend" : "spends"}.
                    Tap to pick a budget.
                  </span>
                </span>
                <ChevronRight className="h-4 w-4 shrink-0 text-[#000000]/45" />
              </button>
            )}
          </div>
        )}
      </section>

      <SavingsSection
        household={household}
        goals={goalJars}
        onDeleteGoal={onDeleteGoal}
        onRefresh={onRefresh}
      />

      {dialog?.kind === "form" && (!dialog.jarId || openRow) && (
        <BudgetFormDialog
          householdId={household.id}
          jars={jars}
          expenses={recentExpenses}
          jar={openRow?.jar ?? null}
          idea={dialog.idea}
          onClose={close}
          onDelete={(jar) => setDialog({ kind: "delete", jarId: jar.id })}
          onRefresh={onRefresh}
        />
      )}
      {dialog?.kind === "details" && openRow && (
        <BudgetDetails
          row={openRow}
          expenses={recentExpenses}
          members={members}
          meId={profile.id}
          canMove={
            openRow.limit > 0 &&
            rows.some((r) => r !== openRow && r.limit > 0 && r.left > 0)
          }
          onAddSpend={() => onAddSpend(openRow.jar.id)}
          onEdit={() => setDialog({ kind: "form", jarId: openRow.jar.id })}
          onMove={() => setDialog({ kind: "move", jarId: openRow.jar.id })}
          onClose={close}
        />
      )}
      {dialog?.kind === "move" && openRow && (
        <MoveMoneyDialog
          to={openRow}
          rows={rows}
          onClose={close}
          onRefresh={onRefresh}
        />
      )}
      {dialog?.kind === "delete" && openRow && (
        <DeleteBudgetDialog
          row={openRow}
          jars={jars}
          meId={profile.id}
          onClose={close}
          onConfirm={(moveToId) => {
            onDeleteBudget(openRow.jar, moveToId);
            close();
          }}
        />
      )}
      {dialog?.kind === "unsorted" && (
        <UnsortedSpendsDialog
          spends={unsorted}
          jars={jars}
          members={members}
          meId={profile.id}
          onClose={close}
          onRefresh={onRefresh}
        />
      )}
    </div>
  );
}
