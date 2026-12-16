"use client";

import { useState, type ReactNode } from "react";
import { Check, Copy, MessageCircle, RotateCcw, Square, Volume2 } from "lucide-react";
import { AnswerBlocks } from "@/components/ask-spendli/answer-blocks";
import type { ChatMessage } from "@/components/ask-spendli/chat-types";
import type { AskPage } from "@/lib/ask-spendli/types";
import { buildWhatsAppUrl } from "@/lib/utils";

interface ChatTurnProps {
  message: ChatMessage;
  isLast: boolean;
  isBusy: boolean;
  canRead: boolean;
  isReading: boolean;
  onRead: () => void;
  onAsk: (question: string) => void;
  onRetry: () => void;
  onOpenPage: (page: AskPage) => void;
  actionCard: ReactNode;
}

const toolClass =
  "inline-flex h-10 items-center gap-1.5 rounded-full px-2.5 text-[11px] font-medium text-[#000000]/75 hover:bg-[#F4F6F8]";

export function ChatTurn({
  message,
  isLast,
  isBusy,
  canRead,
  isReading,
  onRead,
  onAsk,
  onRetry,
  onOpenPage,
  actionCard,
}: ChatTurnProps) {
  const [copied, setCopied] = useState(false);
  const { answer, error, question } = message;

  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Copying is blocked here. The text can still be selected by hand.
    }
  }

  return (
    <article className="space-y-2.5">
      <p
        dir="auto"
        className="ml-auto w-fit max-w-[85%] break-words rounded-2xl rounded-br-md bg-[#390099] px-3.5 py-2 text-sm text-[#FFFFFF]"
      >
        {question}
      </p>

      {error && (
        <div className="rounded-2xl rounded-bl-md border border-[#ff0054]/30 bg-[#ff0054]/5 px-3.5 py-2.5">
          <p className="text-sm text-[#ff0054]">{error}</p>
          <button
            type="button"
            disabled={isBusy}
            onClick={onRetry}
            className="mt-1 inline-flex min-h-[40px] items-center gap-1.5 text-xs font-medium text-[#390099] disabled:opacity-50"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Try again
          </button>
        </div>
      )}

      {!answer && !error && (
        <p
          role="status"
          className="w-fit animate-pulse rounded-2xl rounded-bl-md bg-[#F4F6F8] px-3.5 py-2.5 text-sm text-[#000000]/75"
        >
          Checking...
        </p>
      )}

      {answer && (
        <div className="space-y-2.5">
          <div
            className="rounded-2xl rounded-bl-md bg-[#F4F6F8] px-3.5 py-2.5"
            lang={message.language}
            dir="auto"
          >
            <p className="whitespace-pre-line break-words text-sm leading-relaxed text-[#000000]">
              {answer.text}
            </p>
            {answer.note && (
              <p className="mt-1.5 text-[11px] leading-snug text-[#000000]/65">
                {answer.note}
              </p>
            )}
          </div>
          <AnswerBlocks blocks={answer.blocks} onOpenPage={onOpenPage} />
          {actionCard}

          {!message.action && (
            <div className="-ml-1.5 !mt-1 flex flex-wrap items-center">
              {canRead && (
                <button type="button" onClick={onRead} className={toolClass}>
                  {isReading ? (
                    <Square className="h-3.5 w-3.5" />
                  ) : (
                    <Volume2 className="h-3.5 w-3.5" />
                  )}
                  {isReading ? "Stop" : "Listen"}
                </button>
              )}
              <button
                type="button"
                onClick={() => copy(answer.text)}
                className={toolClass}
              >
                {copied ? (
                  <Check className="h-3.5 w-3.5 text-[#008000]" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                {copied ? "Copied" : "Copy"}
              </button>
              {/* Private spends should not be sent on by mistake */}
              {!answer.hasPrivate && (
                <a
                  href={buildWhatsAppUrl(`${question}\n${answer.text}`)}
                  target="_blank"
                  rel="noreferrer"
                  className={toolClass}
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  WhatsApp
                </a>
              )}
            </div>
          )}

          {isLast && answer.followUps.length > 0 && (
            <div data-amounts="show" className="!mt-1 flex flex-wrap gap-2">
              {answer.followUps.map((followUp, i) => (
                <button
                  key={followUp}
                  type="button"
                  disabled={isBusy}
                  onClick={() => onAsk(followUp)}
                  dir="auto"
                  className="min-h-[40px] rounded-2xl border border-[#D1D5DB] bg-[#FFFFFF] px-3 py-1.5 text-left text-xs font-medium text-[#390099] hover:bg-[#390099]/10 disabled:opacity-50"
                >
                  {answer.followUpLabels?.[i] ?? followUp}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </article>
  );
}
