import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

const API = "https://api.vercel.com/v1/query/web-analytics/visits/aggregate";
const GROUPS = {
  countries: "country",
  devices: "deviceType",
  systems: "osName",
  browsers: "browserName",
  sources: "referrerHostname",
} as const;

interface Row {
  timestamp?: string;
  visitors?: number;
  pageviews?: number;
  [name: string]: unknown;
}

/** The Web Analytics numbers of Vercel, also for people who are not logged in */
export async function GET(request: NextRequest) {
  const supabase = await createClient();
  const { data: isAdmin } = await supabase.rpc("is_admin");
  if (isAdmin !== true) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const token = process.env.VERCEL_ANALYTICS_TOKEN;
  const projectId = process.env.VERCEL_PROJECT_ID;
  if (!token || !projectId) return NextResponse.json({ state: "not-set-up" });

  const days = Math.min(
    Math.max(Number(request.nextUrl.searchParams.get("days")) || 30, 1),
    365
  );
  const until = new Date();
  const since = new Date(until.getTime() - (days - 1) * 86_400_000);
  const day = (date: Date) => date.toISOString().slice(0, 10);

  const load = async (by: string): Promise<Row[]> => {
    const url = new URL(API);
    url.searchParams.set("projectId", projectId);
    url.searchParams.set("by", by);
    url.searchParams.set("since", day(since));
    url.searchParams.set("until", day(until));
    url.searchParams.set("limit", "10");
    // A project of a team is only found together with its team
    const team = process.env.VERCEL_TEAM_ID;
    if (team) url.searchParams.set("teamId", team);
    const response = await fetch(url, {
      headers: { Authorization: `Bearer ${token}` },
      next: { revalidate: 600 },
    });
    if (!response.ok) throw new Error(`Vercel answered ${response.status}`);
    return ((await response.json()) as { data: Row[] }).data;
  };

  try {
    const [daily, ...groups] = await Promise.all([
      load("day"),
      ...Object.values(GROUPS).map(load),
    ]);
    const lists = Object.fromEntries(
      Object.entries(GROUPS).map(([name, key], i) => [
        name,
        groups[i].map((row) => ({
          name: String(row[key] ?? ""),
          visits: Number(row.visitors ?? 0),
        })),
      ])
    );
    return NextResponse.json({
      state: "ready",
      days: daily.map((row) => ({
        day: String(row.timestamp).slice(0, 10),
        visitors: Number(row.visitors ?? 0),
        views: Number(row.pageviews ?? 0),
      })),
      ...lists,
    });
  } catch (error) {
    console.error("admin visitors:", error);
    return NextResponse.json({ state: "failed" });
  }
}
