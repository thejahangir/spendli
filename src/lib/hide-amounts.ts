import { useEffect, useSyncExternalStore } from "react";

/**
 * Hides every amount on the screen, for when others can see the phone. Only the
 * words on the screen are changed. The amounts themselves stay as they are, so
 * saving, sharing and Ask Spendli keep working with the right numbers.
 *
 * Save buttons keep theirs, so nobody saves a wrong amount. In the page,
 * data-amounts="show" does the same where an amount is being entered, and data-amounts="hide" also hides numbers without a ₹.
 */
const KEY = "spendli_hide_amounts";
const DOTS = "••••";
const NUMBER = "\\p{Nd}[\\p{Nd},.]*(?:\\s?(?:K|L|Cr)\\b)?";
const WITH_SIGN = new RegExp(`₹\\s?${NUMBER}`, "gu");
const AT_START = new RegExp(`^\\s?${NUMBER}`, "u");
const ANY = new RegExp(NUMBER, "gu");

let hidden = false;
let watcher: MutationObserver | null = null;
const listeners = new Set<() => void>();
const before = new WeakMap<Text, { real: string; masked: string }>();

function realText(node: Node | null) {
  if (!(node instanceof Text)) return "";
  const kept = before.get(node);
  return kept?.masked === node.data ? kept.real : node.data;
}

function maskText(node: Text) {
  if (before.get(node)?.masked === node.data || !/\p{Nd}/u.test(node.data)) {
    return;
  }
  const place = node.parentElement;
  if (!place || place.closest("script, style, textarea")) return;
  if (place.closest('button[type="submit"]')) return;
  const rule = place.closest<HTMLElement>("[data-amounts]")?.dataset.amounts;
  if (rule === "show") return;

  let masked = node.data.replace(rule === "hide" ? ANY : WITH_SIGN, (found) =>
    found.startsWith("₹") ? `₹${DOTS}` : DOTS
  );
  // "₹" and its number can be two pieces of text next to each other
  if (/₹\s?$/.test(realText(node.previousSibling))) {
    masked = masked.replace(AT_START, DOTS);
  }
  if (masked === node.data) return;
  before.set(node, { real: node.data, masked });
  node.data = masked;
}

function eachText(root: Node, work: (node: Text) => void) {
  if (root instanceof Text) return work(root);
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) work(walker.currentNode as Text);
}

function apply() {
  if (!hidden) {
    watcher?.disconnect();
    watcher = null;
    eachText(document.body, (node) => {
      const kept = before.get(node);
      if (kept?.masked === node.data) node.data = kept.real;
    });
    return;
  }
  if (watcher) return;
  eachText(document.body, maskText);
  // Runs before the screen is drawn, so a new amount is never seen first
  watcher = new MutationObserver((changes) => {
    for (const change of changes) {
      if (change.type === "characterData") eachText(change.target, maskText);
      change.addedNodes.forEach((node) => eachText(node, maskText));
    }
  });
  watcher.observe(document.body, {
    childList: true,
    characterData: true,
    subtree: true,
  });
}

function setHidden(next: boolean) {
  hidden = next;
  apply();
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useHideAmounts() {
  const isHidden = useSyncExternalStore(
    subscribe,
    () => hidden,
    () => false
  );
  return {
    isHidden,
    toggle: () => {
      setHidden(!hidden);
      try {
        window.localStorage.setItem(KEY, hidden ? "1" : "");
      } catch {
        // Then it is only for now
      }
    },
  };
}

/** Once for the whole app. This phone remembers the choice. */
export function useHiddenAmountsStart() {
  useEffect(() => {
    try {
      if (window.localStorage.getItem(KEY)) setHidden(true);
    } catch {
      // Nothing was remembered
    }
    return () => setHidden(false);
  }, []);
}
