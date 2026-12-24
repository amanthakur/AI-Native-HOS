import { describe, expect, it } from "vitest";
import { parseDate, parseTime, respond, type ReceptionistContext } from "@/lib/ai/receptionist";
import { deskIsOpen } from "@/lib/hours";
import { oneHospital } from "@/lib/permissions/scope";
import { createDataset } from "@/lib/mock-data";
import { addDays, today } from "@/lib/utils/dates";
import type { BookingMemory } from "@/types";

const db = oneHospital(createDataset(), "HSP-1");
const guest: ReceptionistContext = { ...db, appointments: [], patient: { phone: "+91 90000 99999", branchId: "BR-1" } };
const idle: BookingMemory = { step: "idle" };

describe("AI Receptionist", () => {
  it("books a cardiologist in the scripted conversation", () => {
    const one = respond("I want to book an appointment with a cardiologist.", idle, guest);
    expect(one.text).toBe("Certainly. Would you prefer an appointment today or tomorrow?");
    const two = respond("Tomorrow morning.", one.memory, guest);
    expect(two.text).toBe("Dr. Sharma is available at 9:00 AM and 10:00 AM. Which slot would you prefer?");
    const three = respond("10 AM.", two.memory, guest);
    expect(three.action).toEqual({ kind: "book", doctorId: "DOC-3", date: addDays(today(), 1), time: "10:00" });
    expect(typeof three.text === "function" && three.text("HOS-2027-001")).toBe("Your appointment request is confirmed. Your booking reference is HOS-2027-001.");
  });
  it("hands emergencies to a person and gives no advice", () => {
    const r = respond("my father has chest pain, which tablet should he take", idle, guest);
    expect(r.action?.kind).toBe("handoff");
    expect(r.text).toMatch(/112/);
  });
  it.each(["what dose of paracetamol should I take", "I have a fever since two days", "can you explain my report"])("does not answer “%s” with advice", (q) => {
    expect(respond(q, idle, guest).text).toMatch(/can’t give medical advice/);
  });
  it("cancels only after a yes", () => {
    const a = db.appointments[0];
    const ctx = { ...db, patient: { id: a.patientId, phone: a.phone, branchId: a.branchId } };
    const ask = respond("please cancel my appointment", idle, ctx);
    expect(ask.action).toBeUndefined();
    expect(respond("yes", ask.memory, ctx).action).toEqual({ kind: "cancel", appointmentId: a.id });
    expect(respond("no", ask.memory, ctx).action).toBeUndefined();
  });
  it("moves a visit to another day with the same doctor", () => {
    const a = db.appointments[0];
    const ctx = { ...db, patient: { id: a.patientId, phone: a.phone, branchId: a.branchId } };
    const ask = respond("can I reschedule", idle, ctx);
    const offer = respond("day after tomorrow", ask.memory, ctx);
    expect(offer.memory.doctorId).toBe(a.doctorId);
    expect(respond("first one", offer.memory, ctx).action?.kind).toBe("reschedule");
  });
  it("books in Hindi, in either script, and stays in Hindi", () => {
    for (const first of ["Mujhe dil ke doctor ko dikhana hai", "मुझे दिल के डॉक्टर को दिखाना है"]) {
      const one = respond(first, idle, guest);
      expect(one.text).toBe("Zaroor. Appointment aaj chahiye ya kal?");
      const two = respond("kal subah", one.memory, guest);
      expect(two.text).toMatch(/^Dr\. Sharma .*Kaunsa slot chahiye\?$/);
      const three = respond("10 AM", two.memory, guest);
      expect(three.action?.kind).toBe("book");
      expect(typeof three.text === "function" && three.text("X")).toMatch(/confirm ho gaya/);
    }
  });
  it("answers in English when Hindi is switched off", () => {
    const ctx = { ...guest, settings: { ...guest.settings, ai: { ...guest.settings.ai, languages: ["English"] } } };
    expect(respond("Mujhe dil ke doctor ko dikhana hai", idle, ctx).text).toMatch(/^Certainly/);
  });
  it.each(["papa ke seene mein dard hai", "सीने में दर्द है", "woh behosh hai"])("treats “%s” as an emergency", (q) => {
    const r = respond(q, idle, guest);
    expect(r.action?.kind).toBe("handoff");
    expect(r.text).toMatch(/112/);
  });
  it("knows when the front desk is open", () => {
    const { hours } = guest.settings;
    expect(deskIsOpen(hours, new Date("2026-12-28T10:00:00"))).toBe(true);
    expect(deskIsOpen(hours, new Date("2026-12-28T23:30:00"))).toBe(false);
    expect(deskIsOpen(hours, new Date("2026-12-27T15:00:00"))).toBe(false);
  });
  it("gives up after a few misses", () => {
    let memory = idle;
    let last = respond("qwerty", memory, guest);
    for (let i = 0; i < 2; i++) last = respond("qwerty", (memory = last.memory), guest);
    expect(last.action?.kind).toBe("handoff");
  });
});

describe("reading dates and times", () => {
  it("understands common ways to say them", () => {
    expect(parseDate("aaj")).toBe(today());
    expect(parseDate("kal subah")).toBe(addDays(today(), 1));
    expect(parseTime("10", ["09:00", "10:00"])).toBe("10:00");
    expect(parseTime("3 pm", ["11:00", "15:00"])).toBe("15:00");
    expect(parseTime("the second one", ["11:00", "15:00"])).toBe("15:00");
    expect(parseTime("7 pm", ["11:00", "15:00"])).toBeUndefined();
  });
});
