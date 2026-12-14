"use client";

import { useState } from "react";
import { AlertTriangle, Pencil, Plus, Trash2 } from "lucide-react";
import type { BudgetJar, Expense, GoalJar, Household } from "@/types/database";
import { JAR_ICON_OPTIONS } from "@/lib/constants";
import { getCategoryTheme } from "@/lib/category-theme";
import { formatCurrency } from "@/lib/utils";
import { createClient } from "@/lib/supabase/client";
import { CategoryIcon } from "@/components/category-icon";
import { GoalJarsSection } from "@/components/goal-jars-section";
import { RainyDayCard } from "@/components/rainy-day-card";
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

interface JarsTabProps {
  household: Household;
  jars: BudgetJar[];
  goalJars?: GoalJar[];
  monthExpenses: Expense[];
  onRefresh: () => Promise<void>;
}

export function JarsTab({
  household,
  jars,
  goalJars = [],
  monthExpenses,
  onRefresh,
}: JarsTabProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [editingJar, setEditingJar] = useState<BudgetJar | null>(null);
  const [jarName, setJarName] = useState("");
  const [jarLimit, setJarLimit] = useState("5000");
  const [jarIcon, setJarIcon] = useState("shopping-basket");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const sharedExpenses = monthExpenses.filter((e) => !e.is_private);

  function openCreateModal() {
    setEditingJar(null);
    setJarName("");
    setJarLimit("5000");
    setJarIcon("shopping-basket");
    setError(null);
    setModalOpen(true);
  }

  function openEditModal(jar: BudgetJar) {
    setEditingJar(jar);
    setJarName(jar.name);
    setJarLimit(String(Math.round(Number(jar.monthly_limit || 0))));
    setJarIcon(jar.icon || "wallet");
    setError(null);
    setModalOpen(true);
  }

  async function handleSaveJar(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!jarName.trim()) {
      setError("Please enter a jar name.");
      return;
    }

    const limitNum = Math.max(0, Number(jarLimit) || 0);
    setSaving(true);
    try {
      const supabase = createClient();

      if (editingJar) {
        const { error: updateErr } = await supabase
          .from("budget_jars")
          .update({
            name: jarName.trim(),
            monthly_limit: limitNum,
            icon: jarIcon,
          })
          .eq("id", editingJar.id);

        if (updateErr) {
          setError(updateErr.message);
          return;
        }
      } else {
        const { error: insertErr } = await supabase
          .from("budget_jars")
          .insert({
            household_id: household.id,
            name: jarName.trim(),
            monthly_limit: limitNum,
            icon: jarIcon,
          });

        if (insertErr) {
          setError(insertErr.message);
          return;
        }
      }

      setModalOpen(false);
      await onRefresh();
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteJar(jarId: string) {
    setSaving(true);
    try {
      const supabase = createClient();
      const { error: delErr } = await supabase
        .from("budget_jars")
        .delete()
        .eq("id", jarId);
      if (delErr) {
        setError(delErr.message);
        return;
      }
      setModalOpen(false);
      await onRefresh();
    } finally {
      setSaving(false);
    }
  }

  const totalAllocated = jars.reduce(
    (sum, j) => sum + Number(j.monthly_limit || 0),
    0
  );

  return (
    <div className="space-y-6">
      <RainyDayCard household={household} onRefresh={onRefresh} />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-medium text-[#000000]">Monthly Budgets</h2>
          <p className="text-sm font-normal text-[#000000]/70">
            Total monthly budget: {formatCurrency(totalAllocated)}
          </p>
        </div>
        <Button type="button" onClick={openCreateModal}>
          <Plus className="h-4 w-4" />
          New Budget
        </Button>
      </div>

      {/* Fluid 1->2->3->4 Column Jars Grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 xl:gap-6">
        {jars.map((jar) => {
          const spent = sharedExpenses
            .filter((e) => e.jar_id === jar.id)
            .reduce((sum, e) => sum + Number(e.amount || 0), 0);
          const limit = Number(jar.monthly_limit || 0);
          const pct = limit > 0 ? (spent / limit) * 100 : 0;
          const isOver85 = pct > 85;
          const isExceeded = spent > limit && limit > 0;
          const left = limit - spent;
          const theme = getCategoryTheme(jar.name);

          return (
            <Card key={jar.id}>
              <CardContent className="space-y-4 pt-5 sm:pt-6">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div
                      className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${
                        isOver85
                          ? "bg-[#ff0054]/10 text-[#ff0054]"
                          : `${theme.bgClass} ${theme.textClass}`
                      }`}
                    >
                      <CategoryIcon name={jar.icon} className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="truncate text-base font-medium text-[#000000]">
                        {jar.name}
                      </h3>
                      <p className="text-sm font-normal text-[#000000]/70">
                        {formatCurrency(spent)} of {formatCurrency(limit)}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    aria-label={`Edit ${jar.name}`}
                    onClick={() => openEditModal(jar)}
                    className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#919EAB]/20 bg-[#F4F6F8] text-[#000000] transition-colors hover:bg-[#E5E7EB]/60"
                  >
                    <Pencil className="h-4 w-4" />
                  </button>
                </div>

                <Progress
                  value={pct}
                  indicatorColor={isOver85 ? "#ff0054" : theme.color}
                />

                <div className="flex flex-wrap items-center justify-between gap-2">
                  {isOver85 ? (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[#ff0054]/10 px-2.5 py-1 text-xs font-medium text-[#ff0054]">
                      <AlertTriangle className="h-3.5 w-3.5" />
                      {isExceeded
                        ? `Over by ${formatCurrency(Math.abs(left))}`
                        : `Almost Full (${Math.round(pct)}%)`}
                    </span>
                  ) : (
                    <span className="inline-flex items-center rounded-full bg-[#9e0059]/10 px-2.5 py-1 text-xs font-medium text-[#9e0059]">
                      {formatCurrency(Math.max(0, left))} left
                    </span>
                  )}

                  <span className="text-xs font-medium text-[#000000]/65">
                    {Math.round(pct)}%
                  </span>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Special Occasion & Sinking Funds ("Goal Jars") */}
      <GoalJarsSection
        household={household}
        goalJars={goalJars}
        onRefresh={onRefresh}
      />

      {/* Create / Edit Jar Dialog */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {editingJar ? "Edit Budget Jar" : "Create New Budget Jar"}
            </DialogTitle>
          </DialogHeader>

          <form onSubmit={handleSaveJar} className="mt-3 space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="jarName">Jar Name</Label>
              <Input
                id="jarName"
                placeholder="e.g. Kitchen & Groceries"
                value={jarName}
                onChange={(e) => setJarName(e.target.value)}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="jarLimit">Monthly Limit (₹)</Label>
              <Input
                id="jarLimit"
                type="number"
                inputMode="numeric"
                min="0"
                value={jarLimit}
                onChange={(e) => setJarLimit(e.target.value)}
                required
              />
            </div>

            <div className="space-y-2">
              <Label>Choose an Icon</Label>
              <div className="grid grid-cols-4 gap-2">
                {JAR_ICON_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setJarIcon(opt.id)}
                    className={`flex min-h-[54px] flex-col items-center justify-center gap-1 rounded-xl border p-2 text-xs font-medium transition-colors ${
                      jarIcon === opt.id
                        ? "border-[#9e0059] bg-[#9e0059] text-[#FFFFFF] shadow-sm"
                        : "border-[#919EAB]/20 bg-[#F4F6F8] text-[#000000]"
                    }`}
                  >
                    <CategoryIcon name={opt.id} className="h-5 w-5" />
                    <span className="max-w-full truncate">{opt.label}</span>
                  </button>
                ))}
              </div>
            </div>

            {error && (
              <p className="rounded-xl border border-[#ff0054]/40 bg-[#ff0054]/5 p-3 text-sm font-medium text-[#ff0054]">
                {error}
              </p>
            )}

            <div className="space-y-2 pt-1">
              <Button
                type="submit"
                size="lg"
                className="w-full"
                disabled={saving}
              >
                {saving
                  ? "Saving..."
                  : editingJar
                  ? "Save Changes"
                  : "Create Budget Jar"}
              </Button>

              {editingJar && (
                <Button
                  type="button"
                  variant="danger"
                  size="lg"
                  className="w-full"
                  disabled={saving}
                  onClick={() => handleDeleteJar(editingJar.id)}
                >
                  <Trash2 className="h-4 w-4" />
                  Delete This Jar
                </Button>
              )}
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
