"use client";

import { useCallback } from "react";
import {
  AlarmClock,
  BellRing,
  Download,
  ExternalLink,
  Eye,
  House,
  MousePointerClick,
  Timer,
  UserPlus,
  UserRoundCheck,
  Users,
} from "lucide-react";
import {
  BarList,
  ColumnChart,
  Loaded,
  Nothing,
  Panel,
  TableHead,
  Tile,
  cellClass,
  numberText,
  percent,
  useLoad,
} from "@/components/admin/parts";
import { buttonVariants } from "@/components/ui/button";
import {
  PAGE_NAMES,
  agoText,
  countryName,
  dateOf,
  getGrowth,
  getHealth,
  getOverview,
  getUsage,
  getVisitors,
  timeText,
  type NamedVisits,
} from "@/lib/admin";
import { formatShortDate } from "@/lib/utils";

interface PageProps {
  days: number;
}

const DEVICE_NAMES: Record<string, string> = {
  phone: "Phone",
  mobile: "Phone",
  tablet: "Tablet",
  computer: "Computer",
  desktop: "Computer",
};

const toBars = (
  list: NamedVisits[],
  name = (n: string) => n || "Not known"
) => {
  const all = list.reduce((sum, x) => sum + x.visits, 0);
  return list.map((x) => ({
    name: name(x.name),
    value: x.visits,
    text: `${numberText(x.visits)} (${percent(x.visits, all)})`,
  }));
};
const deviceName = (n: string) =>
  DEVICE_NAMES[n.toLowerCase()] ?? (n || "Not known");

export function OverviewPage({ days }: PageProps) {
  const from = useLoad(useCallback(() => getOverview(days), [days]));
  return (
    <Loaded from={from}>
      {(o) => {
        const change = o.new_users - o.new_before;
        return (
          <>
            <div className="grid grid-cols-3 gap-4">
              <Tile
                icon={Users}
                label="All users"
                value={numberText(o.users)}
                detail={
                  o.blocked ? `${numberText(o.blocked)} blocked` : undefined
                }
              />
              <Tile
                icon={House}
                label="Families"
                value={numberText(o.families)}
                detail={`${numberText(o.shared_families)} with two or more people`}
              />
              <Tile
                icon={UserPlus}
                label={`New users, ${days} days`}
                value={numberText(o.new_users)}
                detail={
                  change === 0
                    ? "Same as the days before"
                    : `${numberText(Math.abs(change))} ${
                        change > 0 ? "more" : "fewer"
                      } than the ${days} days before`
                }
              />
              <Tile
                icon={UserRoundCheck}
                label="Used it today"
                value={numberText(o.active_today)}
                detail={`${numberText(o.active_week)} this week, ${numberText(
                  o.active_month
                )} in 30 days`}
              />
              <Tile
                icon={Download}
                label="App installed"
                value={numberText(o.installed)}
                detail={`${percent(o.installed, o.users)} of all users`}
              />
              <Tile
                icon={BellRing}
                label="Alerts on"
                value={numberText(o.alerts)}
                detail={`${percent(o.alerts, o.users)} of all users`}
              />
            </div>
            <div className="grid gap-5 xl:grid-cols-2">
              <ColumnChart
                title="People using Spendli each day"
                detail={
                  o.counting_since
                    ? `Counted since ${dateOf(o.counting_since)}`
                    : "Counting starts when the first person opens the new version"
                }
                unit="people"
                columns={o.days.map((d) => ({
                  label: formatShortDate(d.day),
                  value: d.active,
                }))}
              />
              <ColumnChart
                title="New users each day"
                unit="new users"
                columns={o.days.map((d) => ({
                  label: formatShortDate(d.day),
                  value: d.new,
                }))}
              />
            </div>
          </>
        );
      }}
    </Loaded>
  );
}

const hourText = (hour: number) =>
  `${hour % 12 || 12} ${hour < 12 ? "am" : "pm"}`;

export function ScreenTimePage({ days }: PageProps) {
  const from = useLoad(useCallback(() => getUsage(days), [days]));
  return (
    <Loaded from={from}>
      {(u) => (
        <>
          <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
            <Tile icon={Timer} label="Total time" value={timeText(u.seconds)} />
            <Tile
              icon={AlarmClock}
              label="Time for each visit"
              value={timeText(u.visits ? u.seconds / u.visits : 0)}
              detail="On average"
            />
            <Tile
              icon={MousePointerClick}
              label="Visits"
              value={numberText(u.visits)}
              detail={`${percent(u.installed, u.visits)} from the installed app`}
            />
            <Tile
              icon={Users}
              label="Visits for each person"
              value={(u.visits / Math.max(u.people, 1)).toFixed(1)}
              detail={`${numberText(u.people)} people`}
            />
          </div>
          <div className="grid gap-5 xl:grid-cols-2">
            <ColumnChart
              title="Minutes used each day"
              detail="Everyone together"
              unit="minutes"
              columns={u.days.map((d) => ({
                label: formatShortDate(d.day),
                value: d.seconds / 60,
              }))}
            />
            <ColumnChart
              title="Busiest hours"
              detail="When people open Spendli, India time"
              unit="visits"
              columns={u.hours.map((h) => ({
                label: hourText(h.hour),
                value: h.visits,
              }))}
            />
          </div>
        </>
      )}
    </Loaded>
  );
}

export function FeaturesPage({ days }: PageProps) {
  const from = useLoad(useCallback(() => getUsage(days), [days]));
  return (
    <Loaded from={from}>
      {(u) => {
        const unused = Object.keys(PAGE_NAMES).filter(
          (page) => page !== "start" && !u.pages.some((p) => p.page === page)
        );
        return (
          <Panel
            title="Pages people open"
            detail="Only how often and how long. Never what is on the page."
          >
            {u.pages.length === 0 ? (
              <Nothing text="Nothing to show for these days yet." />
            ) : (
              <>
                <table className="w-full text-sm">
                  <TableHead
                    names={["Page", "People", "Times opened", "Time spent"]}
                  />
                  <tbody className="divide-y divide-[#E6EAF0]">
                    {u.pages.map((p) => (
                      <tr key={p.page}>
                        <td className={`${cellClass} font-medium`}>
                          {PAGE_NAMES[p.page] ?? p.page}
                        </td>
                        <td className={cellClass}>
                          <span className="flex items-center gap-3">
                            <span className="h-2 w-36 rounded-full bg-[#390099]/10">
                              <span
                                className="block h-full rounded-full bg-[#390099]"
                                style={{ width: percent(p.people, u.people) }}
                              />
                            </span>
                            <span className="tabular-nums">
                              {numberText(p.people)} (
                              {percent(p.people, u.people)})
                            </span>
                          </span>
                        </td>
                        <td className={`${cellClass} tabular-nums`}>
                          {numberText(p.opens)}
                        </td>
                        <td className={`${cellClass} tabular-nums`}>
                          {timeText(p.seconds)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {unused.length > 0 && (
                  <p className="mt-4 text-sm text-[#000000]/75">
                    Not opened by anyone:{" "}
                    {unused.map((p) => PAGE_NAMES[p]).join(", ")}
                  </p>
                )}
              </>
            )}
          </Panel>
        );
      }}
    </Loaded>
  );
}

const VERCEL_REPORT =
  "https://vercel.com/d?to=%2F%5Bteam%5D%2F%5Bproject%5D%2Fanalytics&title=Open+Analytics";

export function VisitorsPage({ days }: PageProps) {
  const web = useLoad(useCallback(() => getVisitors(days), [days]));
  const app = useLoad(useCallback(() => getUsage(days), [days]));
  const none = "Nothing to show for these days yet.";
  return (
    <div className="space-y-8">
      <section className="space-y-4">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-medium">
              Everyone who opens the website
            </h2>
            <p className="text-sm text-[#000000]/75">
              From Vercel Analytics, also people who are not logged in
            </p>
          </div>
          <a
            href={VERCEL_REPORT}
            target="_blank"
            rel="noopener noreferrer"
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            <ExternalLink />
            Full Vercel report
          </a>
        </div>
        <Loaded from={web}>
          {(v) =>
            v.state !== "ready" ? (
              <Panel
                title={
                  v.state === "failed"
                    ? "Vercel did not give the numbers"
                    : "Vercel is not connected yet"
                }
              >
                <p className="text-sm text-[#000000]">
                  {v.state === "failed"
                    ? "The key may be wrong or too old, or your Vercel plan may not allow it. The full report still opens with the button above."
                    : "Add VERCEL_ANALYTICS_TOKEN and VERCEL_TEAM_ID to the settings in Vercel, then put the app online again. Until then, use the button above."}
                </p>
              </Panel>
            ) : (
              <>
                <div className="grid gap-5 xl:grid-cols-2">
                  <ColumnChart
                    title="Visitors each day"
                    unit="visitors"
                    columns={v.days.map((d) => ({
                      label: formatShortDate(d.day),
                      value: d.visitors,
                    }))}
                  />
                  <ColumnChart
                    title="Page views each day"
                    unit="page views"
                    columns={v.days.map((d) => ({
                      label: formatShortDate(d.day),
                      value: d.views,
                    }))}
                  />
                </div>
                <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
                  <Panel title="Countries">
                    <BarList
                      empty={none}
                      bars={toBars(v.countries, (n) =>
                        n === "Others" ? n : countryName(n)
                      )}
                    />
                  </Panel>
                  <Panel title="Phone or computer">
                    <BarList
                      empty={none}
                      bars={toBars(v.devices, deviceName)}
                    />
                  </Panel>
                  <Panel title="Where they came from">
                    <BarList
                      empty={none}
                      bars={toBars(v.sources, (n) => n || "Opened directly")}
                    />
                  </Panel>
                  <Panel title="Browser">
                    <BarList empty={none} bars={toBars(v.browsers)} />
                  </Panel>
                  <Panel title="System">
                    <BarList empty={none} bars={toBars(v.systems)} />
                  </Panel>
                </div>
              </>
            )
          }
        </Loaded>
      </section>

      <section className="space-y-4">
        <div>
          <h2 className="text-lg font-medium">Visits of logged-in users</h2>
          <p className="text-sm text-[#000000]/75">Counted by Spendli itself</p>
        </div>
        <Loaded from={app}>
          {(u) => (
            <div className="grid gap-5 md:grid-cols-2">
              <Panel title="Countries">
                <BarList empty={none} bars={toBars(u.countries, countryName)} />
              </Panel>
              <Panel title="Phone or computer">
                <BarList empty={none} bars={toBars(u.devices, deviceName)} />
              </Panel>
              <Panel title="Browser">
                <BarList empty={none} bars={toBars(u.browsers)} />
              </Panel>
              <Panel title="System">
                <BarList empty={none} bars={toBars(u.systems)} />
              </Panel>
            </div>
          )}
        </Loaded>
      </section>
    </div>
  );
}

export function GrowthPage({ days }: PageProps) {
  const from = useLoad(useCallback(() => getGrowth(days), [days]));
  return (
    <Loaded from={from}>
      {(g) => {
        const steps = [
          { name: "Signed up", part: g.signed_up, all: g.signed_up },
          {
            name: "Joined or started a family",
            part: g.in_family,
            all: g.signed_up,
          },
          { name: "Added a first spend", part: g.has_spend, all: g.signed_up },
          {
            name: "Came back after 7 days",
            part: g.back_7,
            all: g.old_7,
            note: "Of those who signed up at least 7 days ago",
          },
          {
            name: "Came back after 30 days",
            part: g.back_30,
            all: g.old_30,
            note: "Of those who signed up at least 30 days ago",
          },
        ];
        return (
          <Panel
            title={`People who signed up in the last ${days} days`}
            detail="How far each of them got. Coming back is counted from the day this page went online."
          >
            {g.signed_up === 0 ? (
              <Nothing text="Nobody signed up in these days." />
            ) : (
              <ol className="space-y-6">
                {steps.map((s, i) => (
                  <li key={s.name}>
                    <div className="flex items-baseline justify-between gap-4">
                      <p className="text-sm font-medium">
                        {i + 1}. {s.name}
                      </p>
                      <p className="text-sm tabular-nums">
                        {s.all === 0
                          ? "Too early to say"
                          : `${numberText(s.part)} of ${numberText(
                              s.all
                            )} (${percent(s.part, s.all)})`}
                      </p>
                    </div>
                    {s.note && (
                      <p className="text-xs text-[#000000]/75">{s.note}</p>
                    )}
                    <div className="mt-2 h-3 rounded-full bg-[#390099]/10">
                      <div
                        className="h-full rounded-full bg-[#390099]"
                        style={{ width: percent(s.part, s.all) }}
                      />
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </Panel>
        );
      }}
    </Loaded>
  );
}

const HELPERS = [
  { what: "bill_photo", name: "Bill photos read" },
  { what: "list_photo", name: "Shopping lists read" },
  { what: "ask", name: "Questions to Ask Spendli" },
  { what: "alert", name: "Phone alerts sent" },
];

export function HealthPage({ days }: PageProps) {
  const from = useLoad(useCallback(() => getHealth(days), [days]));
  return (
    <Loaded from={from}>
      {(h) => (
        <>
          <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
            {HELPERS.map(({ what, name }) => {
              const good = h.counts[what] ?? 0;
              const bad = h.counts[`${what}_failed`] ?? 0;
              return (
                <Tile
                  key={what}
                  icon={what === "alert" ? BellRing : Eye}
                  label={name}
                  value={numberText(good)}
                  detail={
                    bad
                      ? `${numberText(bad)} did not work (${percent(bad, good + bad)})`
                      : "None failed"
                  }
                />
              );
            })}
          </div>
          <ColumnChart
            title="Errors people had"
            detail="Something broke on their screen"
            unit="errors"
            columns={h.days.map((d) => ({
              label: formatShortDate(d.day),
              value: d.errors,
            }))}
          />
          <Panel
            title="Latest errors"
            detail="For your developer. Names, numbers and emails are taken out."
          >
            {h.errors.length === 0 ? (
              <Nothing text="No errors in these days." />
            ) : (
              <table className="w-full text-sm">
                <TableHead
                  names={["What happened", "Page", "Times", "People", "Last"]}
                />
                <tbody className="divide-y divide-[#E6EAF0]">
                  {h.errors.map((e) => (
                    <tr key={`${e.page} ${e.message}`}>
                      <td className={`${cellClass} max-w-md break-words`}>
                        {e.message}
                      </td>
                      <td className={cellClass}>
                        {e.page ? (PAGE_NAMES[e.page] ?? e.page) : "Not known"}
                      </td>
                      <td className={`${cellClass} tabular-nums`}>{e.times}</td>
                      <td className={`${cellClass} tabular-nums`}>
                        {e.people}
                      </td>
                      <td className={`${cellClass} whitespace-nowrap`}>
                        {agoText(e.last_at)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Panel>
        </>
      )}
    </Loaded>
  );
}
