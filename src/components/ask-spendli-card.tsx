"use client";

import { primaryLook } from "@/components/ui/button";
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  AlertCircle,
  ChevronRight,
  Languages,
  Lightbulb,
  Maximize2,
  Mic,
  Minimize2,
  Send,
  Sparkles,
  Square,
  Trash2,
  X,
} from "lucide-react";
import { ActionCard } from "@/components/ask-spendli/action-card";
import { ChatTurn } from "@/components/ask-spendli/chat-turn";
import {
  loadChat,
  newActionState,
  storeChat,
  type ChatMessage,
} from "@/components/ask-spendli/chat-types";
import type { AppTabId } from "@/components/tabs/home-tab";
import { Input } from "@/components/ui/input";
import { createRecordId } from "@/lib/add-spend-helpers";
import {
  saveAskLanguage,
  useAskLanguage,
} from "@/lib/ask-spendli/language-choice";
import { ASK_LANGUAGES, findLanguage } from "@/lib/ask-spendli/languages";
import { getGoodToKnow, PAGE_QUESTIONS } from "@/lib/ask-spendli/starters";
import type { AskData, AskResponse } from "@/lib/ask-spendli/types";
import { useListening, useReadAloud } from "@/lib/ask-spendli/use-voice";
import { getTodayIso } from "@/lib/utils";
import { Collapse } from "@/components/ui/collapse";

interface AskSpendliPanelProps {
  /** What the app has loaded already. Used for the notes shown on opening. */
  data: AskData;
  tab: AppTabId;
  open: boolean;
  onClose: () => void;
  onToggle: () => void;
  onNavigateTab: (tab: AppTabId) => void;
  onRefresh: () => Promise<void>;
}

const TRY_SAYING = [
  "Add 250 for vegetables, cash",
  "Bring home milk 2 L and bread",
];

const headerButton =
  "flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/15 text-[#FFFFFF] hover:bg-white/25";

export function AskSpendliPanel({
  data,
  tab,
  open,
  onClose,
  onToggle,
  onNavigateTab,
  onRefresh,
}: AskSpendliPanelProps) {
  const profileId = data.me.id;
  const [mounted, setMounted] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState("");
  const language = useAskLanguage();
  const [large, setLarge] = useState(false);
  const [languageOpen, setLanguageOpen] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const runRef = useRef(0);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const asking = messages.some((m) => !m.answer && !m.error);
  const goodToKnow = useMemo(
    () => (open && messages.length === 0 ? getGoodToKnow(data) : []),
    [data, messages.length, open]
  );

  const listening = useListening(
    language,
    (text, isFinal) => {
      setDraft(text);
      // An action still waits for a tap on its card
      if (isFinal && text) ask(text);
    },
    setProblem
  );
  const aloud = useReadAloud();
  const stopListening = listening.stop;
  const stopReading = aloud.stop;

  useEffect(() => {
    setMounted(true);
    setMessages(loadChat(profileId));
  }, [profileId]);

  useEffect(() => {
    if (mounted) storeChat(profileId, messages);
  }, [messages, mounted, profileId]);

  useEffect(() => {
    if (!open) {
      stopListening();
      stopReading();
      return;
    }
    // On a phone this would open the keyboard over the panel
    if (window.matchMedia("(min-width: 768px)").matches) {
      inputRef.current?.focus();
    }
    const closeOnEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !e.defaultPrevented) onClose();
    };
    document.addEventListener("keydown", closeOnEscape);
    return () => document.removeEventListener("keydown", closeOnEscape);
  }, [open, onClose, stopListening, stopReading]);

  // Show the newest question at the top, so a long answer is read from its start
  const lastId = messages[messages.length - 1]?.id;
  useEffect(() => {
    const box = scrollRef.current;
    const last = box?.querySelector<HTMLElement>("[data-last]");
    if (open && box && last) {
      box.scrollTo({ top: last.offsetTop - 12, behavior: "smooth" });
    }
  }, [lastId, asking, open]);

  const updateMessage = (id: string, change: Partial<ChatMessage>) =>
    setMessages((all) => all.map((m) => (m.id === id ? { ...m, ...change } : m)));

  async function ask(text: string, retryId?: string) {
    const question = text.trim().slice(0, 300);
    if (!question || asking) return;
    stopListening();
    stopReading();
    setDraft("");
    setProblem(null);
    const run = ++runRef.current;
    const id = retryId ?? createRecordId();
    const earlier = messages.filter((m) => m.id !== id && m.answer);
    const fresh: ChatMessage = {
      id,
      question,
      answer: null,
      error: null,
      action: null,
      language,
    };
    setMessages((all) =>
      retryId ? all.map((m) => (m.id === id ? fresh : m)) : [...all, fresh]
    );
    try {
      const res = await fetch("/api/ask-spending", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question,
          today: getTodayIso(),
          utcOffset: new Date().getTimezoneOffset(),
          language,
          previous: earlier[earlier.length - 1]?.answer?.query ?? null,
          recent: earlier.slice(-3).map((m) => m.question),
        }),
      });
      const reply = (await res.json()) as AskResponse & { error?: string };
      if (run !== runRef.current) return;
      if (!res.ok || !reply.text) {
        updateMessage(id, {
          error: reply.error || "Could not get an answer right now.",
        });
        return;
      }
      updateMessage(id, { answer: reply, action: newActionState(reply) });
    } catch {
      if (run !== runRef.current) return;
      updateMessage(id, {
        error: "Could not reach Spendli. Check your internet and try again.",
      });
    }
  }

  function clearChat() {
    runRef.current += 1;
    stopReading();
    setMessages([]);
    setProblem(null);
  }

  function changeLanguage(code: string) {
    saveAskLanguage(code);
    setLanguageOpen(false);
    stopListening();
  }

  if (!mounted) return null;

  const panel = (
    <>
      <button
        type="button"
        aria-label="Close Ask Spendli"
        tabIndex={-1}
        onClick={onClose}
        className={`page-ask-shade fixed inset-x-0 bottom-[84px] top-0 z-30 bg-black/25 transition-opacity md:inset-0 md:z-40 ${
          open ? "opacity-100" : "pointer-events-none opacity-0"
        }`}
      />

      <section
        aria-label="Ask Spendli"
        inert={!open}
        className={`page-ask-panel fixed inset-x-3 bottom-[92px] z-30 flex h-[min(76dvh,680px)] flex-col overflow-hidden rounded-[24px] border border-[#E6EAF0] bg-[#FFFFFF] shadow-[0_18px_50px_-12px_rgba(15,23,42,0.28)] transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] md:inset-x-auto md:bottom-24 md:right-6 md:z-40 ${
          large
            ? "md:h-[calc(100dvh-8rem)] md:w-[min(720px,calc(100vw-3rem))]"
            : "md:h-[min(74dvh,660px)] md:w-[420px]"
        } ${open ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-4 opacity-0"}`}
      >
        <div className="flex items-center gap-2 bg-gradient-to-r from-[#390099] to-[#9e0059] py-2.5 pl-4 pr-2.5 text-[#FFFFFF]">
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium">Ask Spendli</p>
            <p className="truncate text-[11px] text-white/85">
              Ask me, or tell me what to add
            </p>
          </div>
          <button
            type="button"
            aria-label={`Language: ${findLanguage(language).name}`}
            aria-expanded={languageOpen}
            title="Language"
            onClick={() => setLanguageOpen((v) => !v)}
            className={headerButton}
          >
            <Languages className="h-4 w-4" />
          </button>
          {messages.length > 0 && (
            <button
              type="button"
              aria-label="Clear this chat"
              title="Clear this chat"
              onClick={clearChat}
              className={headerButton}
            >
              <Trash2 className="h-4 w-4" />
            </button>
          )}
          <button
            type="button"
            aria-label={large ? "Make smaller" : "Make bigger"}
            title={large ? "Make smaller" : "Make bigger"}
            onClick={() => setLarge((v) => !v)}
            className={`${headerButton} hidden md:flex`}
          >
            {large ? (
              <Minimize2 className="h-4 w-4" />
            ) : (
              <Maximize2 className="h-4 w-4" />
            )}
          </button>
          <button
            type="button"
            aria-label="Close chat"
            onClick={onClose}
            className={headerButton}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <Collapse open={languageOpen} className="shrink-0">
          <div className="border-b border-[#E6EAF0] px-3.5 py-3">
            <p className="mb-2 text-xs font-medium text-[#000000]">
              Speak and get answers in
            </p>
            <div role="group" aria-label="Language" className="flex flex-wrap gap-2">
              {ASK_LANGUAGES.map((option) => (
                <button
                  key={option.code}
                  type="button"
                  lang={option.code}
                  aria-pressed={option.code === language}
                  onClick={() => changeLanguage(option.code)}
                  className={`min-h-[40px] rounded-full border px-3.5 text-xs font-medium ${
                    option.code === language
                      ? "border-[#9e0059] bg-[#9e0059]/10 text-[#9e0059]"
                      : "border-[#D1D5DB] bg-[#FFFFFF] text-[#000000]"
                  }`}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>
        </Collapse>

        <div
          ref={scrollRef}
          className="relative flex-1 space-y-5 overflow-y-auto overscroll-contain px-3.5 py-3.5"
        >
          {messages.length === 0 ? (
            <>
              {goodToKnow.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-medium text-[#000000]">Good to know</p>
                  {goodToKnow.map((note) => (
                    <button
                      key={note.text}
                      type="button"
                      onClick={() => ask(note.question)}
                      className="flex min-h-[48px] w-full items-center gap-2.5 rounded-2xl bg-[#F4F6F8] px-3 py-2 text-left text-sm text-[#000000]"
                    >
                      {note.isWarning ? (
                        <AlertCircle className="h-4 w-4 shrink-0 text-[#ff0054]" />
                      ) : (
                        <Lightbulb className="h-4 w-4 shrink-0 text-[#390099]" />
                      )}
                      <span className="min-w-0 flex-1">{note.text}</span>
                      <ChevronRight className="h-4 w-4 shrink-0 text-[#000000]/45" />
                    </button>
                  ))}
                </div>
              )}
              <div className="space-y-2">
                <p className="text-xs font-medium text-[#000000]">Try asking</p>
                <div data-amounts="show" className="flex flex-wrap gap-2">
                  {PAGE_QUESTIONS[tab].map((question) => (
                    <button
                      key={question}
                      type="button"
                      onClick={() => ask(question)}
                      className="min-h-[44px] rounded-2xl border border-[#D1D5DB] bg-[#FFFFFF] px-3 py-2 text-left text-xs font-medium text-[#390099] hover:bg-[#390099]/10"
                    >
                      {question}
                    </button>
                  ))}
                </div>
              </div>
              <div className="space-y-2">
                <p className="text-xs font-medium text-[#000000]">
                  Or tell me to do it
                </p>
                <div className="flex flex-wrap gap-2">
                  {TRY_SAYING.map((example) => (
                    <button
                      key={example}
                      type="button"
                      onClick={() => {
                        setDraft(example);
                        inputRef.current?.focus();
                      }}
                      className="min-h-[44px] rounded-2xl border border-dashed border-[#D1D5DB] bg-[#FFFFFF] px-3 py-2 text-left text-xs text-[#000000]"
                    >
                      {example}
                    </button>
                  ))}
                </div>
              </div>
            </>
          ) : (
            messages.map((message, i) => {
              const isLast = i === messages.length - 1;
              return (
                <div
                  key={message.id}
                  data-last={isLast ? "" : undefined}
                  className={isLast ? "min-h-full" : undefined}
                >
                  <ChatTurn
                    message={message}
                    isLast={isLast}
                    isBusy={asking}
                    canRead={aloud.supported}
                    isReading={aloud.readingId === message.id}
                    onRead={() =>
                      aloud.readingId === message.id
                        ? aloud.stop()
                        : aloud.read(
                            message.id,
                            message.answer?.text ?? "",
                            message.answer?.followUpLabels
                              ? message.language
                              : ASK_LANGUAGES[0].code
                          )
                    }
                    onAsk={ask}
                    onRetry={() => ask(message.question, message.id)}
                    onOpenPage={(page) => {
                      onNavigateTab(page);
                      onClose();
                    }}
                    actionCard={
                      message.action && (
                        <ActionCard
                          state={message.action}
                          jars={data.jars}
                          profile={data.me}
                          household={data.household}
                          onChange={(action) =>
                            updateMessage(message.id, { action })
                          }
                          onSaved={onRefresh}
                        />
                      )
                    }
                  />
                </div>
              );
            })
          )}
        </div>

        <div className="border-t border-[#E6EAF0] px-3 pb-3 pt-2">
          {problem && (
            <p role="alert" className="pb-1.5 text-xs text-[#ff0054]">
              {problem}
            </p>
          )}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              ask(draft);
            }}
            className="flex gap-2"
          >
            <Input
              ref={inputRef}
              aria-label="Your question"
              placeholder={listening.listening ? "Listening..." : "Type here"}
              value={draft}
              maxLength={300}
              dir="auto"
              onChange={(e) => setDraft(e.target.value)}
              className="min-h-[44px] min-w-0 flex-1"
            />
            {listening.supported && (
              <button
                type="button"
                aria-label={listening.listening ? "Stop listening" : "Speak"}
                aria-pressed={listening.listening}
                disabled={asking}
                onClick={() => {
                  setProblem(null);
                  if (listening.listening) listening.stop();
                  else listening.start();
                }}
                className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border disabled:opacity-50 ${
                  listening.listening
                    ? "animate-pulse border-[#9e0059] bg-[#9e0059] text-[#FFFFFF]"
                    : "border-[#D1D5DB] bg-[#FFFFFF] text-[#390099]"
                }`}
              >
                {listening.listening ? (
                  <Square className="h-4 w-4" />
                ) : (
                  <Mic className="h-5 w-5" />
                )}
              </button>
            )}
            <button
              type="submit"
              disabled={asking || !draft.trim()}
              aria-label="Send question"
              className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl disabled:opacity-50 ${primaryLook}`}
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
        </div>
      </section>

      <button
        type="button"
        aria-label={open ? "Close Ask Spendli" : "Ask Spendli"}
        aria-expanded={open}
        onClick={onToggle}
        className="page-ask fixed bottom-6 right-6 z-40 hidden h-14 w-14 items-center justify-center rounded-full bg-gradient-to-br from-[#390099] to-[#9e0059] text-[#FFFFFF] shadow-[0_10px_24px_-6px_rgba(57,0,153,0.7)] md:flex"
      >
        {open ? <X className="h-6 w-6" /> : <Sparkles className="h-6 w-6" />}
      </button>
    </>
  );

  return createPortal(panel, document.body);
}
