import { Megaphone, X } from "lucide-react";
import { Collapse } from "@/components/ui/collapse";

/** A message from Spendli to everyone, in the colours of Spendli */
export function AnnouncementBanner({
  message,
  onClose,
}: {
  message: { title: string; body: string } | null;
  onClose: () => void;
}) {
  return (
    <Collapse open={message !== null}>
      {message && (
        <div className="px-4 pt-4 sm:px-6 lg:px-8 xl:px-10">
          <div
            role="status"
            className="flex items-start gap-3 rounded-2xl bg-[radial-gradient(circle_at_100%_0%,#ff0054_0%,transparent_38%),linear-gradient(105deg,#390099_0%,#9e0059_85%)] py-3 pl-3 pr-1 text-[#FFFFFF] shadow-[0_8px_20px_-8px_rgba(158,0,89,0.55)]"
          >
            <span
              aria-hidden
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/20"
            >
              <Megaphone className="h-5 w-5" />
            </span>
            <div className="min-w-0 flex-1 self-center break-words">
              <p className="font-medium leading-snug">{message.title}</p>
              <p className="mt-0.5 whitespace-pre-line text-sm leading-snug">
                {message.body}
              </p>
            </div>
            <button
              type="button"
              aria-label="Close this message"
              onClick={onClose}
              className="-my-1 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              <X aria-hidden className="h-5 w-5" />
            </button>
          </div>
        </div>
      )}
    </Collapse>
  );
}
