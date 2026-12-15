/** How the app looks on this phone */
export type Look = "light" | "dark" | "phone";

const KEY = "spendli_theme";
const phoneIsDark = () =>
  window.matchMedia("(prefers-color-scheme: dark)").matches;

export function readLook(): Look {
  const saved = window.localStorage.getItem(KEY);
  return saved === "dark" || saved === "phone" ? saved : "light";
}

export function applyLook(look: Look = readLook()) {
  document.documentElement.classList.toggle(
    "dark",
    look === "dark" || (look === "phone" && phoneIsDark())
  );
}

export function saveLook(look: Look) {
  window.localStorage.setItem(KEY, look);
  applyLook(look);
}

/** Follows the phone when it turns dark or light by itself. Returns the stop. */
export function followPhoneLook() {
  const media = window.matchMedia("(prefers-color-scheme: dark)");
  const update = () => applyLook();
  media.addEventListener("change", update);
  return () => media.removeEventListener("change", update);
}
