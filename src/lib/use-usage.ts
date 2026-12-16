import { useEffect, useRef } from "react";
import { createRecordId } from "@/lib/add-spend-helpers";
import { createClient } from "@/lib/supabase/client";

const TICK = 5;
const SEND_EVERY = 60;
/** Without a touch for this long, nobody is looking any more */
const IDLE_AFTER = 120_000;
/** Coming back later than this is a new visit */
const NEW_VISIT_AFTER = 30 * 60_000;

/** What Spendli is used on, in the words of the admin pages */
function readPhone() {
  const ua = navigator.userAgent;
  const isIpad =
    /iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  const isAndroid = /Android/.test(ua);
  return {
    device:
      isIpad || (isAndroid && !/Mobile/.test(ua))
        ? "tablet"
        : /iPhone|Mobile/.test(ua)
          ? "phone"
          : "computer",
    system: isAndroid
      ? "Android"
      : isIpad || /iPhone/.test(ua)
        ? "iPhone / iPad"
        : /Windows/.test(ua)
          ? "Windows"
          : /Mac/.test(ua)
            ? "Mac"
            : "Other",
    browser: /Edg/.test(ua)
      ? "Edge"
      : /SamsungBrowser/.test(ua)
        ? "Samsung Internet"
        : /OPR/.test(ua)
          ? "Opera"
          : /Firefox|FxiOS/.test(ua)
            ? "Firefox"
            : /Chrome|CriOS/.test(ua)
              ? "Chrome"
              : /Safari/.test(ua)
                ? "Safari"
                : "Other",
    installed:
      window.matchMedia("(display-mode: standalone)").matches ||
      (navigator as { standalone?: boolean }).standalone === true,
  };
}

/** Tells the admin that something broke. The server takes out private details. */
export function reportError(message: string, page?: string) {
  void createClient()
    .rpc("report_error", { p_message: message, p_page: page })
    .then(() => {});
}

/**
 * Counts how long each page is open, for the admin pages. Only the name of the
 * page and the time, never what is on it. `page` is null when logged out.
 */
export function useUsage(page: string | null) {
  const pageRef = useRef(page);
  const pagesRef = useRef<Record<string, { s: number; o: number }>>({});

  useEffect(() => {
    pageRef.current = page;
    if (page) (pagesRef.current[page] ??= { s: 0, o: 0 }).o += 1;
  }, [page]);

  const isOn = page !== null;
  useEffect(() => {
    if (!isOn) return;
    let visit = createRecordId();
    let touched = Date.now();
    let waited = 0;

    const send = () => {
      waited = 0;
      const pages = pagesRef.current;
      if (!Object.values(pages).some((p) => p.s > 0)) return;
      pagesRef.current = {};
      void fetch("/api/usage", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ visit, pages, ...readPhone() }),
        // Still sent when Spendli is closed right after
        keepalive: true,
      }).catch(() => {});
    };
    const onTouch = () => {
      const now = Date.now();
      if (now - touched > NEW_VISIT_AFTER) {
        send();
        visit = createRecordId();
      }
      touched = now;
    };
    const tick = setInterval(() => {
      const isLooking =
        document.visibilityState === "visible" &&
        Date.now() - touched < IDLE_AFTER;
      if (isLooking && pageRef.current) {
        (pagesRef.current[pageRef.current] ??= { s: 0, o: 0 }).s += TICK;
      }
      waited += TICK;
      if (waited >= SEND_EVERY) send();
    }, TICK * 1000);
    const onShow = () =>
      document.visibilityState === "visible" ? onTouch() : send();
    const onError = (e: ErrorEvent) =>
      e.message && reportError(e.message, pageRef.current ?? undefined);
    const onRejection = (e: PromiseRejectionEvent) =>
      reportError(
        e.reason instanceof Error ? e.reason.message : "Unknown problem",
        pageRef.current ?? undefined
      );

    const touches = ["pointerdown", "keydown", "scroll"] as const;
    for (const t of touches)
      window.addEventListener(t, onTouch, { passive: true });
    document.addEventListener("visibilitychange", onShow);
    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onRejection);
    return () => {
      clearInterval(tick);
      for (const t of touches) window.removeEventListener(t, onTouch);
      document.removeEventListener("visibilitychange", onShow);
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onRejection);
      pagesRef.current = {};
    };
  }, [isOn]);
}
