import type { IconSource } from "neev";
import { answer, suggestions } from "./answer";
import type { AssistantContext } from "./context";
import type { Memory, Proposal } from "./types";

// What the assistant would do with the words so far. It reads the same rules as the answer and changes nothing,
// so people see that they were understood before they press Enter.

export type Sense = { kind: "do" | "look" | "ask" | "no"; icon: IconSource; title: string; parts: string[]; tries?: string[] };

const plain = (s: string) => s.replace(/\*\*/g, "").replace(/\s+/g, " ").trim();
const TRY = ["Tell me about", "Book", "Move", "Write a note for", "Record vitals for", "Who is free tomorrow?", "Who is waiting?", "What is overdue?", "What is low in stock?", "Write a daily report"];

export function understand(text: string, c: AssistantContext, memory: Memory): Sense | undefined {
  const said = text.trim();
  if (said.length < 4 || said.includes("@")) return undefined;
  const r = answer(said, c, memory);
  const first = plain(r.text);
  if (/^I did not understand/.test(first)) {
    const words = said.toLowerCase().split(/\s+/);
    const all = [...suggestions(c), ...TRY.filter((t) => t.endsWith("?") || t.endsWith("report"))];
    const tries = [...new Set(all)].filter((s) => words.some((w) => w.length > 2 && s.toLowerCase().includes(w)) && !/not understand|does not include/.test(answer(s, c).text)).slice(0, 3);
    return tries.length ? { kind: "ask", icon: "search", title: "Did you mean", parts: [], tries } : undefined;
  }
  if (/does not include that/.test(first)) return { kind: "no", icon: "lock", title: "Not part of your role", parts: [] };
  if (/^I can’t (advise|give medical)/.test(first)) return { kind: "no", icon: "alert", title: "No medical advice", parts: r.view ? ["I will show the record instead"] : [] };
  if (/^I can’t find/.test(first)) return { kind: "ask", icon: "search", title: "No such name yet", parts: [] };
  const plans = (r.blocks ?? []).flatMap((b): Proposal[] => (b.kind === "proposal" ? [b.proposal] : []));
  if (plans.length === 1) return { kind: "do", icon: "check-circle", title: plans[0].title, parts: [...plans[0].facts].sort((a, b) => Number(/^(When|To|Due)$/.test(b[0])) - Number(/^(When|To|Due)$/.test(a[0]))).map(([, v]) => (v.startsWith("Dr. ") ? v.split(",")[0] : v)).filter((v) => v && v.length < 44).slice(0, 3) };
  if (plans.length) return { kind: "do", icon: "check-circle", title: `${plans.length} things to decide`, parts: plans.slice(0, 2).map((p) => p.title) };
  if (r.go) return { kind: "look", icon: "arrow-right", title: first.replace(/\.$/, ""), parts: [] };
  if (!r.read.length || (!r.blocks?.length && /^(Who|Which|What|When)\b.*\?/.test(first))) return { kind: "ask", icon: "chat", title: "I will ask one more thing", parts: first.length < 70 ? [first] : [] };
  return { kind: "look", icon: "eye", title: "I will look it up", parts: r.read.slice(0, 2) };
}
