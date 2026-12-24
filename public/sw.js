const CACHE_NAME = "spendli-shell-v12";
// The code of the app, so it also opens without internet
const CODE_CACHE = "spendli-code";
const MOST_CODE_FILES = 150;
// Holds a shared picture until the app has read it, see src/lib/opening.ts
const SHARED_CACHE = "spendli-shared";
const SHARED_PICTURE = "/shared-picture";
const SHELL_URLS = [
  "/manifest.json",
  "/icons/favicon-spendli.png",
  "/icons/logo-spendli.png",
  "/icons/logo-spendli-dark.png",
  "/icons/pwa-192.png",
  "/icons/pwa-512.png",
  "/splash/name.webp",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(SHELL_URLS)).catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => ![CACHE_NAME, CODE_CACHE, SHARED_CACHE].includes(key))
          .map((oldKey) => caches.delete(oldKey))
      )
    )
  );
  self.clients.claim();
});

function showAlert({ title, body, tag, url, actions, about, undoId }) {
  return self.registration.showNotification(title, {
    body,
    icon: "/icons/pwa-192.png",
    badge: "/icons/favicon-spendli.png",
    tag,
    actions: actions || [],
    data: { url: url || "/", about, undoId },
  });
}

self.addEventListener("push", (event) => {
  let payload = {
    title: "Spendli",
    body: "New family update",
    tag: "spendli",
    url: "/",
  };
  try {
    if (event.data) {
      payload = { ...payload, ...event.data.json() };
    }
  } catch {
    // Keep the fallback copy.
  }
  event.waitUntil(
    Promise.all([
      showAlert(payload),
      countOnIcon(),
      payload.about?.type === "news" && tellApp(),
    ])
  );
});

/** An open app shows the new message at the top right away */
async function tellApp() {
  const windows = await self.clients.matchAll({ type: "window" });
  for (const client of windows) client.postMessage({ type: "spendli-news" });
}

/** The number on the app icon goes up while nobody is looking at Spendli */
async function countOnIcon() {
  if (!self.navigator.setAppBadge) return;
  const windows = await self.clients.matchAll({ type: "window" });
  if (windows.some((client) => client.visibilityState === "visible")) return;
  try {
    const cache = await caches.open(SHARED_CACHE);
    const kept = await cache.match("/badge-count");
    const count = (kept ? Number(await kept.text()) || 0 : 0) + 1;
    await cache.put("/badge-count", new Response(String(count)));
    await self.navigator.setAppBadge(count);
  } catch {
    // The alert itself is what matters
  }
}

async function openApp(url) {
  const windows = await self.clients.matchAll({
    type: "window",
    includeUncontrolled: true,
  });
  const open = windows.find((client) => "focus" in client);
  if (!open) return self.clients.openWindow(url);
  // The app is open already and goes to the right page by itself
  open.postMessage({ type: "spendli-open", url });
  return open.focus();
}

const two = (n) => String(n).padStart(2, "0");

/** What the server has to do for a button. Null when the app has to open. */
function toRequest(action, { about, undoId }, reply) {
  if (action === "bill-undo" && undoId) return { action, id: undoId };
  if (!about) return null;
  if (action === "bill-paid") {
    return {
      action,
      id: about.id,
      dueDate: about.dueDate,
      paymentId: self.crypto.randomUUID(),
    };
  }
  if (action === "answer") {
    const text = (reply || "").trim();
    return text ? { action, id: about.id, text } : null;
  }
  return ["bill-later", "heart", "ask", "ask-yes", "ask-talk"].includes(action)
    ? { action, id: about.id }
    : null;
}

async function runButton(request, data) {
  const now = new Date();
  const url = data.url || "/";
  try {
    const response = await fetch("/api/alert-action", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...request,
        today: `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`,
      }),
    });
    const answer = await response.json();
    if (!response.ok || !answer.ok) throw new Error("not done");
    if (!answer.title) return;
    await showAlert({
      title: answer.title,
      body: answer.body,
      tag: `spendli-answer-${request.id}`,
      url,
      undoId: answer.undoId,
      actions: answer.undoId ? [{ action: "bill-undo", title: "Undo" }] : [],
    });
  } catch {
    await showAlert({
      title: "That did not work",
      body: "Tap here to do it in Spendli.",
      tag: `spendli-answer-${request.id}`,
      url,
    });
  }
}

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const data = event.notification.data || {};
  const request = toRequest(event.action, data, event.reply);
  event.waitUntil(request ? runButton(request, data) : openApp(data.url || "/"));
});

/** Keeps the shared picture on the phone and opens Add Spend */
async function takeSharedPicture(request) {
  try {
    const form = await request.formData();
    const cache = await caches.open(SHARED_CACHE);
    await cache.delete(SHARED_PICTURE);
    const picture = form.getAll("picture").find((f) => typeof f !== "string" && f.size);
    if (picture) {
      await cache.put(
        SHARED_PICTURE,
        new Response(picture, {
          headers: { "Content-Type": picture.type || "image/jpeg" },
        })
      );
    }
  } catch {
    // The app asks for the picture when there is none
  }
  return Response.redirect("/?open=shared", 303);
}

/**
 * These files never change: a new version of Spendli has new names. While it is
 * being built (next dev) they do change, but then they are not "immutable".
 */
async function takeCode(request) {
  const cache = await caches.open(CODE_CACHE);
  const kept = await cache.match(request);
  if (kept) return kept;
  const response = await fetch(request);
  if (
    response.ok &&
    (response.headers.get("Cache-Control") || "").includes("immutable")
  ) {
    const copy = response.clone();
    void (async () => {
      await cache.put(request, copy);
      // The oldest are first, and belong to old versions
      const files = await cache.keys();
      const extra = files.slice(0, Math.max(0, files.length - MOST_CODE_FILES));
      await Promise.all(extra.map((file) => cache.delete(file)));
    })().catch(() => {});
  }
  return response;
}

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (
    event.request.method === "POST" &&
    url.origin === self.location.origin &&
    url.pathname === "/share"
  ) {
    event.respondWith(takeSharedPicture(event.request));
    return;
  }
  if (event.request.method !== "GET") return;
  if (
    url.origin === self.location.origin &&
    url.pathname.startsWith("/_next/static/") &&
    url.hostname !== "localhost" &&
    url.hostname !== "127.0.0.1"
  ) {
    event.respondWith(takeCode(event.request));
    return;
  }

  // Never intercept API calls, cross-origin requests, or the rest of Next.js
  if (
    url.origin !== self.location.origin ||
    url.pathname.startsWith("/api/") ||
    url.pathname.startsWith("/admin") ||
    url.pathname.startsWith("/_next/") ||
    url.hostname === "localhost" ||
    url.hostname === "127.0.0.1"
  ) {
    return;
  }

  event.respondWith(
    fetch(event.request)
      .then((response) => {
        if (response.ok && !url.search) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy)).catch(() => {});
        }
        return response;
      })
      .catch(() => caches.match(event.request).then((cached) => cached || caches.match("/")))
  );
});
