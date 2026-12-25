import { describe, expect, it } from "vitest";
import { gist, inOrder, laneOf, topicOf, waitingSince } from "@/lib/assistant/inbox";
import { createDataset, MAIN } from "@/lib/mock-data";
import type { Conversation } from "@/types";

const db = createDataset();
const chats = db.conversations.filter((c) => c.hospitalId === MAIN);
const by = (name: string) => chats.find((c) => c.name === name)!;
const chat = (patch: Partial<Conversation>, ...lines: [Conversation["messages"][number]["from"], string][]): Conversation => ({
  id: "C", name: "Asha Rao", phone: "+91 90000 00000", branchId: "BR-1", status: "Open", handler: "human", unread: 0,
  messages: lines.map(([from, text], i) => ({ id: String(i), from, text, at: new Date(Date.now() - (lines.length - i) * 60_000).toISOString() })), ...patch,
});

describe("the inbox", () => {
  it("puts every chat in exactly one place", () => {
    for (const c of chats) expect(["you", "ai", "done"]).toContain(laneOf(c));
    expect(laneOf(by("Divya Naik"))).toBe("you");
    expect(laneOf(by("Ananya Kulkarni"))).toBe("ai");
    expect(laneOf(by("Kabir Rao"))).toBe("done");
  });
  it("puts an emergency first, then the longest wait", () => {
    const order = inOrder(chats.filter((c) => laneOf(c) === "you"));
    expect(order[0].name).toBe("Divya Naik");
    const waits = order.slice(1).flatMap((c) => waitingSince(c) ?? []);
    expect(waits).toEqual([...waits].sort());
  });
  it("counts the wait from the first unanswered message", () => {
    const c = chat({}, ["patient", "Hi"], ["human", "Hello"], ["patient", "One question"], ["patient", "Are you there?"]);
    expect(waitingSince(c)).toBe(c.messages[2].at);
  });
  it.each(["Ok thanks", "Thank you Riya", "👍", "Great!"])("does not call “%s” waiting", (text) => {
    expect(waitingSince(chat({}, ["patient", "Is the lab open?"], ["human", "Yes"], ["patient", text]))).toBeUndefined();
  });
  it.each(["Ok we are leaving now", "Ok but when?", "Thank you, and the bill?"])("does call “%s” waiting", (text) => {
    expect(waitingSince(chat({}, ["human", "Hello"], ["patient", text]))).toBeDefined();
  });
  it("never drops a possible emergency, even after a thank you", () => {
    expect(waitingSince(chat({}, ["patient", "I have chest pain"], ["ai", "Call 112"], ["patient", "Ok thanks"]))).toBeDefined();
  });
  it("never says a chat with the AI waits for a person", () => {
    for (const c of chats.filter((x) => laneOf(x) !== "you")) expect(waitingSince(c)).toBeUndefined();
  });
  it("writes a whole line for every chat", () => {
    for (const c of chats) {
      const line = gist(c, db.appointments.find((a) => a.id === c.appointmentId), "Riya Kamble");
      expect(line, c.name).not.toMatch(/undefined|NaN/);
      expect(line).toMatch(/\.$/);
      expect(topicOf(c).label).toBeTruthy();
    }
  });
});
