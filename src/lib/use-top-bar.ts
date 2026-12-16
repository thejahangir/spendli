import { useEffect } from "react";

/** Near the top of the page the bar always stays */
const ALWAYS_ABOVE = 80;
/** How far to scroll one way before it changes, so a shaky finger does nothing */
const DOWN = 12;
const UP = 8;

/**
 * On phones the top bar slides away while scrolling down and comes back while
 * scrolling up. The look is in globals.css, under data-top-bar.
 */
export function useTopBarHiding() {
  useEffect(() => {
    const root = document.documentElement;
    let turnedAt = window.scrollY;
    let last = window.scrollY;

    const show = () => {
      delete root.dataset.topBar;
    };
    const onScroll = () => {
      // An iPhone lets the page bounce past both ends
      const end = root.scrollHeight - window.innerHeight;
      const y = Math.min(Math.max(window.scrollY, 0), Math.max(end, 0));
      const isHidden = root.dataset.topBar === "away";
      // The furthest point in the way it was going
      turnedAt = isHidden ? Math.max(turnedAt, y) : Math.min(turnedAt, y);

      if (y < ALWAYS_ABOVE) {
        show();
        turnedAt = y;
      } else if (!isHidden && y > last && y - turnedAt > DOWN) {
        root.dataset.topBar = "away";
        turnedAt = y;
      } else if (isHidden && y < last && turnedAt - y > UP) {
        show();
        turnedAt = y;
      }
      last = y;
    };
    // With a keyboard or a screen reader, the bar must be there when reached
    const onFocus = (event: FocusEvent) => {
      if ((event.target as Element | null)?.closest?.(".top-bar")) show();
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    document.addEventListener("focusin", onFocus);
    return () => {
      window.removeEventListener("scroll", onScroll);
      document.removeEventListener("focusin", onFocus);
      show();
    };
  }, []);
}
