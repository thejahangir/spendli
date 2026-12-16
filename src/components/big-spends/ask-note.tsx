"use client";

import { Check, MessageCircle, ShoppingBag } from "lucide-react";
import { useBigSpends } from "@/components/big-spends/big-spends-provider";
import { ErrorNote, useSaving } from "@/components/budgets/parts";
import { Button } from "@/components/ui/button";
import type { Ask } from "@/lib/big-spends";
import { formatCurrency } from "@/lib/utils";

/** One question, with the answers so far and the buttons that fit the person */
export function AskNote({ ask, onDone }: { ask: Ask; onDone?: () => void }) {
  const bigSpends = useBigSpends();
  const { saving, error, save } = useSaving(
    "Could not save. Check your internet and try again."
  );
  if (!bigSpends) return null;

  const { me, nameOf } = bigSpends;
  const isMine = ask.asked_by === me.id;
  const mine = ask.answers.find((a) => a.user_id === me.id)?.answer;

  async function run(work: () => Promise<void>) {
    if (await save(work)) onDone?.();
  }

  return (
    <div className="space-y-3 rounded-2xl border border-[#DFE3E8] bg-[#F8F9FA] p-3.5 text-sm text-[#000000]">
      <div>
        <p className="break-words">
          {isMine ? "You asked about" : `${nameOf(ask.asked_by)} wants to buy`}{" "}
          <span className="font-medium">
            {ask.what}, {formatCurrency(Number(ask.amount))}
          </span>
        </p>
        {ask.note && (
          <p className="mt-0.5 break-words text-[#000000]/75">{ask.note}</p>
        )}
      </div>

      {ask.answers.length > 0 ? (
        <ul className="flex flex-wrap gap-1.5">
          {ask.answers.map(({ user_id, answer }) => (
            <li
              key={user_id}
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium ${
                answer === "yes"
                  ? "bg-[#008000]/10 text-[#008000]"
                  : "bg-[#9e0059]/10 text-[#9e0059]"
              }`}
            >
              {answer === "yes" ? (
                <Check aria-hidden className="h-3.5 w-3.5" />
              ) : (
                <MessageCircle aria-hidden className="h-3.5 w-3.5" />
              )}
              {user_id === me.id ? "You" : nameOf(user_id)}:{" "}
              {answer === "yes" ? "Yes" : "Let's talk"}
            </li>
          ))}
        </ul>
      ) : (
        isMine && (
          <p className="text-xs text-[#000000]/75">
            Waiting for your family to answer
          </p>
        )
      )}

      {isMine ? (
        <div className="grid grid-cols-2 gap-2">
          <Button
            type="button"
            variant="outline"
            disabled={saving}
            onClick={() => run(() => bigSpends.close(ask.id, "dropped"))}
          >
            Not buying it
          </Button>
          <Button
            type="button"
            disabled={saving}
            onClick={() => {
              onDone?.();
              bigSpends.buy(ask);
            }}
          >
            <ShoppingBag />I bought it
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          <Button
            type="button"
            variant="outline"
            disabled={saving || mine === "talk"}
            onClick={() => run(() => bigSpends.answer(ask, "talk"))}
          >
            <MessageCircle />
            Let&apos;s talk
          </Button>
          <Button
            type="button"
            disabled={saving || mine === "yes"}
            onClick={() => run(() => bigSpends.answer(ask, "yes"))}
          >
            <Check />
            Yes
          </Button>
        </div>
      )}
      <ErrorNote text={error} />
    </div>
  );
}
