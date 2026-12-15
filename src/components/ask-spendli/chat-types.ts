import { createRecordId } from "@/lib/add-spend-helpers";
import type { AskAction, AskResponse } from "@/lib/ask-spendli/types";

/** What happened to the "please check this" card under an answer. */
export interface ActionState {
  /** Made once, so tapping Save again can never add something twice */
  ids: { main: string; items: string[] };
  action: AskAction;
  status: "waiting" | "done" | "cancelled";
  message: string;
}

export interface ChatMessage {
  id: string;
  question: string;
  answer: AskResponse | null;
  error: string | null;
  action: ActionState | null;
  language: string;
}

const MAX_MESSAGES = 30;

const chatKey = (profileId: string) => `spendli_ask_chat_${profileId}`;

/** Used on sign out, so the next person on this phone cannot read it. */
export const forgetChat = (profileId: string) => storeChat(profileId, []);

export function newActionState(answer: AskResponse): ActionState | null {
  const block = answer.blocks.find((b) => b.type === "action");
  if (block?.type !== "action") return null;
  const { action } = block;
  return {
    ids: {
      main: createRecordId(),
      items:
        action.kind === "bring_home"
          ? action.items.map(() => createRecordId())
          : [],
    },
    action,
    status: "waiting",
    message: "",
  };
}

/** The chat stays while the app is open in this browser tab. */
export function loadChat(profileId: string): ChatMessage[] {
  try {
    const saved = JSON.parse(
      window.sessionStorage.getItem(chatKey(profileId)) ?? "[]"
    ) as ChatMessage[];
    return Array.isArray(saved) ? saved.filter((m) => m.answer || m.error) : [];
  } catch {
    return [];
  }
}

export function storeChat(profileId: string, messages: ChatMessage[]) {
  try {
    if (messages.length) {
      window.sessionStorage.setItem(
        chatKey(profileId),
        JSON.stringify(messages.slice(-MAX_MESSAGES))
      );
    } else {
      window.sessionStorage.removeItem(chatKey(profileId));
    }
  } catch {
    // The chat still works, it just will not be remembered
  }
}
