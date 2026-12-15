"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Check,
  Copy,
  FileSpreadsheet,
  Image as ImageIcon,
  MessageCircle,
} from "lucide-react";
import { ErrorNote } from "@/components/budgets/parts";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import {
  buildShareText,
  currentMonth,
  getBudgetLines,
  getLimits,
  getPersonLines,
  sumOf,
  type MonthLimits,
  type ShareData,
} from "@/lib/past-months";
import { drawSummary, saveSheet, sharePicture } from "@/lib/share-picture";
import { buildWhatsAppUrl } from "@/lib/utils";
import type { BudgetJar, Expense, Household, Profile } from "@/types/database";

interface SummaryShareModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  household: Household;
  monthLabel: string;
  jars: BudgetJar[];
  monthExpenses: Expense[];
  members: Profile[];
  /** The budgets of that month. Without it, the budgets of today. */
  limits?: MonthLimits;
}

export function SummaryShareModal(props: SummaryShareModalProps) {
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent aria-describedby={undefined}>
        <ShareContent {...props} />
      </DialogContent>
    </Dialog>
  );
}

function ShareContent({
  household,
  monthLabel,
  jars,
  monthExpenses,
  members,
  limits,
}: SummaryShareModalProps) {
  const [withPeople, setWithPeople] = useState(true);
  const [note, setNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [picture, setPicture] = useState<string | null>(null);

  const data = useMemo<ShareData>(() => {
    const spends = monthExpenses.filter((e) => !e.is_private);
    const used = limits ?? getLimits(currentMonth(), household, jars, []);
    return {
      homeName: household.name,
      title: monthLabel,
      total: sumOf(spends),
      // A picture cannot explain that today's budget stands in for the old one
      limit: used.remembered ? used.family : 0,
      budgets: getBudgetLines(spends, jars, used).lines.map((line) => ({
        ...line,
        limit: used.remembered ? line.limit : 0,
      })),
      people: withPeople ? getPersonLines(spends, members) : null,
    };
  }, [household, jars, limits, members, monthExpenses, monthLabel, withPeople]);

  useEffect(() => {
    try {
      setPicture(drawSummary(data).toDataURL("image/png"));
    } catch {
      setPicture(null);
    }
  }, [data]);

  const fileName = `Spendli ${monthLabel}`;

  async function run(work: () => Promise<string | null>) {
    setError(null);
    setNote(null);
    try {
      setNote(await work());
    } catch {
      setError("That did not work. Please try another way to share.");
    }
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>Share {monthLabel}</DialogTitle>
        <p className="text-sm text-[#000000]/75">
          Private spends are never shared.
        </p>
      </DialogHeader>

      <label
        htmlFor="share-people"
        className="mt-3 flex min-h-[48px] items-center justify-between gap-3 text-sm font-medium text-[#000000]"
      >
        Show who spent how much
        <Switch
          id="share-people"
          checked={withPeople}
          onCheckedChange={setWithPeople}
        />
      </label>

      {picture && (
        <div
          tabIndex={0}
          className="mt-2 max-h-[36vh] overflow-y-auto rounded-xl border border-[#DFE3E8]"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={picture}
            alt={`Summary of ${monthLabel}`}
            className="w-full"
          />
        </div>
      )}

      <div className="mt-4 space-y-3">
        <Button
          type="button"
          size="lg"
          className="w-full"
          onClick={() =>
            run(async () =>
              (await sharePicture(data, `${fileName}.png`)) === "saved"
                ? "The picture is saved in your downloads."
                : null
            )
          }
        >
          <ImageIcon className="h-5 w-5" />
          Share this Picture
        </Button>
        <div className="grid grid-cols-2 gap-3">
          <Button
            type="button"
            variant="outline"
            className="px-2 text-sm sm:text-sm"
            onClick={() =>
              window.open(
                buildWhatsAppUrl(buildShareText(data)),
                "_blank",
                "noopener,noreferrer"
              )
            }
          >
            <MessageCircle className="h-4 w-4 shrink-0 text-[#390099]" />
            WhatsApp text
          </Button>
          <Button
            type="button"
            variant="outline"
            className="px-2 text-sm sm:text-sm"
            onClick={() =>
              run(async () => {
                await navigator.clipboard.writeText(buildShareText(data));
                return "Text copied.";
              })
            }
          >
            <Copy className="h-4 w-4 shrink-0 text-[#390099]" />
            Copy text
          </Button>
        </div>
        <button
          type="button"
          onClick={() =>
            run(async () => {
              saveSheet(fileName, monthExpenses, jars, members);
              return "The Excel file is saved in your downloads. It shows every shared spend and who added it.";
            })
          }
          className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 text-sm font-medium text-[#390099]"
        >
          <FileSpreadsheet className="h-4 w-4" />
          Download all spends for Excel
        </button>
        <div aria-live="polite">
          {note && (
            <p className="flex items-start gap-2 text-sm text-[#000000]">
              <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#008000]" />
              {note}
            </p>
          )}
        </div>
        <ErrorNote text={error} />
      </div>
    </>
  );
}
