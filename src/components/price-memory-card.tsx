"use client";

import { useEffect, useMemo, useState } from "react";
import {
  BookOpen,
  ChevronDown,
  RefreshCw,
  Search,
  Sparkles,
  Tag,
  TrendingDown,
  TrendingUp,
  X,
} from "lucide-react";
import type { PriceBookEntry } from "@/types/database";
import {
  buildLocalPriceWhisper,
  buildLocalRateVerdict,
  groupPriceBookEntries,
} from "@/lib/price-memory-utils";
import { formatCurrency, formatShortDate } from "@/lib/utils";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

interface PriceMemoryCardProps {
  entries: PriceBookEntry[];
}

interface AiVerdictState {
  text: string;
  tone: "good" | "high" | "neutral";
  source: "gemini" | "openai" | "local-smart";
  loading: boolean;
}

export function PriceMemoryCard({ entries }: PriceMemoryCardProps) {
  const [expanded, setExpanded] = useState(false);
  const [query, setQuery] = useState("");
  const [selectedKey, setSelectedKey] = useState<string | null>(null);

  const summaries = useMemo(() => groupPriceBookEntries(entries), [entries]);
  const fallbackWhisper = useMemo(
    () => buildLocalPriceWhisper(summaries),
    [summaries]
  );

  const [aiWhisper, setAiWhisper] = useState<string | null>(null);
  const [whisperSource, setWhisperSource] = useState<
    "gemini" | "openai" | "local-smart"
  >("local-smart");
  const [loadingWhisper, setLoadingWhisper] = useState(false);
  const [verdictState, setVerdictState] = useState<AiVerdictState | null>(null);

  const filteredSummaries = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return summaries;
    return summaries.filter(
      (item) =>
        item.itemName.includes(q) ||
        item.unitLabel.toLowerCase().includes(q) ||
        (item.bestStore || "").toLowerCase().includes(q)
    );
  }, [summaries, query]);

  const selectedItem = useMemo(
    () => summaries.find((s) => s.key === selectedKey) || null,
    [summaries, selectedKey]
  );

  async function fetchAiWhisper(forceRefresh = false) {
    if (summaries.length === 0) return;

    const cacheKey = `spendli_price_whisper_${entries.length}`;
    if (!forceRefresh && typeof window !== "undefined") {
      try {
        const cached = window.sessionStorage.getItem(cacheKey);
        if (cached) {
          const parsed = JSON.parse(cached) as {
            whisper?: string;
            source?: "gemini" | "openai" | "local-smart";
          };
          if (parsed.whisper) {
            setAiWhisper(parsed.whisper);
            setWhisperSource(parsed.source || "local-smart");
            return;
          }
        }
      } catch {
        // ignore storage errors
      }
    }

    setLoadingWhisper(true);
    try {
      const res = await fetch("/api/price-memory-insight", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "whisper" }),
      });
      if (!res.ok) return;
      const data = (await res.json()) as {
        whisper?: string;
        source?: "gemini" | "openai" | "local-smart";
      };
      if (data.whisper) {
        setAiWhisper(data.whisper);
        setWhisperSource(data.source || "local-smart");
        if (typeof window !== "undefined") {
          try {
            window.sessionStorage.setItem(
              cacheKey,
              JSON.stringify({
                whisper: data.whisper,
                source: data.source || "local-smart",
              })
            );
          } catch {
            // ignore storage quota errors
          }
        }
      }
    } catch {
      // fall back silently to local deterministic whisper
    } finally {
      setLoadingWhisper(false);
    }
  }

  useEffect(() => {
    if (entries.length > 0) {
      void fetchAiWhisper(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entries.length]);

  async function runAiCheck(params: { itemKey?: string; question?: string }) {
    const local = buildLocalRateVerdict(
      summaries,
      params.question ||
        summaries.find((s) => s.key === params.itemKey)?.itemName ||
        ""
    );

    setVerdictState({
      text: local.verdict,
      tone: local.tone,
      source: "local-smart",
      loading: true,
    });

    try {
      const res = await fetch("/api/price-memory-insight", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "check",
          itemKey: params.itemKey,
          question: params.question,
        }),
      });
      if (!res.ok) {
        setVerdictState((prev) => (prev ? { ...prev, loading: false } : null));
        return;
      }
      const data = (await res.json()) as {
        verdict?: string;
        tone?: "good" | "high" | "neutral";
        matchedKey?: string | null;
        source?: "gemini" | "openai" | "local-smart";
      };
      if (data.matchedKey) {
        setSelectedKey(data.matchedKey);
      }
      setVerdictState({
        text: data.verdict || local.verdict,
        tone: data.tone || local.tone,
        source: data.source || "local-smart",
        loading: false,
      });
    } catch {
      setVerdictState((prev) => (prev ? { ...prev, loading: false } : null));
    }
  }

  function handleSelectQuickPill(key: string) {
    if (selectedKey === key) {
      setSelectedKey(null);
      setVerdictState(null);
      return;
    }
    setSelectedKey(key);
    void runAiCheck({ itemKey: key });
  }

  function handleAskSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!query.trim()) return;
    void runAiCheck({ question: query.trim() });
  }

  const displayWhisper = aiWhisper || fallbackWhisper;

  return (
    <Card className="bg-[#FFFFFF]">
      <CardContent className="space-y-2.5 p-3.5 sm:p-4">
        {/* Compact Header Row */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#9e0059]/10 text-[#9e0059]">
              <BookOpen className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h3 className="truncate text-sm font-semibold text-[#000000] sm:text-base">
                  Price Memory
                </h3>
                <span className="inline-flex items-center gap-0.5 rounded-full bg-[#390099]/10 px-1.5 py-0.5 text-[10px] font-semibold text-[#390099]">
                  <Sparkles className="h-2.5 w-2.5" />
                  AI
                </span>
              </div>
              <p className="truncate text-[11px] font-normal text-[#000000]/65">
                {summaries.length === 0
                  ? "Remembers your best local prices"
                  : `${summaries.length} staples tracked • Tap any item for AI check`}
              </p>
            </div>
          </div>

          {summaries.length > 0 && (
            <button
              type="button"
              onClick={() => setExpanded((prev) => !prev)}
              aria-expanded={expanded}
              className={`inline-flex h-8 shrink-0 items-center gap-1 rounded-full border px-2.5 text-[11px] font-medium transition-colors ${
                expanded
                  ? "border-[#9e0059] bg-[#9e0059] text-[#FFFFFF]"
                  : "border-[#DFE3E8] bg-[#F8F9FA] text-[#000000] hover:border-[#9e0059] hover:text-[#9e0059]"
              }`}
            >
              <Search className="h-3 w-3" />
              <span>{expanded ? "Hide" : `All (${summaries.length})`}</span>
              <ChevronDown
                className={`h-3 w-3 transition-transform ${
                  expanded ? "rotate-180" : ""
                }`}
              />
            </button>
          )}
        </div>

        {/* 1-Line AI Price Whisper Strip */}
        <div className="flex items-center justify-between gap-2 rounded-xl border border-[#390099]/20 bg-[#390099]/[0.04] px-3 py-2">
          <div className="flex min-w-0 items-start gap-2">
            <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#390099]" />
            <p className="line-clamp-2 text-xs font-normal leading-snug text-[#000000]">
              {displayWhisper}
            </p>
          </div>
          {summaries.length > 0 && (
            <button
              type="button"
              onClick={() => void fetchAiWhisper(true)}
              aria-label="Refresh AI price tip"
              title={
                whisperSource === "gemini" || whisperSource === "openai"
                  ? "Refresh AI price tip"
                  : "Ask AI for fresh price tip"
              }
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[#390099] hover:bg-[#390099]/10"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${loadingWhisper ? "animate-spin" : ""}`}
              />
            </button>
          )}
        </div>

        {/* Horizontal Quick-Rate Pill Rail (Minimal vertical space) */}
        {summaries.length > 0 && (
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
            {summaries.slice(0, 8).map((item) => {
              const isSelected = selectedKey === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => handleSelectQuickPill(item.key)}
                  className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-2.5 text-xs font-medium transition-colors ${
                    isSelected
                      ? "border-[#9e0059] bg-[#9e0059] text-[#FFFFFF] shadow-sm"
                      : "border-[#DFE3E8] bg-[#F8F9FA] text-[#000000] hover:border-[#9e0059]"
                  }`}
                >
                  <span className="capitalize">{item.itemName}</span>
                  <span
                    className={`text-[10px] font-normal ${
                      isSelected ? "text-[#FFFFFF]/85" : "text-[#000000]/60"
                    }`}
                  >
                    {item.unitLabel}
                  </span>
                  <span
                    className={`tabular-nums font-semibold ${
                      isSelected ? "text-[#FFFFFF]" : "text-[#9e0059]"
                    }`}
                  >
                    {formatCurrency(item.bestPrice)}
                  </span>
                  {item.trend === "deal" && (
                    <TrendingDown
                      className={`h-3 w-3 shrink-0 ${
                        isSelected ? "text-[#FFFFFF]" : "text-[#008000]"
                      }`}
                    />
                  )}
                  {item.trend === "spike" && (
                    <TrendingUp
                      className={`h-3 w-3 shrink-0 ${
                        isSelected ? "text-[#FFFFFF]" : "text-[#c00c0c]"
                      }`}
                    />
                  )}
                </button>
              );
            })}
          </div>
        )}

        {/* Focused 1-Box AI Verdict Card (Shown on pill tap or Ask AI) */}
        {(selectedItem || verdictState) && (
          <div
            className={`space-y-1.5 rounded-xl border p-2.5 ${
              verdictState?.tone === "good"
                ? "border-[#008000]/30 bg-[#008000]/[0.05]"
                : verdictState?.tone === "high"
                ? "border-[#c00c0c]/30 bg-[#c00c0c]/[0.05]"
                : "border-[#DFE3E8] bg-[#F8F9FA]"
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                {selectedItem && (
                  <p className="truncate text-xs font-semibold capitalize text-[#000000]">
                    {selectedItem.itemName}{" "}
                    <span className="font-normal text-[#000000]/65">
                      ({selectedItem.unitLabel})
                    </span>{" "}
                    <span className="ml-1 tabular-nums text-[#9e0059]">
                      Best {formatCurrency(selectedItem.bestPrice)}
                    </span>
                    {selectedItem.count > 1 && (
                      <span className="ml-1.5 text-[11px] font-normal text-[#000000]/65">
                        • Avg {formatCurrency(selectedItem.avgPrice)}
                      </span>
                    )}
                  </p>
                )}
                {verdictState && (
                  <p className="mt-0.5 text-xs font-normal leading-snug text-[#000000]">
                    <Sparkles className="mr-1 inline h-3 w-3 text-[#390099]" />
                    {verdictState.text}
                    {verdictState.loading ? " Checking..." : ""}
                  </p>
                )}
              </div>

              <button
                type="button"
                aria-label="Close price detail"
                onClick={() => {
                  setSelectedKey(null);
                  setVerdictState(null);
                }}
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[#000000]/55 hover:bg-[#FFFFFF] hover:text-[#000000]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            {selectedItem && (
              <p className="text-[11px] font-normal text-[#000000]/65">
                {selectedItem.bestStore
                  ? `Best at ${selectedItem.bestStore}`
                  : "Best saved rate"}{" "}
                • {formatShortDate(selectedItem.bestDate)}
                {selectedItem.count > 1
                  ? ` • ${selectedItem.count} logged buys`
                  : ""}
              </p>
            )}
          </div>
        )}

        {/* Expandable Search + Ask AI & Full Deduplicated List */}
        {expanded && summaries.length > 0 && (
          <div className="space-y-2 border-t border-[#DFE3E8] pt-2.5">
            <form onSubmit={handleAskSubmit} className="flex gap-1.5">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#000000]/45" />
                <Input
                  placeholder='Search or check rate (e.g. "Rice 350")...'
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  className="h-9 bg-[#F8F9FA] pl-8 text-xs"
                />
              </div>
              <button
                type="submit"
                disabled={!query.trim()}
                className="inline-flex h-9 shrink-0 items-center gap-1 rounded-xl bg-[#390099] px-3 text-xs font-medium text-[#FFFFFF] disabled:opacity-45"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Ask AI
              </button>
            </form>

            {filteredSummaries.length === 0 ? (
              <p className="py-2 text-center text-xs text-[#000000]/65">
                No saved item matches &ldquo;{query}&rdquo;. Tap Ask AI above to
                check or log it once!
              </p>
            ) : (
              <div className="grid max-h-56 grid-cols-1 gap-1.5 overflow-y-auto pr-0.5 sm:grid-cols-2">
                {filteredSummaries.map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => handleSelectQuickPill(item.key)}
                    className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left transition-colors ${
                      selectedKey === item.key
                        ? "border-[#9e0059] bg-[#9e0059]/[0.06]"
                        : "border-[#DFE3E8] bg-[#F8F9FA] hover:border-[#390099]/40"
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-medium capitalize text-[#000000]">
                        {item.itemName}{" "}
                        <span className="font-normal text-[#000000]/65">
                          ({item.unitLabel})
                        </span>
                      </p>
                      <p className="truncate text-[11px] font-normal text-[#000000]/65">
                        {item.bestStore
                          ? `Best at ${item.bestStore}`
                          : "Best saved rate"}{" "}
                        • {formatShortDate(item.bestDate)}
                      </p>
                    </div>
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#9e0059]/10 px-2 py-0.5 text-[11px] font-medium tabular-nums text-[#9e0059]">
                      <Tag className="h-2.5 w-2.5" />
                      {formatCurrency(item.bestPrice)}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
