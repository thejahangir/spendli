"use client";

import { useEffect, useState, type ReactNode } from "react";
import {
  AlertTriangle,
  BellRing,
  ChevronDown,
  ChevronRight,
  CircleCheck,
  X,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Collapse, SmoothList } from "@/components/ui/collapse";

const NOTHING_FOR_MS = 6000;
// Once read, it does not come back on every visit to Home. Only when there was
// something to do in between, or the app is opened again.
let nothingSeen = false;

interface NeedsAttentionCardProps {
  /** Most important first. Only the first one shows until the rest is asked for. */
  items: Array<{ key: string; node: ReactNode }>;
  /** Says so for a moment when there is nothing to do */
  showNothing: boolean;
}

/** One thing to do now, so nobody has to look around the page for it */
export function NeedsAttentionCard({
  items,
  showNothing,
}: NeedsAttentionCardProps) {
  const [showAll, setShowAll] = useState(false);
  const [nothingOpen, setNothingOpen] = useState(() => !nothingSeen);
  const more = items.length - 1;
  const hasItems = items.length > 0;

  useEffect(() => {
    if (hasItems) {
      nothingSeen = false;
      setNothingOpen(true);
      return;
    }
    if (!showNothing) return;
    const timer = setTimeout(() => {
      nothingSeen = true;
      setNothingOpen(false);
    }, NOTHING_FOR_MS);
    return () => clearTimeout(timer);
  }, [hasItems, showNothing]);

  if (!hasItems) {
    return (
      <Collapse open={showNothing && nothingOpen}>
        <p className="mt-3 md:mt-6 flex min-h-[44px] items-center gap-2.5 rounded-2xl border border-[#008000]/25 bg-[#008000]/5 px-4 text-sm font-medium text-[#000000]">
          <CircleCheck className="h-5 w-5 shrink-0 text-[#008000]" />
          Nothing to do today
        </p>
      </Collapse>
    );
  }

  return (
    <Card className="mt-3 md:mt-6">
      <CardHeader className="space-y-0 px-4 pb-2.5 pt-3.5 sm:px-5 sm:pb-3 sm:pt-4">
        <CardTitle className="flex items-center gap-2 text-base">
          <BellRing className="h-5 w-5 text-[#390099]" />
          To Do Now
        </CardTitle>
      </CardHeader>
      <CardContent
        className={`px-4 pt-0 sm:px-5 ${more > 0 ? "pb-1 sm:pb-1" : "pb-4 sm:pb-5"}`}
      >
        <SmoothList all={showAll} className="space-y-2.5">
          {(all) =>
            (all ? items : items.slice(0, 1)).map((item) => (
              <div key={item.key}>{item.node}</div>
            ))
          }
        </SmoothList>
        {more > 0 && (
          <button
            type="button"
            aria-expanded={showAll}
            onClick={() => setShowAll((prev) => !prev)}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-1 rounded-xl text-sm font-medium text-[#390099]"
          >
            {showAll ? "Show less" : `${more} more to do`}
            <ChevronDown
              className={`h-4 w-4 transition-transform ${showAll ? "rotate-180" : ""}`}
            />
          </button>
        )}
      </CardContent>
    </Card>
  );
}

/** A red one that can be closed for today */
export function WarningNote({
  text,
  onOpen,
  onClose,
}: {
  text: string;
  onOpen: () => void;
  onClose: () => void;
}) {
  return (
    <div className="flex items-center rounded-2xl border border-[#ff0054]/30 bg-[#ff0054]/10 text-[#ff0054]">
      <button
        type="button"
        onClick={onOpen}
        className="flex min-h-[52px] min-w-0 flex-1 items-center gap-2.5 rounded-l-2xl py-2 pl-3.5 pr-1 text-left text-sm font-medium"
      >
        <AlertTriangle className="h-5 w-5 shrink-0" />
        <span className="min-w-0 flex-1 break-words">{text}</span>
        <ChevronRight aria-hidden className="h-4 w-4 shrink-0" />
      </button>
      <button
        type="button"
        aria-label={`Close: ${text}`}
        onClick={onClose}
        className="flex h-12 w-11 shrink-0 items-center justify-center rounded-r-2xl"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}
