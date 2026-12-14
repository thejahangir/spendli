"use client";

import { useState } from "react";
import {
  Banknote,
  CalendarClock,
  Check,
  Landmark,
  Minus,
  Pencil,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
} from "lucide-react";
import type {
  BudgetJar,
  Household,
  PaymentMethod,
  Profile,
  Vendor,
} from "@/types/database";
import {
  deductPurseForExpense,
  findVendorJarId,
} from "@/lib/household-actions";
import { expensePhoneAlert, pushFamilyAlert } from "@/lib/native-notify";
import { createClient } from "@/lib/supabase/client";
import { formatCurrency, formatShortDate, getTodayIso } from "@/lib/utils";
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

interface VendorsTabProps {
  profile: Profile;
  household: Household;
  jars: BudgetJar[];
  vendors: Vendor[];
  onRefresh: () => Promise<void>;
}

const HELPER_SUGGESTIONS = [
  { shortLabel: "Maid", label: "Maid / House Help", rate: 3000, dueDay: 5, keyword: "maid" },
  { shortLabel: "Milkman", label: "Milkman", rate: 1800, dueDay: 5, keyword: "milk" },
  { shortLabel: "Cook", label: "Cook", rate: 4000, dueDay: 5, keyword: "cook" },
  { shortLabel: "Paper", label: "Newspaper", rate: 250, dueDay: 5, keyword: "newspaper" },
  { shortLabel: "Wi-Fi", label: "Wi-Fi / Internet", rate: 800, dueDay: 10, keyword: "wi-fi" },
  { shortLabel: "Cable", label: "Cable / DTH", rate: 350, dueDay: 10, keyword: "cable" },
  { shortLabel: "Society", label: "Society Maintenance", rate: 2500, dueDay: 10, keyword: "maintenance" },
  { shortLabel: "Car Wash", label: "Car Cleaner", rate: 600, dueDay: 5, keyword: "car" },
  { shortLabel: "Driver", label: "Driver", rate: 10000, dueDay: 5, keyword: "driver" },
  { shortLabel: "Tuition", label: "Tuition / School Bus", rate: 2000, dueDay: 5, keyword: "tuition" },
];

function getDueDateForDay(dayOfMonth: number): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth();
  const maxDay = new Date(year, month + 1, 0).getDate();
  const safeDay = Math.min(Math.max(dayOfMonth, 1), maxDay);
  return `${year}-${String(month + 1).padStart(2, "0")}-${String(
    safeDay
  ).padStart(2, "0")}`;
}

export function VendorsTab({
  profile,
  household,
  jars,
  vendors,
  onRefresh,
}: VendorsTabProps) {
  const [addOpen, setAddOpen] = useState(false);
  const [editingVendor, setEditingVendor] = useState<Vendor | null>(null);
  const [selectedPreset, setSelectedPreset] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [amount, setAmount] = useState("");
  const [dueDate, setDueDate] = useState(getTodayIso());
  const [savingNew, setSavingNew] = useState(false);
  const [seeding, setSeeding] = useState(false);

  const [absentDaysMap, setAbsentDaysMap] = useState<Record<string, number>>(
    {}
  );
  const [purseMap, setPurseMap] = useState<Record<string, PaymentMethod>>({});
  const [busyVendorId, setBusyVendorId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const unpaidCount = vendors.filter((v) => v.status === "unpaid").length;
  const paidCount = vendors.filter((v) => v.status === "paid").length;

  function adjustAbsentDays(vendorId: string, delta: number) {
    setAbsentDaysMap((prev) => {
      const current = prev[vendorId] || 0;
      const next = Math.min(30, Math.max(0, current + delta));
      return { ...prev, [vendorId]: next };
    });
  }

  function getPurse(vendorId: string): PaymentMethod {
    return purseMap[vendorId] || "cash";
  }

  function openAddModal() {
    setEditingVendor(null);
    setSelectedPreset(null);
    setName("");
    setAmount("");
    setDueDate(getTodayIso());
    setError(null);
    setAddOpen(true);
  }

  function applySuggestionPreset(preset: (typeof HELPER_SUGGESTIONS)[number]) {
    setSelectedPreset(preset.label);
    setName(preset.label);
    setAmount(String(preset.rate));
    setDueDate(getDueDateForDay(preset.dueDay));
  }

  function openEditModal(vendor: Vendor) {
    setEditingVendor(vendor);
    setSelectedPreset(null);
    setName(vendor.name);
    setAmount(String(Math.round(Number(vendor.default_amount || 0))));
    setDueDate(vendor.due_date || getTodayIso());
    setError(null);
    setAddOpen(true);
  }

  async function handleSaveVendor(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!name.trim()) return;
    const rate = Math.max(0, Number(amount) || 0);

    setSavingNew(true);
    try {
      const supabase = createClient();
      if (editingVendor) {
        const { error: updErr } = await supabase
          .from("vendors")
          .update({
            name: name.trim(),
            default_amount: rate,
            due_date: dueDate || getTodayIso(),
          })
          .eq("id", editingVendor.id);

        if (updErr) {
          setError(updErr.message);
          return;
        }
      } else {
        const { error: insertErr } = await supabase.from("vendors").insert({
          household_id: household.id,
          name: name.trim(),
          default_amount: rate,
          due_date: dueDate || getTodayIso(),
          status: "unpaid",
        });

        if (insertErr) {
          setError(insertErr.message);
          return;
        }
      }

      setName("");
      setAmount("");
      setEditingVendor(null);
      setAddOpen(false);
      await onRefresh();
    } finally {
      setSavingNew(false);
    }
  }

  async function handleSeedStarterHelpers() {
    setSeeding(true);
    setError(null);
    try {
      const today = getTodayIso();
      const supabase = createClient();
      const { error: seedErr } = await supabase.from("vendors").insert([
        {
          household_id: household.id,
          name: "Sunita - Maid",
          default_amount: 3000,
          due_date: today,
          status: "unpaid",
        },
        {
          household_id: household.id,
          name: "Ramesh - Milkman",
          default_amount: 1800,
          due_date: today,
          status: "unpaid",
        },
        {
          household_id: household.id,
          name: "Newspaper & Cable",
          default_amount: 450,
          due_date: today,
          status: "unpaid",
        },
      ]);

      if (seedErr) {
        setError(seedErr.message);
        return;
      }
      await onRefresh();
    } finally {
      setSeeding(false);
    }
  }

  async function handleMarkPaid(vendor: Vendor) {
    setError(null);
    const absentDays = absentDaysMap[vendor.id] || 0;
    const baseAmount = Number(vendor.default_amount || 0);
    const dailyRate = baseAmount / 30;
    const finalPay = Math.max(0, Math.round(baseAmount - dailyRate * absentDays));
    const purse = getPurse(vendor.id);

    setBusyVendorId(vendor.id);
    try {
      const supabase = createClient();

      if (finalPay > 0) {
        const jarId = findVendorJarId(jars, vendor.name);
        const noteText =
          absentDays > 0
            ? `${vendor.name} (${absentDays} absent day${
                absentDays === 1 ? "" : "s"
              } deducted)`
            : vendor.name;

        const { error: expErr } = await supabase.from("expenses").insert({
          household_id: household.id,
          jar_id: jarId,
          vendor_id: vendor.id,
          user_id: profile.id,
          amount: finalPay,
          category: "Home Help",
          note: noteText,
          expense_date: getTodayIso(),
          is_recurring: true,
          is_private: false,
          payment_method: purse,
        });

        if (!expErr && finalPay > 0) {
          pushFamilyAlert({
            householdId: household.id,
            ...expensePhoneAlert(
              profile.full_name,
              finalPay,
              "Home Help",
              noteText
            ),
          });
        }

        if (expErr) {
          setError(expErr.message);
          return;
        }

        await deductPurseForExpense(household, finalPay, purse);
      }

      await supabase
        .from("vendors")
        .update({ status: "paid" })
        .eq("id", vendor.id);

      setAbsentDaysMap((prev) => ({ ...prev, [vendor.id]: 0 }));
      await onRefresh();
    } finally {
      setBusyVendorId(null);
    }
  }

  async function handleMarkUnpaid(vendorId: string) {
    setBusyVendorId(vendorId);
    try {
      const supabase = createClient();
      await supabase
        .from("vendors")
        .update({ status: "unpaid" })
        .eq("id", vendorId);
      await onRefresh();
    } finally {
      setBusyVendorId(null);
    }
  }

  async function handleResetAllUnpaid() {
    const supabase = createClient();
    await supabase
      .from("vendors")
      .update({ status: "unpaid" })
      .eq("household_id", household.id);
    await onRefresh();
  }

  async function handleDeleteVendor(vendorId: string) {
    setBusyVendorId(vendorId);
    try {
      const supabase = createClient();
      await supabase.from("vendors").delete().eq("id", vendorId);
      await onRefresh();
    } finally {
      setBusyVendorId(null);
    }
  }

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-medium text-[#000000]">
            Bill &amp; Payment
          </h2>
          <p className="text-sm font-normal text-[#000000]">
            {unpaidCount} unpaid • {paidCount} paid this month
          </p>
        </div>
        <div className="grid w-full grid-cols-2 gap-2.5 sm:flex sm:w-auto sm:flex-wrap sm:items-center sm:gap-2">
          {paidCount > 0 && (
            <Button
              type="button"
              variant="outline"
              size="default"
              onClick={handleResetAllUnpaid}
              className="h-11 w-full whitespace-nowrap px-3 text-xs sm:h-10 sm:w-auto sm:px-4 sm:text-sm"
            >
              <RotateCcw className="h-4 w-4 shrink-0" />
              <span className="sm:hidden">New Month</span>
              <span className="hidden sm:inline">New Month Reset</span>
            </Button>
          )}
          <Button
            type="button"
            size="default"
            onClick={openAddModal}
            className={`h-11 w-full whitespace-nowrap px-3 text-xs sm:h-10 sm:w-auto sm:px-4 sm:text-sm ${
              paidCount === 0 ? "col-span-2 sm:col-span-1" : ""
            }`}
          >
            <Plus className="h-4 w-4 shrink-0" />
            Add Payment
          </Button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-[#ff0054]/40 bg-[#ff0054]/5 p-3 text-sm font-medium text-[#ff0054]">
          {error}
        </div>
      )}

      {vendors.length === 0 ? (
        <Card className="border-dashed border-[#390099]/40">
          <CardContent className="space-y-4 py-10 text-center">
            <CalendarClock className="mx-auto h-8 w-8 text-[#390099]" />
            <div>
              <p className="text-base font-medium text-[#000000]">
                Keep track of your Maid, Milkman, Newspaper & Cable in one place
              </p>
              <p className="mt-1 text-sm font-normal text-[#000000]">
                Deduct absent days in one tap and mark paid directly into your
                expenses.
              </p>
            </div>
            <div className="flex flex-col justify-center gap-3 sm:flex-row">
              <Button
                type="button"
                variant="green"
                size="lg"
                onClick={handleSeedStarterHelpers}
                disabled={seeding}
              >
                <Sparkles className="h-4 w-4" />
                {seeding
                  ? "Adding..."
                  : "Add Common Helpers (Maid, Milkman, Paper)"}
              </Button>
              <Button
                type="button"
                variant="outline"
                size="lg"
                onClick={openAddModal}
              >
                <Plus className="h-4 w-4" />
                Add Custom Helper
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {vendors.map((vendor) => {
            const absentDays = absentDaysMap[vendor.id] || 0;
            const baseRate = Number(vendor.default_amount || 0);
            const finalPay = Math.max(
              0,
              Math.round(baseRate - (baseRate / 30) * absentDays)
            );
            const isPaid = vendor.status === "paid";
            const purse = getPurse(vendor.id);

            return (
              <Card
                key={vendor.id}
                className="overflow-hidden border-[#DFE3E8] transition-shadow hover:shadow-md"
              >
                <CardContent className="space-y-3.5 px-4 pb-4 pt-4 sm:px-6 sm:pb-5 sm:pt-5">
                  {/* Top Header Row */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <h3 className="truncate text-base font-medium text-[#000000]">
                          {vendor.name}
                        </h3>
                        <span
                          className={`inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-[11px] font-medium ${
                            isPaid
                              ? "bg-[#9e0059]/10 text-[#9e0059]"
                              : "bg-[#ff0054]/10 text-[#ff0054]"
                          }`}
                        >
                          {isPaid ? "Paid" : "Unpaid"}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs font-normal text-[#000000]">
                        {formatCurrency(baseRate)}/mo • Due{" "}
                        {formatShortDate(vendor.due_date)}
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-0.5">
                      <button
                        type="button"
                        aria-label={`Edit ${vendor.name}`}
                        onClick={() => openEditModal(vendor)}
                        disabled={isPaid || busyVendorId === vendor.id}
                        className="inline-flex h-9 w-9 items-center justify-center rounded-xl text-[#000000] transition-colors hover:bg-[#F8F9FA] disabled:cursor-not-allowed disabled:opacity-40 sm:h-10 sm:w-10"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Remove ${vendor.name}`}
                        onClick={() => handleDeleteVendor(vendor.id)}
                        disabled={isPaid || busyVendorId === vendor.id}
                        className="inline-flex h-9 w-9 items-center justify-center rounded-xl text-[#ff0054] transition-colors hover:bg-[#ff0054]/10 disabled:cursor-not-allowed disabled:opacity-40 sm:h-10 sm:w-10"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  {/* Balanced Mobile 2-Row / Desktop 1-Row Controls */}
                  <div
                    className={`flex flex-col gap-2.5 rounded-xl bg-[#F8F9FA] p-2.5 transition-opacity sm:flex-row sm:items-center sm:justify-between sm:gap-2 sm:px-3 sm:py-2 ${
                      isPaid ? "pointer-events-none opacity-55" : ""
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 sm:justify-start">
                      <span className="text-xs font-medium text-[#000000]">
                        <span className="sm:hidden">Absent days</span>
                        <span className="hidden sm:inline">Absent</span>
                      </span>
                      <div className="inline-flex items-center rounded-lg border border-[#E5E7EB] bg-[#FFFFFF] p-0.5">
                        <button
                          type="button"
                          aria-label="Decrease absent days"
                          disabled={isPaid}
                          onClick={() => adjustAbsentDays(vendor.id, -1)}
                          className="flex h-8 w-8 items-center justify-center rounded-md text-[#000000] hover:bg-[#F8F9FA] disabled:cursor-not-allowed sm:h-7 sm:w-7"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <span className="min-w-[30px] text-center text-xs font-medium tabular-nums text-[#000000] sm:min-w-[26px]">
                          {absentDays}d
                        </span>
                        <button
                          type="button"
                          aria-label="Increase absent days"
                          disabled={isPaid}
                          onClick={() => adjustAbsentDays(vendor.id, 1)}
                          className="flex h-8 w-8 items-center justify-center rounded-md text-[#000000] hover:bg-[#F8F9FA] disabled:cursor-not-allowed sm:h-7 sm:w-7"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-1 rounded-lg border border-[#E5E7EB] bg-[#FFFFFF] p-0.5 sm:inline-flex sm:gap-0">
                      <button
                        type="button"
                        disabled={isPaid}
                        onClick={() =>
                          setPurseMap((prev) => ({
                            ...prev,
                            [vendor.id]: "cash",
                          }))
                        }
                        className={`inline-flex h-8 items-center justify-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors sm:h-7 sm:gap-1 ${
                          purse === "cash"
                            ? "bg-[#390099] text-[#FFFFFF]"
                            : "text-[#000000] hover:bg-[#F8F9FA]"
                        }`}
                      >
                        <Banknote className="h-3.5 w-3.5" />
                        Cash
                      </button>
                      <button
                        type="button"
                        disabled={isPaid}
                        onClick={() =>
                          setPurseMap((prev) => ({
                            ...prev,
                            [vendor.id]: "bank",
                          }))
                        }
                        className={`inline-flex h-8 items-center justify-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors sm:h-7 sm:gap-1 ${
                          purse === "bank"
                            ? "bg-[#390099] text-[#FFFFFF]"
                            : "text-[#000000] hover:bg-[#F8F9FA]"
                        }`}
                      >
                        <Landmark className="h-3.5 w-3.5" />
                        Bank
                      </button>
                    </div>
                  </div>

                  {/* Uniform Sleek Action Footer */}
                  <div className="flex items-center justify-between gap-3 border-t border-dashed border-[#919EAB]/25 pt-3">
                    <div className={isPaid ? "opacity-60" : undefined}>
                      <p className="text-[11px] font-normal text-[#000000]">
                        {isPaid ? "Paid" : "Payable"}
                      </p>
                      <div className="flex items-baseline gap-1.5">
                        <span className="text-xl font-medium tabular-nums text-[#000000] sm:text-lg">
                          {formatCurrency(finalPay)}
                        </span>
                        {absentDays > 0 && (
                          <span className="text-xs font-normal text-[#000000]/60 line-through">
                            {formatCurrency(baseRate)}
                          </span>
                        )}
                      </div>
                    </div>

                    {isPaid ? (
                      <button
                        type="button"
                        disabled={busyVendorId === vendor.id}
                        onClick={() => handleMarkUnpaid(vendor.id)}
                        className="inline-flex h-11 items-center gap-1.5 rounded-xl border border-[#D1D5DB] bg-[#FFFFFF] px-4 text-sm font-medium text-[#000000] transition-colors hover:bg-[#F8F9FA] disabled:opacity-50"
                      >
                        <RotateCcw className="h-4 w-4" />
                        Undo
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={busyVendorId === vendor.id}
                        onClick={() => handleMarkPaid(vendor)}
                        className="inline-flex h-11 items-center gap-1.5 rounded-xl bg-[#390099] px-4 text-sm font-medium text-[#FFFFFF] shadow-sm transition-colors hover:bg-[#2a0073] disabled:opacity-50"
                      >
                        <Check className="h-4 w-4" />
                        {busyVendorId === vendor.id ? "Saving..." : "Mark Paid"}
                      </button>
                    )}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Add / Edit Helper / Vendor Modal */}
      <Dialog
        open={addOpen}
        onOpenChange={(open) => {
          setAddOpen(open);
          if (!open) setEditingVendor(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {editingVendor ? "Edit Payment" : "Add Payment"}
            </DialogTitle>
          </DialogHeader>

          <form onSubmit={handleSaveVendor} className="mt-2 space-y-3">
            {!editingVendor && (
              <div className="space-y-2 rounded-xl border border-[#E5E7EB] bg-[#F8F9FA] p-2.5">
                <div className="flex items-center justify-between">
                  <Label className="text-xs font-medium text-[#000000]">
                    Quick Pick — Tap to Auto-Fill
                  </Label>
                  <span className="text-[11px] font-normal text-[#9e0059]">
                    1-tap fill
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {HELPER_SUGGESTIONS.map((preset) => {
                    const isSelected = selectedPreset === preset.label;
                    const alreadyAdded = vendors.some((v) =>
                      v.name.toLowerCase().includes(preset.keyword)
                    );
                    return (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => applySuggestionPreset(preset)}
                        className={`inline-flex h-7 items-center gap-1 rounded-full border px-2 text-[11px] font-medium transition-colors ${
                          isSelected
                            ? "border-[#9e0059] bg-[#9e0059] text-[#FFFFFF] shadow-sm"
                            : "border-[#D1D5DB] bg-[#FFFFFF] text-[#000000] hover:border-[#9e0059]"
                        }`}
                      >
                        {alreadyAdded && (
                          <Check
                            className={`h-3 w-3 shrink-0 ${
                              isSelected ? "text-[#FFFFFF]" : "text-[#9e0059]"
                            }`}
                          />
                        )}
                        <span>{preset.shortLabel}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="space-y-1">
              <Label htmlFor="vendorName">Name</Label>
              <Input
                id="vendorName"
                placeholder="e.g. Sunita - Maid"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  setSelectedPreset(null);
                }}
                required
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label htmlFor="vendorAmount">Monthly Rate (₹)</Label>
                <Input
                  id="vendorAmount"
                  type="number"
                  inputMode="decimal"
                  min="0"
                  placeholder="3000"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  required
                />
              </div>

              <div className="space-y-1">
                <Label htmlFor="vendorDue">Due Date</Label>
                <Input
                  id="vendorDue"
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                />
              </div>
            </div>

            <Button
              type="submit"
              size="lg"
              className="w-full"
              disabled={savingNew}
            >
              {savingNew
                ? "Saving..."
                : editingVendor
                ? "Save Changes"
                : "Save Payment"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
