import { flushSync } from "react-dom";
import type { AppTabId } from "@/components/tabs/home-tab";

/** Left to right, as in the bottom bar, and top to bottom, as in the menu */
const ORDER: AppTabId[] = [
  "home",
  "add",
  "jars",
  "vendors",
  "shopping",
  "market",
  "reports",
  "family",
  "forecast",
  "about",
  "profile",
];

let latest = 0;

const CONTROLS = "button, a, input, textarea, select, label, [role='button']";

/** Presses what is at this place, once the slide is out of the way */
function pressAt(x: number, y: number, tries = 5) {
  const under = document.elementFromPoint(x, y);
  if ((!under || under === document.documentElement) && tries > 0) {
    requestAnimationFrame(() => pressAt(x, y, tries - 1));
    return;
  }
  const control = under?.closest<HTMLElement>(CONTROLS);
  control?.focus();
  control?.click();
}

/**
 * While the page slides, the browser gives every tap to the page as a whole.
 * So a tap ends the slide, and is then passed on to the button under it.
 */
function keepTaps(move: ViewTransition) {
  const onClick = (event: MouseEvent) => {
    // The browser already found the right one
    if (event.target instanceof Element && event.target.closest(CONTROLS)) {
      return;
    }
    event.stopPropagation();
    pressAt(event.clientX, event.clientY);
  };
  const onDown = () => {
    move.skipTransition();
    const stop = () => {
      window.removeEventListener("click", onClick, true);
      window.removeEventListener("pointercancel", stop);
    };
    window.addEventListener("click", onClick, { capture: true, once: true });
    window.addEventListener("pointercancel", stop);
  };
  window.addEventListener("pointerdown", onDown, { once: true });
  return () => window.removeEventListener("pointerdown", onDown);
}

/**
 * Changes the page with a short slide. The look of it is in globals.css, under
 * "Moving between pages". Older browsers change the page at once, as before.
 */
export function movePage(from: AppTabId, to: AppTabId, change: () => void) {
  if (
    from === to ||
    !document.startViewTransition ||
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  ) {
    change();
    return;
  }

  const root = document.documentElement;
  // Something open on top should not slide along with the page
  const covered = document.querySelector('[role="dialog"]');
  root.dataset.pageMove = covered
    ? "fade"
    : ORDER.indexOf(to) > ORDER.indexOf(from)
      ? "forward"
      : "back";

  const turn = ++latest;
  const move = document.startViewTransition(() => {
    flushSync(change);
    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
  });
  // A second tap ends the first slide early. That is fine.
  move.ready.catch(() => {});
  const stopKeeping = keepTaps(move);
  const done = () => {
    stopKeeping();
    if (turn === latest) delete root.dataset.pageMove;
  };
  move.finished.then(done, done);
}
