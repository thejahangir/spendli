import { useEffect, useRef, useSyncExternalStore } from "react";
import {
  afterSpendSaved,
  NoInternetError,
  saveBillPhoto,
  saveSpend,
  type NewSpend,
} from "@/lib/save-spend";
import type { Household } from "@/types/database";

/**
 * Spends added without internet. They are kept on this phone, for the person
 * who added them, and saved by themselves when the internet is back.
 */
export interface WaitingSpend {
  spend: NewSpend;
  hasPhoto: boolean;
  /** The internet was there, but it was not accepted */
  isRefused?: boolean;
}

const RETRY_MS = 20_000;
// The cache that public/sw.js never empties
const PHOTO_CACHE = "spendli-shared";
const photoKey = (id: string) => `/waiting-photo/${id}`;
const storageKey = (userId: string) => `spendli_waiting_spends_${userId}`;
const NONE: WaitingSpend[] = [];

let owner: string | null = null;
let list = NONE;
const listeners = new Set<() => void>();
let running: Promise<void> | null = null;

function read(userId: string): WaitingSpend[] {
  try {
    const saved: unknown = JSON.parse(
      window.localStorage.getItem(storageKey(userId)) || "[]"
    );
    return Array.isArray(saved) && saved.length ? saved : NONE;
  } catch {
    return NONE;
  }
}

function show(next: WaitingSpend[]) {
  list = next.length ? next : NONE;
  listeners.forEach((listener) => listener());
}

/** Reads it again first, as Spendli can be open twice. False when it is full. */
function change(
  userId: string,
  how: (now: WaitingSpend[]) => WaitingSpend[]
): boolean {
  const next = how(read(userId));
  try {
    if (next.length) {
      window.localStorage.setItem(storageKey(userId), JSON.stringify(next));
    } else {
      window.localStorage.removeItem(storageKey(userId));
    }
  } catch {
    return false;
  }
  if (userId === owner) show(next);
  return true;
}

async function keepPhoto(id: string, photo: File) {
  const cache = await caches.open(PHOTO_CACHE);
  await cache.put(
    photoKey(id),
    new Response(photo, {
      headers: {
        "Content-Type": photo.type || "image/jpeg",
        "X-Name": encodeURIComponent(photo.name),
      },
    })
  );
}

async function readPhoto(id: string): Promise<File | null> {
  try {
    const cache = await caches.open(PHOTO_CACHE);
    const kept = await cache.match(photoKey(id));
    if (!kept) return null;
    const name = decodeURIComponent(kept.headers.get("X-Name") || "bill.jpg");
    const photo = await kept.blob();
    return new File([photo], name, { type: photo.type });
  } catch {
    return null;
  }
}

async function dropPhoto(id: string) {
  try {
    await (await caches.open(PHOTO_CACHE)).delete(photoKey(id));
  } catch {
    // Nothing was kept
  }
}

const without = (id: string) => (now: WaitingSpend[]) =>
  now.filter((w) => w.spend.id !== id);

/** Keeps a spend for later. */
export async function keepSpend(
  spend: NewSpend,
  photo: File | null
): Promise<{ isKept: boolean; isPhotoLost: boolean }> {
  let hasPhoto = false;
  if (photo) {
    hasPhoto = await keepPhoto(spend.id, photo).then(
      () => true,
      () => false
    );
  }
  const isKept = change(spend.user_id, (now) => [
    ...without(spend.id)(now),
    { spend, hasPhoto },
  ]);
  if (!isKept) await dropPhoto(spend.id);
  return { isKept, isPhotoLost: Boolean(photo) && !hasPhoto };
}

/** False when it is not waiting any more, because it was just saved. */
export async function removeWaitingSpend(id: string): Promise<boolean> {
  await running;
  if (!owner || !read(owner).some((w) => w.spend.id === id)) return false;
  if (!change(owner, without(id))) return false;
  await dropPhoto(id);
  return true;
}

export function forgetWaitingSpends(userId: string) {
  for (const { spend } of read(userId)) void dropPhoto(spend.id);
  change(userId, () => []);
}

/**
 * Saves what is waiting, the oldest first. Without `all`, the ones that were
 * refused are left alone.
 */
export function saveWaitingSpends(
  household: Household,
  onSaved: (count: number, isBalanceRight: boolean) => void,
  all = false
): Promise<void> {
  running ??= saveAll(household, onSaved, all).finally(() => {
    running = null;
  });
  return running;
}

async function saveAll(
  household: Household,
  onSaved: (count: number, isBalanceRight: boolean) => void,
  all: boolean
) {
  const userId = owner;
  if (!userId) return;
  let count = 0;
  let isBalanceRight = true;
  for (const { spend, hasPhoto, isRefused } of read(userId)) {
    if (isRefused && !all) continue;
    try {
      let receipt_url = spend.receipt_url;
      if (hasPhoto && !receipt_url) {
        const photo = await readPhoto(spend.id);
        if (photo) receipt_url = await saveBillPhoto(spend, photo);
      }
      const saved = await saveSpend({ ...spend, receipt_url }, household);
      isBalanceRight &&= saved.isBalanceRight;
      change(userId, without(spend.id));
      count += 1;
      void dropPhoto(spend.id);
      void afterSpendSaved(spend);
    } catch (error) {
      if (error instanceof NoInternetError) break;
      change(userId, (now) =>
        now.map((w) => (w.spend.id === spend.id ? { ...w, isRefused: true } : w))
      );
    }
  }
  if (count) onSaved(count, isBalanceRight);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export const useWaitingSpends = () =>
  useSyncExternalStore(
    subscribe,
    () => list,
    () => NONE
  );

/** Once for the whole app */
export function useSavingWaitingSpends(
  userId: string | null,
  household: Household | null,
  onSaved: (count: number, isBalanceRight: boolean) => void
) {
  const latest = useRef({ household, onSaved });
  useEffect(() => {
    latest.current = { household, onSaved };
  });

  const isReady = household !== null;
  useEffect(() => {
    owner = userId;
    show(userId ? read(userId) : NONE);
    if (!userId || !isReady) return;
    const save = (all: boolean) => {
      const { household: home, onSaved: done } = latest.current;
      if (home && list.length) void saveWaitingSpends(home, done, all);
    };
    const onOnline = () => save(true);
    const onShow = () => document.visibilityState === "visible" && save(false);
    save(true);
    const timer = setInterval(() => save(false), RETRY_MS);
    window.addEventListener("online", onOnline);
    document.addEventListener("visibilitychange", onShow);
    return () => {
      clearInterval(timer);
      window.removeEventListener("online", onOnline);
      document.removeEventListener("visibilitychange", onShow);
    };
  }, [userId, isReady]);
}
