/** Also read by public/sw.js, which counts on while Spendli is closed */
const SHARED_CACHE = "spendli-shared";
const COUNT = "/badge-count";

/**
 * The number on the app icon. Phones that cannot show one, like most Android
 * phones, put their own dot there while an alert is waiting.
 */
export async function setAppBadge(count: number) {
  if (!("setAppBadge" in navigator)) return;
  try {
    if (count > 0) await navigator.setAppBadge(count);
    else await navigator.clearAppBadge();
    const cache = await caches.open(SHARED_CACHE);
    await cache.put(COUNT, new Response(String(count)));
  } catch {
    // Not installed, or alerts are not allowed. The bell shows it anyway.
  }
}
