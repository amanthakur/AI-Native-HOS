import { create } from "zustand";
import { answer } from "@/lib/assistant/answer";
import { makeContext } from "@/lib/assistant/context";
import type { Memory, Reply } from "@/lib/assistant/types";
import { useDb } from "./db";
import { getSession } from "./session";

export type Outcome = { state: "approved" | "rejected" | "failed" | "undone"; message: string };
export type Turn = { id: number; ask: string; /** How many of the reading steps have finished. */ step: number; reply: Reply; done: boolean; outcomes: Record<string, Outcome> };

type AssistantState = {
  open: boolean;
  turns: Turn[];
  memory: Memory;
  setOpen: (open: boolean) => void;
  /** Answers a message in the panel. Resolves when the answer is on screen. */
  ask: (text: string) => Promise<Reply | undefined>;
  settle: (turn: number, proposal: string, outcome: Outcome) => void;
  clear: () => void;
};

const STEP = 420;
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));
let next = 0;

// Kept in memory only. A conversation can name patients, so it is never written to the browser's storage.
export const useAssistant = create<AssistantState>()((set, get) => ({
  open: false, turns: [], memory: {},
  setOpen: (open) => set({ open }),
  clear: () => set({ turns: [], memory: {} }),
  settle: (id, proposal, outcome) => set((s) => ({ turns: s.turns.map((t) => (t.id === id ? { ...t, outcomes: { ...t.outcomes, [proposal]: outcome } } : t)) })),
  async ask(text) {
    const session = getSession();
    if (!session || !text.trim() || get().turns.at(-1)?.done === false) return undefined;
    const id = ++next;
    let reply: Reply;
    try {
      reply = answer(text, makeContext(session, useDb.getState()), get().memory);
    } catch {
      reply = { text: "Something went wrong while I read the records. Nothing was changed. Try again, or open the page yourself.", read: [] };
    }
    const change = (patch: Partial<Turn>) => set((s) => ({ turns: s.turns.map((t) => (t.id === id ? { ...t, ...patch } : t)) }));
    set((s) => ({ open: true, turns: [...s.turns, { id, ask: text.trim(), step: 0, reply, done: false, outcomes: {} }] }));
    for (let i = 0; i < reply.read.length; i++) { await wait(STEP); change({ step: i + 1 }); }
    await wait(reply.read.length ? 120 : 260);
    if (!get().turns.some((t) => t.id === id)) return undefined;
    change({ done: true });
    set({ memory: reply.memory ?? {} });
    return reply;
  },
}));
