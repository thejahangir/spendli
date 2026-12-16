"use client";

import { useId, useState } from "react";
import {
  ArrowRight,
  ChevronDown,
  MessageCircle,
  Search,
  X,
} from "lucide-react";
import type { AppTabId } from "@/components/tabs/home-tab";
import { buttonVariants } from "@/components/ui/button";
import { Collapse } from "@/components/ui/collapse";
import { Input } from "@/components/ui/input";
import {
  ABOUT,
  QUESTIONS,
  QUESTION_GROUPS,
  type Question,
  type QuestionGroup,
} from "@/lib/about";
import { buildWhatsAppUrl } from "@/lib/utils";

/** Small words that would match nearly every answer */
const SKIP = new Set(
  "a an and are at can do does for how i in is it me my of on or the to we what when where who why you your".split(
    " "
  )
);

function findQuestions(search: string): Question[] {
  const all = search.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
  const useful = all.filter((word) => !SKIP.has(word));
  const words = useful.length > 0 ? useful : all;
  if (words.length === 0) return [];
  return QUESTIONS.map((question) => {
    const { title, text, words: more = "", group } = question;
    const top = `${title} ${more} ${group}`.toLowerCase();
    const rest = text.join(" ").toLowerCase();
    // "alerts" should also find "alert"
    const stems = words.map((w) => (w.length > 3 ? w.replace(/s$/, "") : w));
    if (!stems.every((w) => top.includes(w) || rest.includes(w))) return null;
    return { question, score: stems.filter((w) => top.includes(w)).length };
  })
    .filter((match) => match !== null)
    .sort((a, b) => b.score - a.score)
    .map(({ question }) => question);
}

interface QuestionsProps {
  onNavigateTab: (tab: AppTabId) => void;
}

export function Questions({ onNavigateTab }: QuestionsProps) {
  const [search, setSearch] = useState("");
  const [group, setGroup] = useState<QuestionGroup>("Money");
  const [openTitle, setOpenTitle] = useState<string | null>(null);

  const wanted = search.trim();
  const shown = wanted
    ? findQuestions(wanted)
    : QUESTIONS.filter((question) => question.group === group);

  return (
    <div>
      <div className="relative">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#000000]/55" />
        <Input
          aria-label="Search questions"
          placeholder="Search, like password or alerts"
          enterKeyHint="search"
          autoComplete="off"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="min-h-[44px] pl-10 pr-12 text-sm"
        />
        {search && (
          <button
            type="button"
            aria-label="Clear search"
            onClick={() => setSearch("")}
            className="absolute right-0.5 top-1/2 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-xl text-[#000000]/60"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {!wanted && (
        <div
          role="group"
          aria-label="Kinds of questions"
          className="mt-3 flex flex-wrap gap-1.5 sm:gap-2"
        >
          {QUESTION_GROUPS.map((name) => (
            <button
              key={name}
              type="button"
              aria-pressed={group === name}
              onClick={() => setGroup(name)}
              className={`min-h-[36px] rounded-full px-2.5 text-xs sm:px-3 font-medium transition-colors ${
                group === name
                  ? "bg-[#9e0059] text-white"
                  : "border border-[#DFE3E8] text-[#000000] hover:bg-[#F8F9FA]"
              }`}
            >
              {name}
            </button>
          ))}
        </div>
      )}

      <p role="status" className="sr-only">
        {wanted &&
          (shown.length === 1
            ? "1 question found"
            : `${shown.length} questions found`)}
      </p>

      {shown.length > 0 ? (
        <ul className="mt-2 divide-y divide-dashed divide-[#DFE3E8] dark:!divide-white/15">
          {shown.map((question) => (
            <QuestionRow
              key={question.title}
              question={question}
              open={openTitle === question.title}
              onToggle={() =>
                setOpenTitle(
                  openTitle === question.title ? null : question.title
                )
              }
              onNavigateTab={onNavigateTab}
            />
          ))}
        </ul>
      ) : (
        <div className="py-6 text-center">
          <p className="text-sm text-[#000000]">
            No answer here yet. We are happy to help.
          </p>
          <a
            href={buildWhatsAppUrl(
              `Hello, I need help with Spendli: ${wanted}`,
              ABOUT.phone
            )}
            target="_blank"
            rel="noopener noreferrer"
            className={buttonVariants({ size: "sm", className: "mt-3" })}
          >
            <MessageCircle />
            Ask us on WhatsApp
          </a>
        </div>
      )}
    </div>
  );
}

function QuestionRow({
  question,
  open,
  onToggle,
  onNavigateTab,
}: QuestionsProps & {
  question: Question;
  open: boolean;
  onToggle: () => void;
}) {
  const id = useId();
  const goTo = question.open;
  return (
    <li>
      <h4>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={id}
          onClick={onToggle}
          className="flex min-h-[48px] w-full items-center gap-3 py-2 text-left text-sm font-medium text-[#000000]"
        >
          <span className="min-w-0 flex-1">{question.title}</span>
          <ChevronDown
            aria-hidden
            className={`h-4 w-4 shrink-0 text-[#390099] transition-transform ${
              open ? "rotate-180" : ""
            }`}
          />
        </button>
      </h4>
      <Collapse open={open} id={id}>
        <div className="space-y-2 pb-4 text-sm leading-relaxed text-[#000000]/75">
          {question.text.map((line) => (
            <p key={line}>{line}</p>
          ))}
          {goTo && (
            <button
              type="button"
              onClick={() => onNavigateTab(goTo.tab)}
              className={buttonVariants({
                variant: "outline",
                size: "sm",
                className: "!mt-3 text-[#390099]",
              })}
            >
              {goTo.label}
              <ArrowRight />
            </button>
          )}
        </div>
      </Collapse>
    </li>
  );
}
