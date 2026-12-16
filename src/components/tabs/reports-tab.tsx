"use client";

import { useRef, useState } from "react";
import {
  Banknote,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Landmark,
  Lock,
  Share2,
  WifiOff,
} from "lucide-react";
import { Pill } from "@/components/budgets/parts";
import {
  BudgetCard,
  ChangesCard,
  GlanceCard,
  PeopleCard,
} from "@/components/reports/breakdown";
import { DayCalendar } from "@/components/reports/day-calendar";
import { MonthBars } from "@/components/reports/month-bars";
import { SpendDialog } from "@/components/reports/spend-dialog";
import { SpendList } from "@/components/reports/spend-list";
import { YearView } from "@/components/reports/year-view";
import { SummaryShareModal } from "@/components/summary-share-modal";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { PageTitle } from "@/components/ui/page-title";
import { Progress } from "@/components/ui/progress";
import { SelectMenu } from "@/components/ui/select-menu";
import { SkeletonCard } from "@/components/ui/skeleton-card";
import {
  addMonths,
  barMonths,
  budgetText,
  currentMonth,
  describeMonth,
  getBudgetLines,
  getChanges,
  getGlance,
  getLimits,
  getPersonLines,
  groupName,
  LEFT_FAMILY,
  monthName,
  monthsBetween,
  rangeOf,
  sumOf,
  upToSameDay,
} from "@/lib/past-months";
import { usePastInfo, usePastSpends } from "@/lib/use-past-spends";
import { formatCurrency, formatShortDate } from "@/lib/utils";
import type { BudgetJar, Expense, Household, Profile } from "@/types/database";

interface ReportsTabProps {
  profile: Profile;
  household: Household;
  members: Profile[];
  jars: BudgetJar[];
  /** Opened from this month's spends on Home */
  startThisMonth: boolean;
  /** Spends that are being deleted */
  hiddenIds: Record<string, boolean>;
  /** Changes whenever something was saved */
  version: unknown;
  onDeleteExpense: (expense: Expense) => void;
  onRefresh: () => Promise<void>;
}

interface Filter {
  label: string;
  /** Private spends are only shown on their own, so the sums always match */
  isPrivate?: boolean;
  /** When it is one day, like "2026-11-03" */
  day?: string;
  test: (e: Expense) => boolean;
}

const arrowClass =
  "inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-[#D1D5DB] bg-[#FFFFFF] text-[#000000] hover:bg-[#F8F9FA] disabled:opacity-40";

const isShared = (e: Expense) => !e.is_private;

export function ReportsTab({
  profile,
  household,
  members,
  jars,
  startThisMonth,
  hiddenIds,
  version,
  onDeleteExpense,
  onRefresh,
}: ReportsTabProps) {
  const current = currentMonth();
  const info = usePastInfo(household.id, version);
  const first = info?.first ?? addMonths(current, -11);

  const [chosen, setChosen] = useState<string | null>(null);
  const [year, setYear] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter | null>(null);
  const [openSpend, setOpenSpend] = useState<Expense | null>(null);
  const [shareOpen, setShareOpen] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);

  // A new family has no past month yet
  const month =
    chosen ??
    (startThisMonth || first === current ? current : addMonths(current, -1));
  const isCurrent = month === current;
  const before = addMonths(month, -1);
  const bars = barMonths(month, first, current);

  const yearMonths = year
    ? monthsBetween(`${year}-01`, `${year}-12`).filter(
        (m) => m >= first && m <= current
      )
    : [];
  const from = year ? yearMonths[0] : addMonths(bars[0], -1);
  const to = year
    ? yearMonths[yearMonths.length - 1]
    : bars[bars.length - 1];
  const { byMonth, failed, retry } = usePastSpends(
    household.id,
    from,
    to,
    version
  );
  const ready =
    Boolean(info) && monthsBetween(from, to).every((m) => byMonth[m]);

  const spendsOf = (m: string) =>
    (byMonth[m] ?? []).filter((e) => !hiddenIds[e.id]);
  const sharedOf = (m: string) => spendsOf(m).filter(isShared);

  function openMonth(next: string) {
    setYear(null);
    setChosen(next);
    setFilter(null);
  }

  function showOnly(next: Filter) {
    setFilter(next);
    // Wait until the shorter list is on screen
    requestAnimationFrame(() =>
      listRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })
    );
  }

  const years = monthsBetween(first, current)
    .filter((m, i) => i === 0 || m.endsWith("-01"))
    .map((m) => m.slice(0, 4))
    .reverse();
  const monthOptions = monthsBetween(first, current)
    .reverse()
    .map((m) => ({
      value: m,
      label: rangeOf(m).label,
      hint:
        m === current
          ? "So far"
          : m === addMonths(current, -1)
          ? "Last month"
          : undefined,
    }));

  const yearIndex = year ? years.indexOf(year) : -1;
  const step = (by: 1 | -1) => {
    if (year) setYear(years[yearIndex - by]);
    else openMonth(addMonths(month, by));
  };
  const canGoBack = year ? yearIndex < years.length - 1 : month > first;
  const canGoOn = year ? yearIndex > 0 : month < current;

  const showDay = (day: string) =>
    showOnly({
      label: formatShortDate(day),
      day,
      test: (e) => e.expense_date === day,
    });

  const label = rangeOf(month).label;
  const spends = sharedOf(month);

  return (
    <div className="space-y-4 sm:space-y-6">
      <PageTitle
        title="Past Months Summary"
        detail="See where your money went"
      >
        {!year && ready && spends.length > 0 && (
          <Button
            type="button"
            variant="outline"
            onClick={() => setShareOpen(true)}
            className="shrink-0 px-4"
          >
            <Share2 className="h-4 w-4 text-[#390099]" />
            Share
          </Button>
        )}
      </PageTitle>

      <Card>
        <CardContent className="space-y-3 pt-5 sm:pt-6">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex gap-2">
              <Pill active={!year} onClick={() => setYear(null)}>
                Month
              </Pill>
              <Pill
                active={Boolean(year)}
                onClick={() => setYear((now) => now ?? month.slice(0, 4))}
              >
                Whole year
              </Pill>
            </div>
            <div className="flex min-w-[260px] flex-1 items-center gap-2 sm:max-w-[360px]">
              <button
                type="button"
                aria-label={year ? "Year before" : "Month before"}
                disabled={!canGoBack}
                onClick={() => step(-1)}
                className={arrowClass}
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
              {year ? (
                <SelectMenu
                  ariaLabel="Choose a year"
                  value={year}
                  options={years.map((y) => ({ value: y, label: y }))}
                  onChange={setYear}
                  icon={<Calendar className="h-4 w-4 shrink-0 text-[#390099]" />}
                  className="min-w-0 flex-1"
                />
              ) : (
                <SelectMenu
                  ariaLabel="Choose a month"
                  value={month}
                  options={monthOptions}
                  onChange={openMonth}
                  icon={<Calendar className="h-4 w-4 shrink-0 text-[#390099]" />}
                  className="min-w-0 flex-1"
                />
              )}
              <button
                type="button"
                aria-label={year ? "Year after" : "Month after"}
                disabled={!canGoOn}
                onClick={() => step(1)}
                className={arrowClass}
              >
                <ChevronRight className="h-5 w-5" />
              </button>
            </div>
          </div>
        </CardContent>
      </Card>

      {!ready && failed ? (
        <Card tint="red" role="alert">
          <CardContent className="flex flex-col items-center gap-3 py-10 pt-10 text-center sm:pt-10">
            <WifiOff className="h-7 w-7 text-[#390099]" />
            <div>
              <p className="text-base font-medium text-[#000000]">
                Could not load {year ?? label}
              </p>
              <p className="text-sm text-[#000000]/75">
                Your spends are safe. Please check your internet.
              </p>
            </div>
            <Button type="button" onClick={retry}>
              Try Again
            </Button>
          </CardContent>
        </Card>
      ) : !ready ? (
        <div role="status" className="space-y-4 sm:space-y-6">
          <span className="sr-only">Loading {year ?? label}</span>
          <SkeletonCard lines={5} />
          <SkeletonCard lines={4} />
        </div>
      ) : year ? (
        <YearView
          year={year}
          months={yearMonths}
          current={current}
          spendsOf={sharedOf}
          jars={jars}
          members={members}
          onOpenMonth={openMonth}
        />
      ) : (
        renderMonth()
      )}

      {openSpend && (
        <SpendDialog
          spend={openSpend}
          who={
            openSpend.user_id === profile.id
              ? "You"
              : members.find((m) => m.id === openSpend.user_id)?.full_name ||
                LEFT_FAMILY
          }
          isMine={openSpend.user_id === profile.id}
          jars={jars}
          onClose={() => setOpenSpend(null)}
          onDelete={() => {
            onDeleteExpense(openSpend);
            setOpenSpend(null);
          }}
          onChanged={onRefresh}
        />
      )}
    </div>
  );

  function renderMonth() {
    const mine = spendsOf(month).filter((e) => e.is_private);
    const total = sumOf(spends);
    const beforeSpends = sharedOf(before);
    const text = describeMonth(month, spends, beforeSpends, isCurrent);

    const limits = getLimits(
      month,
      household,
      jars,
      info?.history ?? [],
      current
    );
    const budget = budgetText(total, limits.family);
    const isOver = Math.round(total) > Math.round(limits.family);
    const { lines, unused } = getBudgetLines(spends, jars, limits);
    const jarNames = new Map(jars.map((j) => [j.id, j.name]));
    const { up, down } = getChanges(
      spends,
      upToSameDay(beforeSpends, isCurrent),
      jarNames
    );
    const changes = [...up, ...down];
    const glance = getGlance(month, spends, isCurrent);
    const memberIds = new Set(members.map((m) => m.id));

    const paidFrom = [
      {
        name: "Cash",
        icon: Banknote,
        test: (e: Expense) => e.payment_method === "cash",
      },
      {
        name: "Bank or UPI",
        icon: Landmark,
        test: (e: Expense) => e.payment_method !== "cash",
      },
    ];
    const listed = (filter?.isPrivate ? mine : spends).filter(
      (e) => !filter || filter.test(e)
    );

    return (
      <>
        <Card>
          <CardContent className="grid gap-5 pt-5 sm:pt-6 lg:grid-cols-2 lg:gap-8">
            <div className="space-y-4">
              <div aria-live="polite">
                <p className="text-lg font-medium leading-snug text-[#000000]">
                  {total > 0
                    ? text.total
                    : isCurrent
                    ? `Nothing is added for ${monthName(month)} yet.`
                    : `No family spends were added in ${monthName(month)}.`}
                </p>
                {text.compare && (
                  <p className="mt-1 text-sm text-[#000000]">{text.compare}</p>
                )}
              </div>
              {total > 0 && budget && (
                <div className="space-y-1.5">
                  <Progress
                    value={(total / limits.family) * 100}
                    indicatorColor={isOver ? "#ff0054" : "#008000"}
                  />
                  <p
                    className={`text-sm ${
                      isOver
                        ? "font-medium text-[#ff0054]"
                        : "text-[#000000]"
                    }`}
                  >
                    {budget}
                  </p>
                  {!limits.remembered && (
                    <p className="text-xs text-[#000000]/75">
                      This is today&apos;s budget. The budget of{" "}
                      {monthName(month)} was not saved.
                    </p>
                  )}
                </div>
              )}
              {total > 0 && (
                <div className="grid grid-cols-2 gap-2">
                  {paidFrom.map(({ name, icon: Icon, test }) => {
                    const amount = sumOf(spends.filter(test));
                    return (
                      <button
                        key={name}
                        type="button"
                        disabled={amount === 0}
                        onClick={() => showOnly({ label: name, test })}
                        className="flex min-h-[56px] items-center gap-2.5 rounded-xl border border-[#DFE3E8] bg-[#F8F9FA] px-3 py-2 text-left hover:border-[#390099] disabled:hover:border-[#DFE3E8]"
                      >
                        <Icon className="h-4 w-4 shrink-0 text-[#390099]" />
                        <span className="min-w-0">
                          <span className="block text-xs text-[#000000]/75">
                            {name}
                          </span>
                          <span className="block text-sm font-medium tabular-nums text-[#000000]">
                            {formatCurrency(amount)}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
              {mine.length > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    showOnly({
                      label: "your private spends",
                      isPrivate: true,
                      test: () => true,
                    })
                  }
                  className="flex min-h-[44px] w-full items-center gap-2 text-left text-sm text-[#000000]"
                >
                  <Lock className="h-4 w-4 shrink-0 text-[#390099]" />
                  <span className="min-w-0 flex-1">
                    Your private spends, not counted above
                  </span>
                  <span className="font-medium tabular-nums">
                    {formatCurrency(sumOf(mine))}
                  </span>
                  <ChevronRight
                    aria-hidden
                    className="h-4 w-4 shrink-0 text-[#000000]/45"
                  />
                </button>
              )}
            </div>
            {bars.length > 1 && (
              <div className="self-end">
                <MonthBars
                  months={bars.map((m) => ({
                    month: m,
                    total: sumOf(sharedOf(m)),
                  }))}
                  selected={month}
                  current={current}
                  onSelect={openMonth}
                />
              </div>
            )}
          </CardContent>
        </Card>

        {(spends.length > 0 || mine.length > 0) && (
          <div className="grid grid-cols-1 items-start gap-4 sm:gap-6 lg:grid-cols-12">
            {spends.length > 0 && (
              <div className="space-y-4 sm:space-y-6 lg:col-span-5">
                <DayCalendar
                  month={month}
                  spends={spends}
                  selected={filter?.day ?? null}
                  onSelect={(day) => (day ? showDay(day) : setFilter(null))}
                />
                <BudgetCard
                  title="Where it went"
                  note={
                    limits.remembered || !lines.some((l) => l.limit > 0)
                      ? null
                      : "Compared with today's budgets"
                  }
                  lines={lines}
                  unused={unused}
                  onOpen={(line) => {
                    const known = new Set(jars.map((j) => j.id));
                    showOnly({
                      label: line.name,
                      test: line.jar
                        ? (e) => e.jar_id === line.jar?.id
                        : (e) => !known.has(e.jar_id ?? ""),
                    });
                  }}
                />
                {changes.length > 0 && (
                  <ChangesCard
                    changes={changes}
                    note={
                      isCurrent
                        ? `Compared with the same days in ${monthName(before)}`
                        : `Compared with ${monthName(before)}`
                    }
                    canOpen={(name) =>
                      spends.some((e) => groupName(e, jarNames) === name)
                    }
                    onOpen={(name) =>
                      showOnly({
                        label: name,
                        test: (e) => groupName(e, jarNames) === name,
                      })
                    }
                  />
                )}
                {glance && (
                  <GlanceCard
                    glance={glance}
                    onOpenSpend={setOpenSpend}
                    onOpenDay={showDay}
                  />
                )}
                <PeopleCard
                  lines={getPersonLines(spends, members, profile.id)}
                  onOpen={(line) =>
                    showOnly({
                      label: line.name,
                      test: line.member
                        ? (e) => e.user_id === line.member?.id
                        : (e) => !memberIds.has(e.user_id),
                    })
                  }
                />
              </div>
            )}
            <div
              ref={listRef}
              className={`scroll-mt-20 md:scroll-mt-24 ${
                spends.length > 0 ? "lg:col-span-7" : "lg:col-span-12"
              }`}
            >
              <SpendList
                key={`${month} ${filter?.label ?? ""}`}
                title={`Spends in ${monthName(month)}`}
                spends={listed}
                filterLabel={filter?.label ?? null}
                onClearFilter={() => setFilter(null)}
                onOpen={setOpenSpend}
                members={members}
                jars={jars}
                myId={profile.id}
              />
            </div>
          </div>
        )}

        <SummaryShareModal
          open={shareOpen}
          onOpenChange={setShareOpen}
          household={household}
          monthLabel={isCurrent ? `${label} so far` : label}
          jars={jars}
          monthExpenses={spends}
          members={members}
          limits={limits}
        />
      </>
    );
  }
}
