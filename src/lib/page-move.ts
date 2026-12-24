import { flushSync } from "react-dom";
import type { AppTabId } from "@/components/tabs/home-tab";

/** Left to right, as in the bottom bar, and top to bottom, as in the menu */
const ORDER: AppTabId[] = [
  "home",
  "add",
  "jars",
  "vendors",
  "udhaar",
  "shopping",
  "market",
  "reports",
  "family",
  "forecast",
  "about",
  "profile",
];

const DISTANCE = 24;
const DURATION = 220;
const FRAMES = 40;

let running: Animation[] = [];

/**
 * A slide that only stops on whole screen dots, as anything in between makes
 * words look blurred.
 */
function slideFrom(distance: number): Keyframe[] {
  // Computers draw letters a little softer on anything moved with transform.
  // Phones do not, and transform is the smoothest there.
  const isWide = window.matchMedia("(min-width: 768px)").matches;
  const dots = window.devicePixelRatio || 1;
  return Array.from({ length: FRAMES + 1 }, (_, i) => {
    const at = Math.round(distance * (1 - i / FRAMES) ** 3 * dots) / dots;
    return {
      ...(isWide ? { left: `${at}px` } : { transform: `translateX(${at}px)` }),
      easing: "steps(1, end)",
    };
  });
}

/** The coloured spot in the bottom bar */
const findPill = () => document.querySelector<HTMLElement>(".page-pill");

/**
 * Changes the page with a short slide. The real page moves and is never
 * see-through. The browser's own page change (startViewTransition) moves a
 * picture of the page instead, which looks blurred at first.
 */
export function movePage(from: AppTabId, to: AppTabId, change: () => void) {
  running.forEach((motion) => motion.cancel());
  running = [];
  if (
    from === to ||
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  ) {
    change();
    return;
  }

  const pillBefore = findPill()?.getBoundingClientRect();
  flushSync(change);
  window.scrollTo({ top: 0, left: 0, behavior: "instant" });

  // Something open on top should not see the page move behind it
  if (document.querySelector('[role="dialog"]')) return;

  const page = document.querySelector<HTMLElement>("main.page-main");
  if (!page?.animate) return;
  const root = document.documentElement;
  const isForward = ORDER.indexOf(to) > ORDER.indexOf(from);
  root.dataset.pageMove = "";
  const slide = page.animate(slideFrom(isForward ? DISTANCE : -DISTANCE), {
    duration: DURATION,
  });
  running.push(slide);
  const done = () => {
    if (running.includes(slide) || !running.length)
      delete root.dataset.pageMove;
  };
  slide.finished.then(done, done);

  // The coloured spot glides to the button that was tapped
  const pill = findPill();
  const pillNow = pill?.getBoundingClientRect();
  if (pill && pillBefore?.width && pillNow?.width) {
    running.push(
      pill.animate(
        [
          { transform: `translateX(${pillBefore.left - pillNow.left}px)` },
          { transform: "none" },
        ],
        { duration: DURATION, easing: "cubic-bezier(0.2, 0, 0, 1)" }
      )
    );
  }
}
