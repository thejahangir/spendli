"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { errorText } from "@/lib/budget-actions";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

/** Loads when the page opens and whenever `load` changes. Keeps the old data. */
export function useLoad<T>(load: () => Promise<T>) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [round, setRound] = useState(0);

  useEffect(() => {
    let gone = false;
    setLoading(true);
    setError(null);
    load()
      .then((next) => !gone && setData(next))
      .catch(
        (problem) =>
          !gone &&
          setError(errorText(problem, "Could not load this. Please try again."))
      )
      .finally(() => !gone && setLoading(false));
    return () => {
      gone = true;
    };
  }, [load, round]);

  const reload = useCallback(() => setRound((n) => n + 1), []);
  return { data, error, loading, reload };
}

/** Shows what was loaded, or why it is not there */
export function Loaded<T>({
  from,
  children,
}: {
  from: ReturnType<typeof useLoad<T>>;
  children: (data: T) => ReactNode;
}) {
  if (from.error) {
    return (
      <Card className="flex flex-col items-center gap-4 p-10 text-center">
        <p role="alert" className="text-sm text-[#000000]">
          {from.error}
        </p>
        <Button type="button" onClick={from.reload}>
          Try Again
        </Button>
      </Card>
    );
  }
  if (!from.data) {
    return (
      <div role="status" className="space-y-4">
        <span className="sr-only">Loading</span>
        <div className="h-28 animate-pulse rounded-[22px] bg-[#E6EAF0]/70" />
        <div className="h-72 animate-pulse rounded-[22px] bg-[#E6EAF0]/70" />
      </div>
    );
  }
  return (
    <div
      aria-busy={from.loading}
      className={`space-y-5 transition-opacity ${from.loading ? "opacity-60" : ""}`}
    >
      {children(from.data)}
    </div>
  );
}

export const numberText = (value: number) =>
  Math.round(value).toLocaleString("en-IN");

export const percent = (part: number, all: number) =>
  all > 0 ? `${Math.round((part / all) * 100)}%` : "0%";

export function Tile({
  label,
  value,
  detail,
  icon: Icon,
}: {
  label: string;
  value: string;
  detail?: string;
  icon: LucideIcon;
}) {
  return (
    <Card className="p-5">
      <p className="flex items-center gap-2.5 text-sm text-[#000000]/75">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#390099]/10">
          <Icon aria-hidden className="h-4 w-4 text-[#390099]" />
        </span>
        {label}
      </p>
      <p className="mt-3 text-2xl font-medium text-[#000000]">{value}</p>
      {detail && <p className="mt-1 text-xs text-[#000000]/75">{detail}</p>}
    </Card>
  );
}

export function Panel({
  title,
  detail,
  action,
  children,
}: {
  title: string;
  detail?: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <Card className="p-5">
      <div className="mb-4 flex items-start justify-between gap-4">
        <div>
          <h2 className="text-base font-medium text-[#000000]">{title}</h2>
          {detail && (
            <p className="mt-0.5 text-xs text-[#000000]/75">{detail}</p>
          )}
        </div>
        {action}
      </div>
      {children}
    </Card>
  );
}

export function Nothing({ text }: { text: string }) {
  return <p className="py-8 text-center text-sm text-[#000000]/75">{text}</p>;
}

/** The next round number above the highest one: 1, 2, 5, 10, 20, 50 ... */
function roundUp(value: number): number {
  if (value <= 4) return 4;
  const size = 10 ** Math.floor(Math.log10(value));
  const step = [1, 2, 4, 5, 10].find((s) => s * size >= value) ?? 10;
  return step * size;
}

export interface Column {
  label: string;
  value: number;
}

/** Columns over time. Point at one to see its number, or show all as a table. */
export function ColumnChart({
  title,
  detail,
  columns,
  show = numberText,
  unit,
}: {
  title: string;
  detail?: string;
  columns: Column[];
  show?: (value: number) => string;
  unit: string;
}) {
  const [asTable, setAsTable] = useState(false);
  const [at, setAt] = useState<number | null>(null);
  const top = roundUp(Math.max(...columns.map((c) => c.value), 0));
  const pointed = at === null ? null : columns[at];
  const isEmpty = columns.every((c) => c.value === 0);

  return (
    <Panel
      title={title}
      detail={detail}
      action={
        <button
          type="button"
          aria-pressed={asTable}
          onClick={() => setAsTable((now) => !now)}
          className="shrink-0 text-xs font-medium text-[#390099] hover:underline"
        >
          {asTable ? "Show chart" : "Show numbers"}
        </button>
      }
    >
      {asTable ? (
        <div className="max-h-64 overflow-y-auto">
          <table className="w-full text-sm">
            <thead className="sr-only">
              <tr>
                <th>When</th>
                <th>{unit}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E6EAF0]">
              {[...columns].reverse().map((c) => (
                <tr key={c.label}>
                  <td className="py-1.5">{c.label}</td>
                  <td className="py-1.5 text-right tabular-nums">
                    {show(c.value)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : isEmpty ? (
        <Nothing text="Nothing to show for these days yet." />
      ) : (
        <div aria-hidden>
          <div className="relative ml-12 h-52" onMouseLeave={() => setAt(null)}>
            {[1, 0.5, 0].map((part) => (
              <div
                key={part}
                className="absolute inset-x-0 border-t border-[#E6EAF0]"
                style={{ bottom: `${part * 100}%` }}
              >
                <span className="absolute right-full -translate-y-1/2 whitespace-nowrap pr-2 text-[11px] tabular-nums text-[#000000]/70">
                  {show(top * part)}
                </span>
              </div>
            ))}
            <div className="absolute inset-0 flex">
              {columns.map((c, i) => (
                <div
                  key={c.label}
                  onMouseEnter={() => setAt(i)}
                  className="flex h-full min-w-0 flex-1 items-end justify-center px-px"
                >
                  <div
                    className={`w-full max-w-[24px] rounded-t bg-[#390099] transition-opacity ${
                      at !== null && at !== i ? "opacity-40" : ""
                    }`}
                    style={{
                      height: `${(c.value / top) * 100}%`,
                      minHeight: c.value > 0 ? 2 : 0,
                    }}
                  />
                </div>
              ))}
            </div>
            {pointed && at !== null && (
              <div
                className="pointer-events-none absolute top-0 z-10 -translate-x-1/2 whitespace-nowrap rounded-lg border border-[#DFE3E8] bg-[#FFFFFF] px-3 py-1.5 text-center shadow-md"
                style={{
                  left: `${Math.min(
                    Math.max(((at + 0.5) / columns.length) * 100, 8),
                    92
                  )}%`,
                }}
              >
                <p className="text-sm font-medium">
                  {show(pointed.value)} {unit}
                </p>
                <p className="text-[11px] text-[#000000]/75">{pointed.label}</p>
              </div>
            )}
          </div>
          <div className="ml-12 mt-2 flex justify-between text-[11px] text-[#000000]/70">
            <span>{columns[0].label}</span>
            <span>{columns[columns.length >> 1].label}</span>
            <span>{columns[columns.length - 1].label}</span>
          </div>
        </div>
      )}
    </Panel>
  );
}

export interface Bar {
  name: string;
  value: number;
  text?: string;
}

/** Names with a bar, the longest one first */
export function BarList({ bars, empty }: { bars: Bar[]; empty: string }) {
  const longest = Math.max(...bars.map((b) => b.value), 1);
  if (!bars.length) return <Nothing text={empty} />;
  return (
    <ul className="space-y-3.5">
      {bars.map((b) => (
        <li key={b.name}>
          <div className="flex justify-between gap-4 text-sm">
            <span className="min-w-0 truncate">{b.name}</span>
            <span className="shrink-0 tabular-nums">
              {b.text ?? numberText(b.value)}
            </span>
          </div>
          <div className="mt-1.5 h-2 rounded-full bg-[#390099]/10">
            <div
              className="h-full rounded-full bg-[#390099]"
              style={{ width: `${(b.value / longest) * 100}%` }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}

export function Pager({
  page,
  total,
  onPage,
}: {
  page: number;
  total: number;
  onPage: (page: number) => void;
}) {
  const last = Math.max(Math.ceil(total / 50) - 1, 0);
  if (last === 0) return null;
  return (
    <div className="mt-4 flex items-center justify-end gap-3 text-sm">
      <span className="text-[#000000]/75">
        Page {page + 1} of {last + 1}
      </span>
      <Button
        type="button"
        size="sm"
        variant="outline"
        disabled={page === 0}
        onClick={() => onPage(page - 1)}
      >
        Back
      </Button>
      <Button
        type="button"
        size="sm"
        variant="outline"
        disabled={page >= last}
        onClick={() => onPage(page + 1)}
      >
        Next
      </Button>
    </div>
  );
}

export const cellClass = "px-3 py-3 align-middle first:pl-0 last:pr-0";

export function TableHead({ names }: { names: string[] }) {
  return (
    <thead>
      <tr className="border-b border-[#DFE3E8] text-left text-xs text-[#000000]/75">
        {names.map((name) => (
          <th
            key={name}
            className={`${cellClass} whitespace-nowrap font-medium`}
          >
            {name}
          </th>
        ))}
      </tr>
    </thead>
  );
}

/** The value, but only once the person stops typing */
export function useSettled(value: string): string {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), 350);
    return () => clearTimeout(timer);
  }, [value]);
  return settled;
}
