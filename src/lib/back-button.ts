import { useEffect, useRef } from "react";
import type { AppTabId } from "@/components/tabs/home-tab";

/**
 * Makes the Back button of the phone undo one thing at a time: close what is
 * open on top, then go to the page before, and only then leave Spendli.
 *
 * The browser keeps one step for each thing that can be undone. The steps carry
 * their own number, so it is always known how far back somebody went.
 */
const STEP = "spendliStep";
/** Long enough to close a menu and open the page that was tapped in it */
const SETTLE = 350;

const layers: Array<() => void> = [];
let pagesBelow = 0;
let settling: ReturnType<typeof setTimeout> | undefined;

/** Boxes that close with Escape. They are always on top of the rest. */
const openDialogs = () =>
  document.querySelectorAll('[role="dialog"][data-state="open"]').length;

const wanted = () => pagesBelow + layers.length + openDialogs();
const current = () => Number(window.history.state?.[STEP] ?? 0);

/** Adds steps right away. Steps too many are taken away a moment later. */
function sync() {
  clearTimeout(settling);
  const want = wanted();
  for (let step = current() + 1; step <= want; step++) {
    window.history.pushState({ [STEP]: step }, "");
  }
  if (current() > want) {
    settling = setTimeout(() => {
      const extra = current() - wanted();
      if (extra > 0) window.history.go(-extra);
    }, SETTLE);
  }
}

/** Something that covers the page and is not a normal dialog, like the menu */
export function useBackLayer(open: boolean, close: () => void) {
  const closeRef = useRef(close);
  useEffect(() => {
    closeRef.current = close;
  }, [close]);

  useEffect(() => {
    if (!open) return;
    const layer = () => closeRef.current();
    layers.push(layer);
    sync();
    return () => {
      layers.splice(layers.indexOf(layer), 1);
      sync();
    };
  }, [open]);
}

/** Once for the whole app */
export function useBackButton(page: AppTabId, goTo: (page: AppTabId) => void) {
  const pages = useRef<AppTabId[]>(["home"]);
  const goToRef = useRef(goTo);
  useEffect(() => {
    goToRef.current = goTo;
  }, [goTo]);

  useEffect(() => {
    const was = pages.current;
    const index = was.indexOf(page);
    // Home is where every way back ends, and no page is there twice
    pages.current = index >= 0 ? was.slice(0, index + 1) : [...was, page];
    pagesBelow = pages.current.length - 1;
    sync();
  }, [page]);

  useEffect(() => {
    // Every page starts at its top, also on the way back
    window.history.scrollRestoration = "manual";

    const onBack = () => {
      if (current() < wanted()) {
        if (openDialogs()) {
          document.dispatchEvent(
            new KeyboardEvent("keydown", { key: "Escape", cancelable: true })
          );
        } else if (layers.length) {
          layers[layers.length - 1]();
        } else {
          goToRef.current(pages.current[pages.current.length - 2] ?? "home");
        }
      }
      // A box that is still saving stays open, and needs its step again
      clearTimeout(settling);
      settling = setTimeout(sync, SETTLE);
    };
    window.addEventListener("popstate", onBack);

    // Dialogs are added to, and taken from, the end of the page
    const watcher = new MutationObserver(sync);
    watcher.observe(document.body, { childList: true });
    sync();
    return () => {
      window.removeEventListener("popstate", onBack);
      watcher.disconnect();
      clearTimeout(settling);
    };
  }, []);
}
