"use client";

import { useState } from "react";
import { ArrowRight, Lock } from "lucide-react";
import type {
  AskBar,
  AskBlock,
  AskFact,
  AskPage,
  AskSpendRow,
} from "@/lib/ask-spendli/types";
import { formatCurrency, formatShortDate } from "@/lib/utils";
import { Collapse, SmoothList } from "@/components/ui/collapse";

const FIRST_ROWS = 4;

const boxClass = "rounded-xl border border-[#E6EAF0] bg-[#FFFFFF] tint-purple";

function FactList({ rows }: { rows: AskFact[] }) {
  return (
    <dl className={`${boxClass} divide-y divide-[#E6EAF0] dark:divide-white/10`}>
      {rows.map((row, i) => (
        <div
          key={`${row.label}-${i}`}
          className="flex items-baseline justify-between gap-3 px-3 py-2"
        >
          <dt className="min-w-0 text-xs text-[#000000]/75">{row.label}</dt>
          <dd
            className={`shrink-0 text-right text-xs font-medium tabular-nums ${
              row.tone === "warn"
                ? "text-[#ff0054]"
                : row.tone === "good"
                  ? "text-[#008000]"
                  : "text-[#000000]"
            }`}
          >
            {row.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

function BarList({ title, rows }: { title: string; rows: AskBar[] }) {
  const highest = Math.max(...rows.map((r) => r.amount), 1);
  return (
    <figure className={`${boxClass} px-3 py-2.5`}>
      <figcaption className="mb-2 text-xs font-medium text-[#000000]">
        {title}
      </figcaption>
      <ul className="space-y-2">
        {rows.map((row) => (
          <li key={row.label}>
            <div className="flex items-baseline justify-between gap-3 text-xs">
              <span className="min-w-0 truncate text-[#000000]">{row.label}</span>
              <span className="shrink-0 font-medium tabular-nums text-[#000000]">
                {formatCurrency(row.amount)}
                {row.hint && (
                  <span className="ml-1.5 font-normal text-[#000000]/65">
                    {row.hint}
                  </span>
                )}
              </span>
            </div>
            <div aria-hidden="true" className="mt-1 h-1.5">
              <div
                className={`h-full rounded-r ${
                  row.tone === "warn"
                    ? "bg-[#ff0054]"
                    : "bg-[#390099] dark:bg-[#b794ff]"
                }`}
                style={{
                  width: `${(row.amount / highest) * 100}%`,
                  minWidth: row.amount > 0 ? 3 : 0,
                }}
              />
            </div>
          </li>
        ))}
      </ul>
    </figure>
  );
}

function SpendList({
  title,
  total,
  rows,
}: {
  title: string;
  total: number;
  rows: AskSpendRow[];
}) {
  const [showAll, setShowAll] = useState(false);
  return (
    <div className={`${boxClass} px-3 py-2.5`}>
      <p className="text-xs font-medium text-[#000000]">{title}</p>
      <SmoothList all={showAll}>
        {(all) => (
          <ul className="divide-y divide-[#E6EAF0] dark:divide-white/10">
            {(all ? rows : rows.slice(0, FIRST_ROWS)).map((row) => (
              <li key={row.id} className="flex items-center justify-between gap-3 py-2">
                <div className="min-w-0">
                  <p className="truncate text-xs text-[#000000]">{row.title}</p>
                  <p className="flex items-center gap-1 text-[11px] text-[#000000]/65">
                    {row.isPrivate && (
                      <Lock aria-label="Private" className="h-3 w-3 shrink-0" />
                    )}
                    {formatShortDate(row.date)} • {row.who}
                  </p>
                </div>
                <span className="shrink-0 text-xs font-medium tabular-nums text-[#000000]">
                  {formatCurrency(row.amount)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </SmoothList>
      {rows.length > FIRST_ROWS && (
        <button
          type="button"
          aria-expanded={showAll}
          onClick={() => setShowAll((v) => !v)}
          className="min-h-[40px] w-full text-xs font-medium text-[#390099]"
        >
          {showAll ? "Show less" : `Show all ${rows.length}`}
        </button>
      )}
      <Collapse open={showAll && total > rows.length}>
        <p className="text-[11px] text-[#000000]/65">
          {total - rows.length} older ones are not shown here.
        </p>
      </Collapse>
    </div>
  );
}

interface AnswerBlocksProps {
  blocks: AskBlock[];
  onOpenPage: (page: AskPage) => void;
}

export function AnswerBlocks({ blocks, onOpenPage }: AnswerBlocksProps) {
  return blocks.map((block, i) => {
    switch (block.type) {
      case "facts":
        return <FactList key={i} rows={block.rows} />;
      case "bars":
        return <BarList key={i} title={block.title} rows={block.rows} />;
      case "spends":
        return (
          <SpendList
            key={i}
            title={block.title}
            total={block.total}
            rows={block.rows}
          />
        );
      case "link":
        return (
          <button
            key={i}
            type="button"
            onClick={() => onOpenPage(block.page)}
            className="inline-flex min-h-[44px] items-center gap-1.5 text-xs font-medium text-[#390099]"
          >
            {block.label}
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        );
      default:
        // Actions have their own card
        return null;
    }
  });
}
