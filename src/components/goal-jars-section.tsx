"use client";

import { useState } from "react";
import {
  Banknote,
  Calendar,
  Landmark,
  Plus,
  Target,
  Trash2,
} from "lucide-react";
import type { GoalJar, Household, PaymentMethod } from "@/types/database";
import { deductPurseForExpense } from "@/lib/household-actions";
import { getCategoryTheme } from "@/lib/category-theme";
import { calculateSuggestedMonthlySave } from "@/lib/smart-saving-helpers";
import { createClient } from "@/lib/supabase/client";
import { formatCurrency, formatShortDate } from "@/lib/utils";
import { CategoryIcon } from "@/components/category-icon";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";

interface GoalJarsSectionProps {
  household: Household;
  goalJars: GoalJar[];
  onRefresh: () => Promise<void>;
}

const GOAL_TEMPLATES = [
  { title: "School Annual Fees", icon: "graduation-cap", amount: "25000" },
  { title: "Festival Shopping", icon: "gift", amount: "15000" },
  { title: "Family Holiday", icon: "car", amount: "30000" },
  { title: "Insurance Renewal", icon: "heart-pulse", amount: "12000" },
];

export function GoalJarsSection({
  household,
  goalJars,
  onRefresh,
}: GoalJarsSectionProps) {
  const [createOpen, setCreateOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [icon, setIcon] = useState("gift");
  const [targetAmount, setTargetAmount] = useState("");
  const [targetDate, setTargetDate] = useState(() => {
    const d = new Date();
    d.setMonth(d.getMonth() + 6);
    return d.toISOString().slice(0, 10);
  });
  const [savingNew, setSavingNew] = useState(false);

  const [addMoneyJar, setAddMoneyJar] = useState<GoalJar | null>(null);
  const [addAmount, setAddAmount] = useState("1000");
  const [addPurse, setAddPurse] = useState<PaymentMethod>("bank");
  const [savingAdd, setSavingAdd] = useState(false);

  async function handleCreateGoal(e: React.FormEvent) {
    e.preventDefault();
    const numeric = Number(targetAmount);
    if (!title.trim() || !Number.isFinite(numeric) || numeric <= 0) return;

    setSavingNew(true);
    try {
      const supabase = createClient();
      await supabase.from("goal_jars").insert({
        household_id: household.id,
        title: title.trim(),
        icon,
        target_amount: numeric,
        saved_amount: 0,
        target_date: targetDate,
        is_family_treat_jar: /treat|dinner/i.test(title),
      });
      setTitle("");
      setTargetAmount("");
      setCreateOpen(false);
      await onRefresh();
    } finally {
      setSavingNew(false);
    }
  }

  async function handleAddMoney(e: React.FormEvent) {
    e.preventDefault();
    if (!addMoneyJar) return;
    const numeric = Number(addAmount);
    if (!Number.isFinite(numeric) || numeric <= 0) return;

    setSavingAdd(true);
    try {
      const supabase = createClient();
      const nextSaved = Number(addMoneyJar.saved_amount || 0) + numeric;
      await supabase
        .from("goal_jars")
        .update({ saved_amount: nextSaved })
        .eq("id", addMoneyJar.id);

      await deductPurseForExpense(household, numeric, addPurse);
      setAddMoneyJar(null);
      await onRefresh();
    } finally {
      setSavingAdd(false);
    }
  }

  async function handleDeleteGoal(id: string) {
    const supabase = createClient();
    await supabase.from("goal_jars").delete().eq("id", id);
    await onRefresh();
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-2 text-lg font-medium text-[#000000]">
            <Target className="h-5 w-5 text-[#390099]" />
            Goal Jars (Special Savings)
          </h3>
          <p className="text-sm font-normal text-[#000000]/75">
            Save little by little for School Fees, Festivals, or Family Trips
          </p>
        </div>

        <Button
          type="button"
          variant="outline"
          onClick={() => setCreateOpen(true)}
          className="border-[#390099]/40 text-[#390099] hover:bg-[#390099]/10"
        >
          <Plus className="h-4 w-4" />
          New Goal Jar
        </Button>
      </div>

      {goalJars.length === 0 ? (
        <Card className="border-dashed border-[#DFE3E8]">
          <CardContent className="space-y-3 px-4 py-8 text-center">
            <p className="text-sm font-medium text-[#000000]">
              No Goal Jars created yet
            </p>
            <p className="text-xs font-normal text-[#000000]/70">
              Start saving slowly for big upcoming expenses like School Fees or
              Festival Shopping.
            </p>
            <Button
              type="button"
              size="default"
              onClick={() => setCreateOpen(true)}
            >
              <Plus className="h-4 w-4" />
              Create First Goal Jar
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {goalJars.map((jar) => {
            const target = Number(jar.target_amount || 0);
            const saved = Number(jar.saved_amount || 0);
            const pct = target > 0 ? Math.min(100, (saved / target) * 100) : 0;
            const monthlySave = calculateSuggestedMonthlySave(jar);
            const isComplete = saved >= target && target > 0;
            const theme = getCategoryTheme(jar.title);

            return (
              <Card key={jar.id} className="bg-[#FFFFFF]">
                <CardContent className="space-y-3.5 px-4 pb-4 pt-4 sm:px-6 sm:pb-6 sm:pt-6">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-3">
                      <div
                        className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${
                          isComplete
                            ? "bg-[#9e0059]/10 text-[#9e0059]"
                            : `${theme.bgClass} ${theme.textClass}`
                        }`}
                      >
                        <CategoryIcon name={jar.icon} className="h-5 w-5" />
                      </div>
                      <div className="min-w-0">
                        <h4 className="truncate text-base font-medium text-[#000000]">
                          {jar.title}
                        </h4>
                        <p className="flex items-center gap-1 text-xs font-normal text-[#000000]/70">
                          <Calendar className="h-3.5 w-3.5" />
                          By {formatShortDate(jar.target_date)}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      aria-label={`Delete ${jar.title}`}
                      onClick={() => handleDeleteGoal(jar.id)}
                      className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-[#ff0054] hover:bg-[#ff0054]/10"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-lg font-medium tabular-nums text-[#000000]">
                      {formatCurrency(saved)}{" "}
                      <span className="text-xs font-normal text-[#000000]/70">
                        of {formatCurrency(target)}
                      </span>
                    </span>
                    <span className="text-xs font-medium text-[#390099]">
                      {Math.round(pct)}%
                    </span>
                  </div>

                  <Progress
                    value={pct}
                    indicatorColor={isComplete ? "#9e0059" : theme.color}
                  />

                  <div className="flex items-center justify-between gap-2 pt-1">
                    {isComplete ? (
                      <span className="inline-flex items-center rounded-full bg-[#9e0059]/10 px-2.5 py-1 text-xs font-medium text-[#9e0059]">
                        Goal Reached!
                      </span>
                    ) : (
                      <span className="inline-flex items-center rounded-full bg-[#390099]/10 px-2.5 py-1 text-xs font-medium text-[#390099]">
                        Set aside {formatCurrency(monthlySave)}/mo
                      </span>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        setAddAmount(String(Math.min(Math.max(monthlySave, 500), 5000)));
                        setAddPurse("bank");
                        setAddMoneyJar(jar);
                      }}
                      className="inline-flex min-h-[44px] shrink-0 items-center gap-1 rounded-xl bg-[#390099] px-3.5 text-xs font-medium text-[#FFFFFF] transition-colors hover:bg-[#2a0073]"
                    >
                      <Plus className="h-4 w-4" />
                      Add Money
                    </button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Create New Goal Jar Modal */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create Goal Jar</DialogTitle>
          </DialogHeader>

          <form onSubmit={handleCreateGoal} className="mt-3 space-y-4">
            <div className="space-y-1.5">
              <Label>Quick Pick</Label>
              <div className="grid grid-cols-2 gap-2">
                {GOAL_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.title}
                    type="button"
                    onClick={() => {
                      setTitle(tpl.title);
                      setIcon(tpl.icon);
                      setTargetAmount(tpl.amount);
                    }}
                    className="flex min-h-[44px] items-center gap-2 rounded-xl border border-[#DFE3E8] bg-[#F8F9FA] px-3 text-left text-xs font-medium text-[#000000] hover:border-[#390099]"
                  >
                    <CategoryIcon name={tpl.icon} className="h-4 w-4 text-[#390099]" />
                    <span className="truncate">{tpl.title}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="goalTitle">Goal Name</Label>
              <Input
                id="goalTitle"
                placeholder="e.g. Festival Shopping"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="goalTarget">Target Amount (₹)</Label>
                <Input
                  id="goalTarget"
                  type="number"
                  min="100"
                  placeholder="15000"
                  value={targetAmount}
                  onChange={(e) => setTargetAmount(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="goalDate">Target Date</Label>
                <Input
                  id="goalDate"
                  type="date"
                  value={targetDate}
                  onChange={(e) => setTargetDate(e.target.value)}
                  required
                />
              </div>
            </div>

            <Button type="submit" size="lg" className="w-full" disabled={savingNew}>
              {savingNew ? "Creating..." : "Create Goal Jar"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      {/* Add Money to Goal Jar Modal */}
      <Dialog
        open={Boolean(addMoneyJar)}
        onOpenChange={(open) => !open && setAddMoneyJar(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add Money to {addMoneyJar?.title}</DialogTitle>
          </DialogHeader>

          <form onSubmit={handleAddMoney} className="mt-3 space-y-4">
            <div className="grid grid-cols-4 gap-2">
              {[500, 1000, 2000, 5000].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setAddAmount(String(preset))}
                  className={`h-9 rounded-full border text-xs font-medium ${
                    Number(addAmount) === preset
                      ? "border-[#9e0059] bg-[#9e0059] text-[#FFFFFF] shadow-sm"
                      : "border-[#DFE3E8] bg-[#F8F9FA] text-[#000000]"
                  }`}
                >
                  ₹{preset}
                </button>
              ))}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="goalAddAmt">Amount (₹)</Label>
              <Input
                id="goalAddAmt"
                type="number"
                min="1"
                value={addAmount}
                onChange={(e) => setAddAmount(e.target.value)}
                required
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setAddPurse("cash")}
                className={`flex h-10 items-center justify-center gap-1.5 rounded-xl border text-xs font-medium sm:text-sm ${
                  addPurse === "cash"
                    ? "border-[#9e0059] bg-[#9e0059] text-[#FFFFFF] shadow-sm"
                    : "border-[#DFE3E8] bg-[#F8F9FA] text-[#000000]"
                }`}
              >
                <Banknote className="h-4 w-4" />
                Cash in Hand
              </button>
              <button
                type="button"
                onClick={() => setAddPurse("bank")}
                className={`flex h-10 items-center justify-center gap-1.5 rounded-xl border text-xs font-medium sm:text-sm ${
                  addPurse === "bank"
                    ? "border-[#9e0059] bg-[#9e0059] text-[#FFFFFF] shadow-sm"
                    : "border-[#DFE3E8] bg-[#F8F9FA] text-[#000000]"
                }`}
              >
                <Landmark className="h-4 w-4" />
                Bank &amp; Online
              </button>
            </div>

            <Button type="submit" size="lg" className="w-full" disabled={savingAdd}>
              {savingAdd ? "Saving..." : "Save to Goal Jar"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
