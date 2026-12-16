"use client";

import { cn } from "@/lib/utils";

export function SkeletonCard({
  className,
  lines = 3,
}: {
  className?: string;
  lines?: number;
}) {
  return (
    <div
      className={cn(
        "animate-pulse rounded-[22px] border border-[#E6EAF0] bg-[#FFFFFF] tint-purple p-5 shadow-sm",
        className
      )}
    >
      <div className="flex items-center justify-between gap-3">
        <div className="h-4 w-32 rounded-lg bg-[#E5E7EB]/80" />
        <div className="h-9 w-9 rounded-xl bg-[#E5E7EB]/80" />
      </div>
      <div className="mt-4 space-y-2.5">
        {Array.from({ length: lines }).map((_, idx) => (
          <div
            key={idx}
            className={cn(
              "h-3.5 rounded-lg bg-[#E5E7EB]/70",
              idx === 0 ? "w-2/3" : idx === lines - 1 ? "w-1/2" : "w-5/6"
            )}
          />
        ))}
      </div>
    </div>
  );
}

export function DashboardSkeleton() {
  return (
    <div className="flex min-h-screen w-full bg-[#F4F6F8] text-[#000000]">
      {/* Desktop Sidebar Skeleton */}
      <aside className="hidden md:flex md:w-[260px] md:shrink-0 md:flex-col md:border-r md:border-dashed md:border-[#919EAB]/30 md:bg-[#FFFFFF] md:p-5">
        <div className="h-9 w-36 animate-pulse rounded-xl bg-[#E5E7EB]/80" />
        <div className="mt-2 h-3 w-24 animate-pulse rounded-lg bg-[#E5E7EB]/60" />
        <div className="mt-8 space-y-2.5">
          {Array.from({ length: 8 }).map((_, i) => (
            <div
              key={i}
              className="flex h-11 animate-pulse items-center gap-3 rounded-2xl bg-[#F4F6F8] px-3"
            >
              <div className="h-7 w-7 rounded-xl bg-[#E5E7EB]/80" />
              <div className="h-3.5 w-28 rounded-lg bg-[#E5E7EB]/70" />
            </div>
          ))}
        </div>
      </aside>

      {/* Main Content Area Skeleton */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="border-b border-dashed border-[#919EAB]/25 bg-[#F4F6F8]/90 px-4 py-3 sm:px-6 lg:px-8 xl:px-10">
          <div className="flex items-center justify-between">
            <div className="h-7 w-32 animate-pulse rounded-xl bg-[#E5E7EB]/80" />
            <div className="flex items-center gap-2">
              <div className="h-10 w-10 animate-pulse rounded-full bg-[#E5E7EB]/80" />
              <div className="h-10 w-10 animate-pulse rounded-full bg-[#E5E7EB]/80" />
            </div>
          </div>
        </header>

        <main className="flex w-full flex-1 flex-col gap-5 px-4 pb-24 pt-4 sm:px-6 lg:px-8 xl:px-10">
          {/* Brief Strip Skeleton */}
          <div className="h-14 animate-pulse rounded-2xl border border-[#DFE3E8] bg-[#FFFFFF] tint-purple" />

          {/* Hero Row Skeleton */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
            <div className="h-44 animate-pulse rounded-[24px] bg-[#1e96fc]/20 md:col-span-8" />
            <div className="grid grid-cols-2 gap-3 md:col-span-4 md:flex md:flex-col md:justify-center md:rounded-[22px] md:border md:border-[#E6EAF0] md:bg-[#FFFFFF] md:tint-purple md:p-5">
              <div className="h-12 animate-pulse rounded-xl bg-[#E5E7EB]/80" />
              <div className="h-12 animate-pulse rounded-xl bg-[#E5E7EB]/80" />
            </div>
          </div>

          {/* 4 KPI Cards Skeleton */}
          <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <SkeletonCard key={i} lines={2} />
            ))}
          </div>

          {/* Recent Spends + Top Budgets Skeleton */}
          <div className="grid grid-cols-1 gap-6 md:grid-cols-12">
            <SkeletonCard className="md:col-span-8" lines={5} />
            <SkeletonCard className="md:col-span-4" lines={5} />
          </div>
        </main>
      </div>
    </div>
  );
}
