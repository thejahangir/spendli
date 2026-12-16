import { SPLASH_SEEN_KEY } from "@/lib/splash";
import { isRecordId } from "@/lib/utils";

/** Where an app icon shortcut, a phone alert or a shared picture wants to go */
export type Opening =
  | { to: "add" | "scan" | "shopping" | "shared" }
  | { to: "bill" | "spend" | "ask"; id: string };

const PAGES = ["add", "scan", "shopping", "shared"] as const;
const SHARED_CACHE = "spendli-shared";
const SHARED_PICTURE = "/shared-picture";

export function readOpening(address: string): Opening | null {
  const params = new URL(address, window.location.origin).searchParams;
  const to = params.get("open");
  const page = PAGES.find((p) => p === to);
  if (page) return { to: page };
  const id = params.get("id");
  return (to === "bill" || to === "spend" || to === "ask") && isRecordId(id)
    ? { to, id }
    : null;
}

/** Reads it once, so loading the page again does not open it again. */
export function takeOpening(): Opening | null {
  const url = new URL(window.location.href);
  if (!url.searchParams.has("open")) return null;
  const opening = readOpening(url.href);
  url.searchParams.delete("open");
  url.searchParams.delete("id");
  window.history.replaceState(null, "", url.pathname + url.search + url.hash);
  try {
    // Somebody in a hurry does not wait for the opening drawing
    window.sessionStorage.setItem(SPLASH_SEEN_KEY, "1");
  } catch {
    // Then they see it
  }
  return opening;
}

/** The picture public/sw.js has put aside. It is removed from there. */
export async function takeSharedPicture(): Promise<File | null> {
  try {
    const cache = await caches.open(SHARED_CACHE);
    const kept = await cache.match(SHARED_PICTURE);
    if (!kept) return null;
    await cache.delete(SHARED_PICTURE);
    const picture = await kept.blob();
    const ending = picture.type.split("/")[1]?.replace("jpeg", "jpg") || "jpg";
    return new File([picture], `shared.${ending}`, { type: picture.type });
  } catch {
    return null;
  }
}
