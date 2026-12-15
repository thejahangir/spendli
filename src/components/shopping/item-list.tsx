"use client";

import { useEffect } from "react";
import { Check, CloudOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { groupItems, roughPrice } from "@/lib/shopping";
import { formatCurrency } from "@/lib/utils";
import type { PriceBookEntry, Profile, ShoppingItem } from "@/types/database";

interface ItemRowProps {
  item: ShoppingItem;
  /** Extra text on the right, such as a rough price */
  price?: number | null;
  by?: string;
  large?: boolean;
  onToggle: () => void;
  /** Leave out to make the whole row a tick button */
  onOpen?: () => void;
}

export function ItemRow({ item, price, by, large, onToggle, onOpen }: ItemRowProps) {
  const ticked = item.is_checked;
  const circle = (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded-full border-2 ${
        large ? "h-8 w-8" : "h-6 w-6"
      } ${
        ticked
          ? "border-[#008000] bg-[#008000] text-[#FFFFFF]"
          : "border-[#390099] bg-[#FFFFFF] dark:border-[#b79cff]"
      }`}
    >
      {ticked && <Check className={large ? "h-5 w-5" : "h-4 w-4"} />}
    </span>
  );
  const text = (
    <span className="flex min-w-0 flex-1 items-center justify-between gap-3">
      <span className="min-w-0">
        <span
          className={`block font-medium text-[#000000] ${
            large ? "break-words text-lg" : "truncate text-sm"
          } ${ticked ? "line-through opacity-60" : ""}`}
        >
          {item.item_name}
        </span>
        {by && <span className="block text-xs text-[#000000]/65">{by}</span>}
      </span>
      <span className="shrink-0 text-right">
        <span
          className={`block text-[#000000] ${large ? "text-base font-medium" : "text-xs"}`}
        >
          {item.quantity_label}
        </span>
        {price ? (
          <span className="block text-xs tabular-nums text-[#000000]/65">
            about {formatCurrency(price)}
          </span>
        ) : null}
      </span>
    </span>
  );

  if (!onOpen) {
    return (
      <li>
        <button
          type="button"
          role="checkbox"
          aria-checked={ticked}
          aria-label={[item.item_name, item.quantity_label].filter(Boolean).join(", ")}
          onClick={onToggle}
          className="flex min-h-[64px] w-full items-center gap-4 px-4 py-2 text-left"
        >
          {circle}
          {text}
        </button>
      </li>
    );
  }
  return (
    <li className="flex items-stretch">
      <button
        type="button"
        role="checkbox"
        aria-checked={ticked}
        aria-label={`Bought ${item.item_name}`}
        onClick={onToggle}
        className="inline-flex min-h-[48px] w-12 shrink-0 items-center justify-center"
      >
        {circle}
      </button>
      <button
        type="button"
        aria-label={`Change ${item.item_name}`}
        onClick={onOpen}
        className="flex min-h-[48px] min-w-0 flex-1 items-center py-1.5 pr-3.5 text-left"
      >
        {text}
      </button>
    </li>
  );
}

export function WaitingNote({ count }: { count: number }) {
  if (count === 0) return null;
  return (
    <p
      role="status"
      className="flex items-center gap-2 rounded-xl bg-[#390099]/5 px-3 py-2 text-xs text-[#000000]"
    >
      <CloudOff className="h-4 w-4 shrink-0 text-[#390099]" />
      Ticks are kept on this phone. They will be saved when the internet is back.
    </p>
  );
}

interface ShoppingViewProps {
  items: ShoppingItem[];
  prices: PriceBookEntry[];
  waiting: number;
  onToggle: (item: ShoppingItem) => void;
  onFinish: () => void;
  onClose: () => void;
}

/** For use in the shop: big rows, and the screen does not go dark. */
export function ShoppingView({
  items,
  prices,
  waiting,
  onToggle,
  onFinish,
  onClose,
}: ShoppingViewProps) {
  useEffect(() => {
    if (!("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let closed = false;
    // The phone drops the lock whenever another app is opened
    const hold = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const next = await navigator.wakeLock.request("screen");
        if (closed) await next.release();
        else lock = next;
      } catch {
        // Not allowed, e.g. when the battery is low
      }
    };
    hold();
    document.addEventListener("visibilitychange", hold);
    return () => {
      closed = true;
      document.removeEventListener("visibilitychange", hold);
      lock?.release().catch(() => {});
    };
  }, []);

  const left = items.filter((i) => !i.is_checked);
  const basket = items.filter((i) => i.is_checked);

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        aria-describedby={undefined}
        style={{ animation: "none" }}
        className="left-0 top-0 flex h-dvh max-h-none w-screen max-w-none translate-x-0 translate-y-0 flex-col gap-0 rounded-none border-0 p-0"
      >
        <DialogHeader className="px-4 pb-3 pt-4">
          <DialogTitle>
            {left.length === 0 ? "You have everything" : `${left.length} left to buy`}
          </DialogTitle>
          <p className="text-sm text-[#000000]/75">
            Tap a thing when it is in your basket
          </p>
        </DialogHeader>
        <div className="mx-auto w-full max-w-2xl flex-1 space-y-4 overflow-y-auto overscroll-contain pb-4">
          <div className="px-4">
            <WaitingNote count={waiting} />
          </div>
          {groupItems(left).map((group) => (
            <section key={group.name} aria-label={group.name}>
              <h3 className="bg-[#F4F6F8] px-4 py-2 text-sm font-medium text-[#000000]">
                {group.name}
              </h3>
              <ul className="divide-y divide-[#E6EAF0] dark:divide-white/10">
                {group.items.map((item) => (
                  <ItemRow
                    key={item.id}
                    large
                    item={item}
                    price={roughPrice(item, prices)}
                    onToggle={() => onToggle(item)}
                  />
                ))}
              </ul>
            </section>
          ))}
          {basket.length > 0 && (
            <section aria-label="In your basket">
              <h3 className="bg-[#F4F6F8] px-4 py-2 text-sm font-medium text-[#000000]">
                In your basket ({basket.length})
              </h3>
              <ul className="divide-y divide-[#E6EAF0] dark:divide-white/10">
                {basket.map((item) => (
                  <ItemRow
                    key={item.id}
                    large
                    item={item}
                    onToggle={() => onToggle(item)}
                  />
                ))}
              </ul>
            </section>
          )}
        </div>
        {basket.length > 0 && (
          <div className="border-t border-[#E6EAF0] p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
            <Button
              type="button"
              size="lg"
              className="mx-auto flex w-full max-w-2xl"
              onClick={onFinish}
            >
              Finish Shopping ({basket.length})
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
