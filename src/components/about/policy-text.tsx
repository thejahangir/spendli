"use client";

import { useRef } from "react";
import { Check } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  CREDITS,
  POLICY_DATE,
  PRIVACY,
  PRIVACY_BRIEF,
  TERMS,
  TERMS_BRIEF,
  type TextPart,
} from "@/lib/about";

export type Policy = "privacy" | "terms" | "credits";

export const POLICIES: Record<
  Policy,
  { title: string; parts: TextPart[]; brief?: string[] }
> = {
  privacy: { title: "Privacy Policy", parts: PRIVACY, brief: PRIVACY_BRIEF },
  terms: { title: "Terms of Use", parts: TERMS, brief: TERMS_BRIEF },
  credits: { title: "Thanks and credits", parts: CREDITS },
};

/** Also used while creating an account */
export function PolicyDialog({
  policy,
  onClose,
}: {
  policy: Policy;
  onClose: () => void;
}) {
  const { title, parts, brief } = POLICIES[policy];
  const headings = useRef<Record<string, HTMLHeadingElement | null>>({});

  function jumpTo(part: string) {
    const heading = headings.current[part];
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    heading?.scrollIntoView({ behavior: calm ? "auto" : "smooth" });
    heading?.focus({ preventScroll: true });
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        aria-describedby={undefined}
        className="flex flex-col overflow-hidden p-0"
      >
        <DialogHeader className="border-b border-dashed border-[#DFE3E8] py-4 pl-6 pr-16 dark:!border-white/15">
          <DialogTitle>{title}</DialogTitle>
          {brief && (
            <p className="text-xs text-[#000000]/75">
              Last changed: {POLICY_DATE}
            </p>
          )}
        </DialogHeader>

        <div
          tabIndex={0}
          role="region"
          aria-label={title}
          className="min-h-0 space-y-5 overflow-y-auto px-6 py-5 focus:outline-none"
        >
          {brief && (
            <>
              <section className="rounded-2xl bg-[#390099]/10 p-4">
                <h3 className="text-sm font-medium text-[#390099]">In brief</h3>
                <ul className="mt-2 space-y-2 text-sm text-[#000000]">
                  {brief.map((line) => (
                    <li key={line} className="flex gap-2">
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#390099]" />
                      {line}
                    </li>
                  ))}
                </ul>
              </section>

              <nav aria-label={`Parts of the ${title}`}>
                <p className="text-xs text-[#000000]/75">Go to</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {parts.map((part) => (
                    <button
                      key={part.title}
                      type="button"
                      onClick={() => jumpTo(part.title)}
                      className="min-h-[36px] rounded-full border border-[#DFE3E8] px-3 text-xs font-medium text-[#390099] hover:bg-[#390099]/10"
                    >
                      {part.title}
                    </button>
                  ))}
                </div>
              </nav>
            </>
          )}

          {parts.map((part) => (
            <section key={part.title} className="space-y-1">
              <h3
                ref={(node) => {
                  headings.current[part.title] = node;
                }}
                tabIndex={-1}
                className="scroll-mt-4 text-sm font-medium text-[#000000] focus:outline-none"
              >
                {part.title}
              </h3>
              {part.text.map((line) => (
                <p
                  key={line}
                  className="text-sm leading-relaxed text-[#000000]/75"
                >
                  {line}
                </p>
              ))}
            </section>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
