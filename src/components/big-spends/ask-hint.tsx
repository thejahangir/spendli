"use client";

import { MessageCircleQuestion } from "lucide-react";
import { useBigSpends } from "@/components/big-spends/big-spends-provider";
import type { SpendAskAnswer } from "@/types/database";
import { formatCurrency } from "@/lib/utils";

const boxClass =
  "flex items-center gap-2 rounded-xl border border-[#390099]/30 bg-[#390099]/5 pl-3.5 text-sm text-[#000000] dark:border-[#b79cff]/40 dark:bg-[#b79cff]/10";

/** In Add Spend. It only suggests to ask: saving always works. */
export function AskHint({ what, amount }: { what: string; amount: number }) {
  const bigSpends = useBigSpends();
  if (!bigSpends) return null;
  const { asks, limit, me, nameOf, start } = bigSpends;

  const isBig = amount >= limit;
  const asked =
    isBig &&
    asks.find((a) => a.asked_by === me.id && Number(a.amount) >= amount);
  if (asked) {
    const who = (answer: SpendAskAnswer["answer"]) =>
      asked.answers
        .filter((a) => a.answer === answer)
        .map((a) => nameOf(a.user_id))
        .join(" and ");
    const talk = who("talk");
    const yes = who("yes");
    return (
      <p role="status" className={`${boxClass} break-words py-2.5 pr-3.5`}>
        You asked about {asked.what}.{" "}
        {talk
          ? `${talk} wanted to talk first.`
          : yes
            ? `${yes} said yes.`
            : "Nobody has answered yet."}
      </p>
    );
  }

  const button = (
    <button
      type="button"
      onClick={() => start({ what, amount: isBig ? amount : undefined })}
      className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 px-3 text-sm font-medium text-[#390099]"
    >
      <MessageCircleQuestion className="h-4 w-4" />
      Ask family
    </button>
  );
  if (!isBig) {
    return (
      <div className="flex items-center justify-between text-sm text-[#000000]/75">
        Planning a big spend?
        {button}
      </div>
    );
  }
  return (
    <div role="status" className={boxClass}>
      <span className="min-w-0 flex-1 py-2.5">
        Your family talks about spends of {formatCurrency(limit)} or more first.
        Already paid? Just save it.
      </span>
      {button}
    </div>
  );
}
