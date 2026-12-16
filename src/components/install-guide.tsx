"use client";

import {
  CircleCheck,
  EllipsisVertical,
  Share,
  Smartphone,
  SquarePlus,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

const IPHONE_STEPS = [
  {
    Icon: Share,
    text: "Tap the Share button. If you do not see it, tap the three dots first.",
  },
  { Icon: SquarePlus, text: "Scroll down and tap Add to Home Screen." },
  { Icon: CircleCheck, text: "Tap Add. Spendli is now on your home screen." },
];

const OTHER_STEPS = [
  {
    Icon: EllipsisVertical,
    text: "Tap the menu of your browser. In Chrome it is the three dots at the top.",
  },
  { Icon: SquarePlus, text: "Tap Add to Home screen or Install." },
  {
    Icon: CircleCheck,
    text: "Tap Install. Spendli is now on your home screen.",
  },
];

/** What to tap, for browsers where Spendli cannot open the install question */
export function InstallSteps({ isIos }: { isIos: boolean }) {
  return (
    <ol className="space-y-3 text-sm text-[#000000]">
      {(isIos ? IPHONE_STEPS : OTHER_STEPS).map(({ Icon, text }, index) => (
        <li key={text} className="flex items-center gap-3">
          <span
            aria-hidden
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#390099]/10 text-[#390099]"
          >
            <Icon className="h-5 w-5" />
          </span>
          <span>
            {index + 1}. {text}
          </span>
        </li>
      ))}
    </ol>
  );
}

interface InstallGuideProps {
  isIos: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function InstallGuide({ isIos, open, onOpenChange }: InstallGuideProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Smartphone className="h-5 w-5 shrink-0 text-[#390099]" />
            {isIos ? "Install on iPhone or iPad" : "Install Spendli"}
          </DialogTitle>
        </DialogHeader>
        <div className="mt-4">
          <InstallSteps isIos={isIos} />
        </div>
        {!isIos && (
          <p className="mt-4 text-sm text-[#000000]/75">
            Already installed? Open Spendli from your home screen.
          </p>
        )}
      </DialogContent>
    </Dialog>
  );
}
