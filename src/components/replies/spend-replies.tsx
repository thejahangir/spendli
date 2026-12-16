"use client";

import { useState, type FormEvent } from "react";
import {
  HandHeart,
  Heart,
  MessageCircleQuestion,
  MessageCircleReply,
  type LucideIcon,
} from "lucide-react";
import { ErrorNote, useSaving } from "@/components/budgets/parts";
import { useReplies } from "@/components/replies/replies-provider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { Expense, SpendReply } from "@/types/database";

const NOT_SAVED = "Could not send. Check your internet and try again.";

const BUTTONS: Array<{
  kind: "heart" | "thanks" | "ask";
  label: string;
  icon: LucideIcon;
}> = [
  { kind: "heart", label: "Heart", icon: Heart },
  { kind: "thanks", label: "Thank you", icon: HandHeart },
  { kind: "ask", label: "What was this for?", icon: MessageCircleQuestion },
];

function joinNames(names: string[]) {
  return names.length < 2
    ? names.join("")
    : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

function Line({ icon: Icon, text }: { icon: LucideIcon; text: string }) {
  return (
    <li className="flex items-start gap-2 text-xs text-[#000000]">
      <Icon className="mt-px h-3.5 w-3.5 shrink-0 text-[#9e0059]" />
      <span className="min-w-0 break-words">{text}</span>
    </li>
  );
}

/** What the family says about a spend, and the buttons to say something */
export function SpendReplies({ spend }: { spend: Expense }) {
  const replies = useReplies();
  const { error, save } = useSaving(NOT_SAVED);
  const [answering, setAnswering] = useState(false);
  if (!replies || spend.is_private) return null;

  const list = replies.of(spend.id);
  const isMine = spend.user_id === replies.me.id;
  const said = (kind: SpendReply["kind"]) =>
    list.filter((r) => r.kind === kind);
  const names = (kind: SpendReply["kind"]) =>
    joinNames(
      said(kind)
        .map((r) =>
          r.user_id === replies.me.id ? "You" : replies.nameOf(r.user_id)
        )
        .sort((a, b) => Number(b === "You") - Number(a === "You"))
    );
  const answer = said("answer")[0];
  const asked = said("ask").length > 0;
  if (isMine && list.length === 0) return null;

  return (
    <div className="space-y-2.5">
      {!isMine && (
        <div className="flex flex-wrap gap-2">
          {BUTTONS.map(({ kind, label, icon: Icon }) => {
            const on = said(kind).some((r) => r.user_id === replies.me.id);
            return (
              <button
                key={kind}
                type="button"
                aria-pressed={on}
                onClick={() => save(() => replies.toggle(spend, kind))}
                className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-colors ${
                  on
                    ? "border-[#9e0059] bg-[#9e0059]/10 text-[#9e0059]"
                    : "border-[#DFE3E8] bg-[#FFFFFF] text-[#000000] hover:border-[#9e0059]"
                }`}
              >
                <Icon
                  className={`h-4 w-4 text-[#9e0059] ${
                    on && kind === "heart" ? "fill-current" : ""
                  }`}
                />
                {label}
              </button>
            );
          })}
        </div>
      )}

      {list.length > 0 && (
        <ul aria-label="Family replies" className="space-y-1.5">
          {said("heart").length > 0 && (
            <Line icon={Heart} text={`${names("heart")} sent a heart`} />
          )}
          {said("thanks").length > 0 && (
            <Line icon={HandHeart} text={`${names("thanks")} said thank you`} />
          )}
          {asked && (
            <Line
              icon={MessageCircleQuestion}
              text={`${names("ask")} asked: What was this for?`}
            />
          )}
          {answer && (
            <Line
              icon={MessageCircleReply}
              text={`${
                isMine ? "You" : replies.nameOf(answer.user_id)
              } answered: ${answer.body}`}
            />
          )}
        </ul>
      )}

      {isMine && asked && (!answer || answering) && (
        <AnswerForm
          spend={spend}
          start={answer?.body ?? ""}
          onDone={() => setAnswering(false)}
        />
      )}
      {isMine && answer && !answering && (
        <button
          type="button"
          onClick={() => setAnswering(true)}
          className="min-h-[40px] text-xs font-medium text-[#390099]"
        >
          Change my answer
        </button>
      )}
      <ErrorNote text={error} />
    </div>
  );
}

function AnswerForm({
  spend,
  start,
  onDone,
}: {
  spend: Expense;
  start: string;
  onDone: () => void;
}) {
  const replies = useReplies();
  const [text, setText] = useState(start);
  const { saving, error, setError, save } = useSaving(NOT_SAVED);

  async function send(e: FormEvent) {
    e.preventDefault();
    if (!text.trim()) {
      setError("Please write what it was for.");
      return;
    }
    if (await save(async () => replies?.answer(spend, text.trim()))) onDone();
  }

  return (
    <form noValidate onSubmit={send} className="space-y-2">
      <div className="flex gap-2">
        <Input
          aria-label="Your answer"
          placeholder="Write what it was for"
          autoComplete="off"
          maxLength={200}
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setError(null);
          }}
          className="min-w-0 flex-1"
        />
        <Button type="submit" disabled={saving} className="shrink-0">
          {saving ? "Sending..." : "Answer"}
        </Button>
      </div>
      <ErrorNote text={error} />
    </form>
  );
}

/** Small signs on a closed row, so nobody has to open each spend */
export function ReplyMarks({ spend }: { spend: Expense }) {
  const replies = useReplies();
  if (!replies || spend.is_private) return null;
  const list = replies.of(spend.id);
  const kind = (...kinds: string[]) =>
    list.filter((r) => kinds.includes(r.kind));
  const love = kind("heart", "thanks").length;
  const waiting =
    spend.user_id === replies.me.id &&
    kind("ask").length > 0 &&
    !kind("answer").length;
  return (
    <>
      {love > 0 && (
        <span
          aria-label={`${love} kind ${love === 1 ? "reply" : "replies"}`}
          className="inline-flex items-center gap-1 rounded-full bg-[#9e0059]/10 px-2 py-0.5 text-[11px] font-medium text-[#9e0059]"
        >
          <Heart className="h-3 w-3 fill-current" />
          {love}
        </span>
      )}
      {waiting ? (
        <span className="inline-flex items-center gap-1 rounded-full bg-[#390099]/10 px-2 py-0.5 text-[11px] font-medium text-[#390099]">
          <MessageCircleQuestion className="h-3 w-3" />
          Question for you
        </span>
      ) : (
        kind("ask", "answer").length > 0 && (
          <span
            aria-label="Has a question"
            className="inline-flex items-center rounded-full bg-[#F8F9FA] px-2 py-0.5"
          >
            <MessageCircleQuestion className="h-3 w-3 text-[#000000]" />
          </span>
        )
      )}
    </>
  );
}
