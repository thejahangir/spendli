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
const listeners = new Set<() => void>();

function update(change: () => void) {
  change();
  listeners.forEach((listener) => listener());
}

if (typeof window !== "undefined") {
  installed =
    window.matchMedia("(display-mode: standalone)").matches ||
    Boolean((navigator as Navigator & { standalone?: boolean }).standalone);
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    update(() => (offer = event as InstallPromptEvent));
  });
  window.addEventListener("appinstalled", () =>
    update(() => {
      installed = true;
      offer = null;
    })
  );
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
    isIos: useSyncExternalStore(
      subscribe,
      () => /iphone|ipad|ipod/i.test(navigator.userAgent),
      () => false
    ),
  };
}

/** Opens the browser's own install question. It can be asked only once. */
export async function askToInstall() {
  const current = offer;
  if (!current) return;
  try {
    await current.prompt();
    await current.userChoice;
  } catch {
    // The browser said no. The next tap shows the written steps instead.
  } finally {
    update(() => (offer = null));
  }
}
