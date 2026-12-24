import { useSyncExternalStore } from "react";

interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

/**
 * The browser offers to install only once, soon after the page opens. The offer
 * is kept here, so a button that shows up later can use it too.
 */
let offer: InstallPromptEvent | null = null;
let installed = false;
/** What the link was for, read before the app cleans the address */
let cameForSomething = false;
const listeners = new Set<() => void>();

/** Spendli is on this phone, though it is open in the browser right now */
const HAS_APP_KEY = "spendli_has_app";
/** The day somebody last said "not now", for as long as the page is open */
const CLOSED_KEY = "spendli_install_closed";

function keep(
  store: "localStorage" | "sessionStorage",
  key: string,
  value: string | null
) {
  try {
    if (value === null) window[store].removeItem(key);
    else window[store].setItem(key, value);
  } catch {
    // Then they are asked once more
  }
}

function kept(store: "localStorage" | "sessionStorage", key: string) {
  try {
    return window[store].getItem(key);
  } catch {
    return null;
  }
}

function isIosDevice() {
  return (
    /iphone|ipad|ipod/i.test(navigator.userAgent) ||
    // An iPad says it is a Mac, but a Mac has no touch screen
    (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)
  );
}

/** A link opened inside Instagram, Facebook and so on. Nothing installs there. */
export function isInsideOtherApp() {
  const ua = navigator.userAgent;
  if (/FBAN|FBAV|Instagram|Snapchat|\bLine\/|GSA\//.test(ua)) return true;
  return isIosDevice() ? !/Safari\//.test(ua) : /; wv\)/.test(ua);
}

function update(change: () => void) {
  change();
  listeners.forEach((listener) => listener());
}

/** Opened from its own icon, not in a browser tab */
export function isOpenAsApp() {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    Boolean((navigator as Navigator & { standalone?: boolean }).standalone)
  );
}

if (typeof window !== "undefined") {
  installed = isOpenAsApp();
  if (installed) keep("localStorage", HAS_APP_KEY, "1");
  // An invite would be lost on the way into the new app, so it goes first
  cameForSomething = ["join", "reset", "code", "open"].some((name) =>
    new URLSearchParams(window.location.search).has(name)
  );
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    // Offered only when it is not installed, or not any more
    keep("localStorage", HAS_APP_KEY, null);
    update(() => (offer = event as InstallPromptEvent));
  });
  window.addEventListener("appinstalled", () =>
    update(() => {
      installed = true;
      offer = null;
      rememberInstalled();
    })
  );
}

export function rememberInstalled() {
  keep("localStorage", HAS_APP_KEY, "1");
}

/** On phones: every new visit, and again the next day if the page stays open */
export function shouldPromptInstall() {
  return (
    !installed &&
    !cameForSomething &&
    (/android/i.test(navigator.userAgent) || isIosDevice()) &&
    kept("localStorage", HAS_APP_KEY) === null &&
    kept("sessionStorage", CLOSED_KEY) !== new Date().toDateString()
  );
}

export function closeInstallPrompt() {
  keep("sessionStorage", CLOSED_KEY, new Date().toDateString());
}

/** Opens this site in Chrome, from inside another Android app */
export function chromeAddress() {
  const { host, protocol } = window.location;
  return `intent://${host}/#Intent;scheme=${protocol.slice(0, -1)};package=com.android.chrome;end`;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useInstall() {
  return {
    // Said to be installed on the server, so no button flashes by
    installed: useSyncExternalStore(
      subscribe,
      () => installed,
      () => true
    ),
    canAsk: useSyncExternalStore(
      subscribe,
      () => offer !== null,
      () => false
    ),
    isIos: useSyncExternalStore(subscribe, isIosDevice, () => false),
    insideOtherApp: useSyncExternalStore(
      subscribe,
      isInsideOtherApp,
      () => false
    ),
  };
}

/**
 * Opens the browser's own install question. It can be asked only once. Says
 * what the person chose.
 */
export async function askToInstall(): Promise<
  "accepted" | "dismissed" | "failed"
> {
  const current = offer;
  if (!current) return "failed";
  try {
    await current.prompt();
    return (await current.userChoice).outcome;
  } catch {
    // It could not be opened, so the written steps are shown instead
    return "failed";
  } finally {
    update(() => (offer = null));
  }
}
