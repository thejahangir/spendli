import { useSyncExternalStore } from "react";
import { ASK_LANGUAGES, findLanguage } from "@/lib/ask-spendli/languages";

const KEY = "spendli_ask_language";
const CHANGED = "spendli-ask-language";
// Kept here too, for phones that do not let the app store anything
let chosen: string | null = null;

function read(): string {
  if (!chosen) {
    try {
      chosen = window.localStorage.getItem(KEY);
    } catch {
      // Only for this visit then
    }
  }
  return findLanguage(chosen).code;
}

function watch(onChange: () => void) {
  window.addEventListener(CHANGED, onChange);
  return () => window.removeEventListener(CHANGED, onChange);
}

export function saveAskLanguage(code: string) {
  chosen = code;
  try {
    window.localStorage.setItem(KEY, code);
  } catch {
    // Only for this visit then
  }
  window.dispatchEvent(new Event(CHANGED));
}

/** The same choice in the chat and in My Profile */
export const useAskLanguage = () =>
  useSyncExternalStore<string>(watch, read, () => ASK_LANGUAGES[0].code);
