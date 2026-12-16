import { useCallback, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

export interface Message {
  id: string;
  title: string;
  body: string;
  created_at: string;
}

const CLOSED_KEY = "spendli_closed_messages";

function readClosed(): string[] {
  try {
    const saved = JSON.parse(window.localStorage.getItem(CLOSED_KEY) ?? "[]");
    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
}

/**
 * Messages from Spendli to everyone. `message` is the newest one this person
 * has not closed at the top, `messages` are all of them for the bell list.
 */
export function useAnnouncement(isOn: boolean) {
  const [message, setMessage] = useState<Message | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);

  useEffect(() => {
    if (!isOn) return;
    let gone = false;
    const load = async () => {
      // Nothing comes back until migration 019 has been run
      const { data } = await createClient()
        .from("announcements")
        .select("id, title, body, created_at")
        .order("created_at", { ascending: false })
        .limit(5);
      if (gone || !data) return;
      const closed = readClosed();
      setMessages(data);
      setMessage(data.find((m) => !closed.includes(m.id)) ?? null);
    };
    void load();
    const onShow = () => document.visibilityState === "visible" && void load();
    document.addEventListener("visibilitychange", onShow);
    // From public/sw.js, when the message arrives while Spendli is open
    const worker = navigator.serviceWorker;
    const onNews = (e: MessageEvent) =>
      e.data?.type === "spendli-news" && void load();
    worker?.addEventListener("message", onNews);
    return () => {
      gone = true;
      document.removeEventListener("visibilitychange", onShow);
      worker?.removeEventListener("message", onNews);
    };
  }, [isOn]);

  const close = useCallback(() => {
    if (!message) return;
    try {
      window.localStorage.setItem(
        CLOSED_KEY,
        JSON.stringify([...readClosed(), message.id].slice(-20))
      );
    } catch {
      // Then it comes back next time
    }
    setMessage(null);
  }, [message]);

  return { message, messages, close };
}
