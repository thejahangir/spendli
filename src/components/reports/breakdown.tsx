"use client";

import type { ReactNode } from "react";
import { ArrowDown, ArrowUp, ChevronRight } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { MemberAvatar } from "@/components/ui/member-avatar";
import { Progress } from "@/components/ui/progress";
import { getCategoryTheme } from "@/lib/category-theme";
import type {
  BudgetLine,
  Change,
  Glance,
  PersonLine,
} from "@/lib/past-months";
import { formatCurrency, formatShortDate } from "@/lib/utils";
import type { Expense } from "@/types/database";

/** A button with an arrow when there is something to open, else plain text. */
function Row({
  onOpen,
  flush = false,
  children,
}: {
  onOpen?: () => void;
  /** No room for an arrow, when none of the rows has one */
  flush?: boolean;
  children: ReactNode;
}) {
  if (!onOpen) {
    return (
      <div
        className={`flex min-h-[48px] items-center gap-3 ${flush ? "" : "pr-5"}`}
      >
        {children}
      </div>
    );
  }
  return (
    <button
      type="button"
      onClick={onOpen}
      className="-mx-2 flex min-h-[48px] w-[calc(100%+1rem)] items-center gap-2 rounded-xl px-2 text-left transition-colors hover:bg-[#F8F9FA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#390099]"
    >
      <span className="flex min-w-0 flex-1 items-center gap-3">{children}</span>
      <ChevronRight
        className="-mr-1 h-4 w-4 shrink-0 text-[#000000]/45"
        aria-hidden
      />
    </button>
  );
}

function Section({
  title,
  note,
  children,
}: {
  title: string;
  note?: string | null;
  children: ReactNode;
}) {
  return (
    <Card>
      <CardHeader className="pb-2 sm:pb-2">
        <CardTitle>{title}</CardTitle>
        {note && <p className="text-xs text-[#000000]/75">{note}</p>}
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

interface BudgetCardProps {
  title: string;
  lines: BudgetLine[];
  unused?: string[];
  /** Said when today's budgets stand in for the old ones */
  note?: string | null;
  /** Leave out to only show the numbers */
  onOpen?: (line: BudgetLine) => void;
}

export function BudgetCard({
  title,
  lines,
  unused = [],
  note,
  onOpen,
}: BudgetCardProps) {
  return (
    <Section title={title} note={note}>
      <ul className="space-y-1">
        {lines.map((line) => {
          const over = Math.round(line.spent) - Math.round(line.limit);
          const isOver = line.limit > 0 && over > 0;
          return (
            <li key={line.jar?.id ?? "none"}>
              <Row flush onOpen={onOpen && (() => onOpen(line))}>
                <span className="block min-w-0 flex-1 space-y-1.5 py-2">
                  <span className="flex items-baseline justify-between gap-3 text-sm">
                    <span className="min-w-0 truncate font-medium text-[#000000]">
                      {line.name}
                    </span>
                    <span className="shrink-0 tabular-nums text-[#000000]">
                      <span className="font-medium">
                        {formatCurrency(line.spent)}
                      </span>
                      {line.limit > 0 && (
                        <span className="text-xs text-[#000000]/70">
                          {" "}
                          of {formatCurrency(line.limit)}
                        </span>
                      )}
                    </span>
                  </span>
                  {line.limit > 0 && (
                    <Progress
                      className="h-2"
                      value={(line.spent / line.limit) * 100}
                      indicatorColor={
                        isOver ? "#ff0054" : getCategoryTheme(line.name).color
                      }
                    />
                  )}
                  {isOver && (
                    <span className="block text-xs font-medium text-[#ff0054]">
                      {formatCurrency(over)} over
                    </span>
                  )}
                </span>
              </Row>
            </li>
          );
        })}
      </ul>
      {unused.length > 0 && (
        <p className="pt-2 text-xs text-[#000000]/75">
          Nothing spent: {unused.join(", ")}
        </p>
      )}
    </Section>
  );
}

export function PeopleCard({
  lines,
  onOpen,
}: {
  lines: PersonLine[];
  onOpen: (line: PersonLine) => void;
}) {
  return (
    <Section title="Who spent">
      <ul>
        {lines.map((line, index) => (
          <li key={line.member?.id ?? "left"}>
            <Row onOpen={line.spent > 0 ? () => onOpen(line) : undefined}>
              <MemberAvatar
                member={line.member}
                fallbackName={line.name}
                colorIndex={index}
              />
              <span className="min-w-0 flex-1 truncate text-sm font-medium text-[#000000]">
                {line.name}
              </span>
              <span className="shrink-0 text-sm font-medium tabular-nums text-[#000000]">
                {formatCurrency(line.spent)}
              </span>
            </Row>
          </li>
        ))}
      </ul>
    </Section>
  );
}

interface ChangesCardProps {
  changes: Change[];
  note: string;
  /** Names that have a spend this month, so tapping them shows something */
  canOpen: (name: string) => boolean;
  onOpen: (name: string) => void;
}

export function ChangesCard({
  changes,
  note,
  canOpen,
  onOpen,
}: ChangesCardProps) {
  return (
    <Section title="What changed" note={note}>
      <ul>
        {changes.map((change) => {
          const more = change.by > 0;
          const Icon = more ? ArrowUp : ArrowDown;
          return (
            <li key={change.name}>
              <Row
                onOpen={
                  canOpen(change.name) ? () => onOpen(change.name) : undefined
                }
              >
                <Icon
                  aria-hidden
                  className={`h-4 w-4 shrink-0 ${
                    more ? "text-[#9e0059]" : "text-[#008000]"
                  }`}
                />
                <span className="min-w-0 flex-1 truncate text-sm font-medium text-[#000000]">
                  {change.name}
                </span>
                <span className="shrink-0 text-sm tabular-nums text-[#000000]">
                  {formatCurrency(Math.abs(change.by))} {more ? "more" : "less"}
                </span>
              </Row>
            </li>
          );
        })}
      </ul>
    </Section>
  );
}

function GlanceLine({
  label,
  detail,
  amount,
}: {
  label: string;
  detail?: string;
  amount: number;
}) {
  return (
    <>
      <span className="min-w-0 flex-1 py-1.5">
        <span
          className={`block ${
            detail
              ? "text-xs text-[#000000]/75"
              : "text-sm font-medium text-[#000000]"
          }`}
        >
          {label}
        </span>
        {detail && (
          <span className="block truncate text-sm font-medium text-[#000000]">
            {detail}
          </span>
        )}
      </span>
      <span className="shrink-0 text-sm font-medium tabular-nums text-[#000000]">
        {formatCurrency(amount)}
      </span>
    </>
  );
}

export function GlanceCard({
  glance: { biggest, topDay, perDay },
  onOpenSpend,
  onOpenDay,
}: {
  glance: Glance;
  onOpenSpend: (spend: Expense) => void;
  onOpenDay: (day: string) => void;
}) {
  return (
    <Section title="At a glance">
      <Row onOpen={() => onOpenSpend(biggest)}>
        <GlanceLine
          label="Biggest spend"
          detail={biggest.note || biggest.category}
          amount={Number(biggest.amount)}
        />
      </Row>
      <Row onOpen={() => onOpenDay(topDay.day)}>
        <GlanceLine
          label="Costliest day"
          detail={formatShortDate(topDay.day)}
          amount={topDay.total}
        />
      </Row>
      <Row>
        <GlanceLine label="Average for each day" amount={perDay} />
      </Row>
    </Section>
  );
}
