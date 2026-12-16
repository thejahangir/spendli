"use client";

import { Smartphone } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface InstallGuideProps {
  isIos: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** For phones and browsers where Spendli cannot open the install question */
export function InstallGuide({ isIos, open, onOpenChange }: InstallGuideProps) {
  const steps = isIos
    ? [
        "Open Spendli in Safari and tap the Share button.",
        "Scroll down and tap Add to Home Screen.",
        "Tap Add. Spendli now opens like any other app.",
      ]
    : [
        "Open Spendli in Chrome and tap the menu with three dots.",
        "Tap Add to Home screen or Install.",
        "Tap Install. Spendli now opens like any other app.",
      ];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Smartphone className="h-5 w-5 shrink-0 text-[#390099]" />
            {isIos ? "Install on iPhone or iPad" : "Install Spendli"}
          </DialogTitle>
        </DialogHeader>
        <ol className="mt-3 list-decimal space-y-2.5 pl-5 text-sm text-[#000000]">
          {steps.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
        {!isIos && (
          <p className="mt-3 text-sm text-[#000000]/75">
            Already installed? Open Spendli from your home screen.
          </p>
        )}
      </DialogContent>
    </Dialog>
  );
}
