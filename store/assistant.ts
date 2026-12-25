import { create } from "zustand";
import { answer } from "@/lib/assistant/answer";
import { makeContext } from "@/lib/assistant/context";
import type { Memory, Reply, View } from "@/lib/assistant/types";
import { useDb } from "./db";
import { getSession } from "./session";

export type Outcome = { state: "approved" | "rejected" | "failed" | "undone"; message: string };
export type Turn = { id: number; ask: string; /** Names picked with “@”. */ names?: string[]; /** How many of the reading steps have finished. */ step: number; reply: Reply; done: boolean; outcomes: Record<string, Outcome> };
export type Chat = { id: number; title: string; at: number; turns: Turn[]; memory: Memory; /** What is open beside the chat. */ view?: View };

type AssistantState = {
  /** The narrow panel beside a page. The Ask page shows the same chat at full size. */
  open: boolean;
  chats: Chat[];
  /** The chat on screen. None means a new one, which exists from its first message. */
  current: number | null;
  setOpen: (open: boolean) => void;
  /** Answers a message in the chat on screen. `panel` opens the narrow panel for it. Resolves when the answer is shown. */
  ask: (text: string, options?: { panel?: boolean; about?: string; names?: string[] }) => Promise<Reply | undefined>;
  settle: (turn: number, proposal: string, outcome: Outcome) => void;
  start: () => void;
  pick: (chat: number) => void;
  remove: (chat: number) => void;
  show: (view: View | undefined) => void;
  /** Stops using the patient this chat is about. */
  forget: () => void;
  reset: () => void;
};

const STEP = 380;
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));
let next = 0;

const change = (chats: Chat[], id: number | null, patch: (c: Chat) => Partial<Chat>) => chats.map((c) => (c.id === id ? { ...c, ...patch(c) } : c));
const title = (text: string) => (text.length > 44 ? `${text.slice(0, 42).trimEnd()}…` : text);

// Kept in memory only. A conversation can name patients, so it is never written to the browser's storage.
export const useAssistant = create<AssistantState>()((set, get) => ({
  open: false, chats: [], current: null,
  setOpen: (open) => set({ open }),
  start: () => set({ current: null }),
  pick: (current) => set({ current }),
  remove: (id) => set((s) => ({ chats: s.chats.filter((c) => c.id !== id), current: s.current === id ? null : s.current })),
  show: (view) => set((s) => ({ chats: change(s.chats, s.current, () => ({ view })) })),
  forget: () => set((s) => ({ chats: change(s.chats, s.current, (c) => ({ memory: {}, view: c.view?.kind === "patient" ? undefined : c.view })) })),
  reset: () => set({ chats: [], current: null, open: false }),
  settle: (id, proposal, outcome) => set((s) => ({ chats: s.chats.map((c) => ({ ...c, turns: c.turns.map((t) => (t.id === id ? { ...t, outcomes: { ...t.outcomes, [proposal]: outcome } } : t)) })) })),
  async ask(text, options = {}) {
    const session = getSession();
    const before = get().chats.find((c) => c.id === get().current);
    if (!session || !text.trim() || before?.turns.at(-1)?.done === false) return undefined;
    const id = ++next;
    const chat: Chat = before ?? { id: ++next, title: title([text.trim(), ...(options.names ?? [])].join(" · ")), at: Date.now(), turns: [], memory: {} };
    const memory = options.about ? { about: options.about, picked: true } : chat.memory;
    let reply: Reply;
    try {
      reply = answer(text, makeContext(session, useDb.getState()), memory);
    } catch {
      reply = { text: "Something went wrong while I read the records. Nothing was changed. Try again, or open the page yourself.", read: [] };
    }
    const turn: Turn = { id, ask: text.trim(), names: options.names, step: 0, reply, done: false, outcomes: {} };
    set((s) => ({ open: s.open || !!options.panel, current: chat.id, chats: [{ ...chat, at: Date.now(), turns: [...chat.turns, turn] }, ...s.chats.filter((c) => c.id !== chat.id)] }));
    const update = (patch: Partial<Turn>) => set((s) => ({ chats: change(s.chats, chat.id, (c) => ({ turns: c.turns.map((t) => (t.id === id ? { ...t, ...patch } : t)) })) }));
    for (let i = 0; i < reply.read.length; i++) { await wait(STEP); update({ step: i + 1 }); }
    await wait(reply.read.length ? 120 : 260);
    if (!get().chats.some((c) => c.id === chat.id)) return undefined;
    update({ done: true });
    set((s) => ({ chats: change(s.chats, chat.id, (c) => ({ memory: { ...reply.memory, about: reply.about ?? reply.memory?.patientId ?? memory.about }, view: reply.view ?? c.view })) }));
    return reply;
  },
}));

const NONE: Turn[] = [];
/** The chat on screen, if it has started. */
export const useChat = () => useAssistant((s) => s.chats.find((c) => c.id === s.current));
export const useTurns = () => useChat()?.turns ?? NONE;
