"use client";

import { useEffect, useRef, useState } from "react";
import { CheckCircle2, RotateCcw, X } from "lucide-react";
import type { ActionState } from "@/components/ask-spendli/chat-types";
import { SelectMenu } from "@/components/ui/select-menu";
import {
  changeBudget,
  saveSpend,
  sendToBringHome,
  type ActionPeople,
  type ActionResult,
} from "@/lib/ask-spendli/actions";
import type { AskAction } from "@/lib/ask-spendli/types";
import type { BudgetJar, PaymentMethod } from "@/types/database";
import { formatCurrency, formatShortDate, getTodayIso } from "@/lib/utils";

interface ActionCardProps extends ActionPeople {
  state: ActionState;
  jars: BudgetJar[];
  onChange: (state: ActionState) => void;
  onSaved: () => Promise<void>;
}

const FAILED =
  "Could not do this. Check your internet and tap again. It will not be added twice.";

function Choice<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: Array<{ value: T; label: string }>;
  onChange: (value: T) => void;
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={value === option.value}
          onClick={() => onChange(option.value)}
          className={`min-h-[40px] max-w-full truncate rounded-full border px-3.5 text-xs font-medium ${
            value === option.value
              ? "border-[#9e0059] bg-[#9e0059]/10 text-[#9e0059]"
              : "border-[#D1D5DB] bg-[#FFFFFF] text-[#000000]"
          }`}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

export function ActionCard({
  state,
  jars,
  profile,
  household,
  onChange,
  onSaved,
}: ActionCardProps) {
  const [action, setAction] = useState<AskAction>(state.action);
  const [amountText, setAmountText] = useState(
    state.action.kind === "add_spend" ? String(state.action.amount) : ""
  );
  const [openList, setOpenList] = useState(
    state.action.kind === "bring_home" ? state.action.requestId : ""
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [undo, setUndo] = useState<ActionResult["undo"] | null>(null);
  // State updates are too slow to stop a double tap
  const busyRef = useRef(false);

  const paymentKey = `spendli_last_payment_method_${profile.id}`;
  useEffect(() => {
    const saved = window.localStorage.getItem(paymentKey);
    setAction((now) =>
      now.kind === "add_spend" && !now.paymentMethod
        ? { ...now, paymentMethod: saved === "bank" ? "bank" : "cash" }
        : now
    );
  }, [paymentKey]);

  async function run() {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setError(null);
    try {
      const people = { profile, household };
      let result: ActionResult;
      if (action.kind === "add_spend") {
        result = await saveSpend(state.ids.main, action, people);
        window.localStorage.setItem(paymentKey, action.paymentMethod);
      } else if (action.kind === "bring_home") {
        const inList = openList ? action.onList : [];
        const left = action.items
          .map((item, i) => ({ item, id: state.ids.items[i] }))
          .filter(({ item }) => !inList.includes(item.item_name));
        result = await sendToBringHome(
          { list: state.ids.main, items: left.map((l) => l.id) },
          { ...action, items: left.map((l) => l.item), requestId: openList },
          people
        );
      } else {
        result = await changeBudget(action);
      }
      setUndo(() => result.undo);
      onChange({ ...state, action, status: "done", message: result.message });
      await onSaved().catch(() => {});
    } catch {
      setError(FAILED);
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  async function runUndo() {
    if (!undo || busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setError(null);
    try {
      const message = await undo();
      setUndo(null);
      onChange({ ...state, status: "cancelled", message });
      await onSaved().catch(() => {});
    } catch {
      setError("Could not undo. Check your internet and try again.");
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  if (state.status !== "waiting") {
    return (
      <div className="rounded-xl border border-[#E6EAF0] bg-[#FFFFFF] px-3 py-2">
        <div className="flex min-h-[40px] items-center gap-2">
          {state.status === "done" && (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-[#008000]" />
          )}
          <p role="status" className="min-w-0 flex-1 text-xs font-medium text-[#000000]">
            {state.message}
          </p>
          {undo && (
            <button
              type="button"
              disabled={busy}
              onClick={runUndo}
              className="inline-flex min-h-[40px] shrink-0 items-center gap-1 px-1 text-xs font-medium text-[#390099] disabled:opacity-50"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              {busy ? "Undoing..." : "Undo"}
            </button>
          )}
        </div>
        {error && <p className="pb-1 text-xs text-[#ff0054]">{error}</p>}
      </div>
    );
  }

  const alreadyThere =
    action.kind === "bring_home" && openList ? action.onList : [];
  const itemsLeft =
    action.kind === "bring_home"
      ? action.items.filter((i) => !alreadyThere.includes(i.item_name))
      : [];
  const isReady =
    action.kind === "add_spend"
      ? action.amount > 0
      : action.kind === "bring_home"
        ? itemsLeft.length > 0
        : true;
  const buttonLabel =
    action.kind === "add_spend"
      ? `Save ${action.amount > 0 ? `₹${action.amount.toLocaleString("en-IN")}` : "spend"}`
      : action.kind === "bring_home"
        ? openList
          ? "Add to list"
          : "Send list"
        : "Change budget";

  return (
    <fieldset
      disabled={busy}
      className="space-y-3 rounded-xl border border-[#D1D5DB] bg-[#FFFFFF] p-3"
    >
      {action.kind === "add_spend" && (
        <>
          <div className="flex items-center gap-3">
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-[#000000]">
                {action.item || action.category}
                {action.quantity ? `, ${action.quantity}` : ""}
              </p>
              <p className="text-[11px] text-[#000000]/65">
                {action.item ? `${action.category} • ` : ""}
                {action.date === getTodayIso()
                  ? "Today"
                  : formatShortDate(action.date)}
              </p>
            </div>
            <label className="flex items-center gap-1 rounded-xl border border-[#D1D5DB] bg-[#F8F9FA] px-2.5 text-sm font-medium text-[#000000]">
              ₹
              <input
                aria-label="Amount"
                inputMode="decimal"
                value={amountText}
                onChange={(e) => {
                  const text = e.target.value.replace(/[^\d.]/g, "");
                  setAmountText(text);
                  setAction({
                    ...action,
                    amount: Math.round((Number(text) || 0) * 100) / 100,
                  });
                }}
                className="h-11 w-20 bg-transparent text-right text-base tabular-nums outline-none"
              />
            </label>
          </div>
          <Choice<PaymentMethod>
            label="Paid by"
            value={action.paymentMethod || "cash"}
            options={[
              { value: "cash", label: "Cash" },
              { value: "bank", label: "Bank or UPI" },
            ]}
            onChange={(paymentMethod) => setAction({ ...action, paymentMethod })}
          />
          <Choice
            label="Who can see it"
            value={action.isPrivate ? "private" : "shared"}
            options={[
              { value: "shared", label: "Shared" },
              { value: "private", label: "Private" },
            ]}
            onChange={(v) => setAction({ ...action, isPrivate: v === "private" })}
          />
          {jars.length > 0 && (
            <SelectMenu
              ariaLabel="Budget"
              value={action.jarId}
              options={[
                { value: "", label: "No budget" },
                ...jars.map((j) => ({ value: j.id, label: j.name })),
              ]}
              onChange={(jarId) => setAction({ ...action, jarId })}
            />
          )}
        </>
      )}

      {action.kind === "bring_home" && (
        <>
          <ul className="flex flex-wrap gap-2">
            {itemsLeft.map((item) => (
              <li
                key={item.item_name}
                className="inline-flex items-center rounded-full bg-[#F4F6F8] pl-3 text-xs text-[#000000]"
              >
                <span className="font-medium">{item.item_name}</span>
                <span className="ml-1 text-[#000000]/65">{item.quantity_label}</span>
                <button
                  type="button"
                  aria-label={`Remove ${item.item_name}`}
                  onClick={() => {
                    const at = action.items.indexOf(item);
                    const next = {
                      ...action,
                      items: action.items.filter((i) => i !== item),
                    };
                    setAction(next);
                    onChange({
                      ...state,
                      action: next,
                      ids: {
                        ...state.ids,
                        items: state.ids.items.filter((_, i) => i !== at),
                      },
                    });
                  }}
                  className="flex h-10 w-9 items-center justify-center text-[#000000]/65"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </li>
            ))}
          </ul>
          {alreadyThere.length > 0 && (
            <p className="text-xs text-[#000000]/75">
              Already in this list: {alreadyThere.join(", ")}
            </p>
          )}
          {action.requestId && (
            <Choice
              label="Which list"
              value={openList}
              options={[
                { value: action.requestId, label: `Add to: ${action.listName}` },
                { value: "", label: "New list" },
              ]}
              onChange={setOpenList}
            />
          )}
        </>
      )}

      {action.kind === "set_budget" && (
        <p className="text-sm text-[#000000]">
          <span className="font-medium">{action.jarName}</span>:{" "}
          {formatCurrency(action.from)} to{" "}
          <span className="font-medium">{formatCurrency(action.to)}</span> a month
        </p>
      )}

      {error && (
        <p role="alert" className="text-xs font-medium text-[#ff0054]">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <button
          type="button"
          disabled={!isReady}
          onClick={run}
          className="min-h-[44px] flex-1 rounded-xl bg-[#390099] px-4 text-sm font-medium text-[#FFFFFF] disabled:opacity-50"
        >
          {busy ? "Saving..." : buttonLabel}
        </button>
        <button
          type="button"
          onClick={() =>
            onChange({
              ...state,
              status: "cancelled",
              message: "Okay, nothing was changed.",
            })
          }
          className="min-h-[44px] rounded-xl border border-[#D1D5DB] bg-[#FFFFFF] px-4 text-sm font-medium text-[#000000]"
        >
          Cancel
        </button>
      </div>
    </fieldset>
  );
}
