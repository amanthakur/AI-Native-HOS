import { describe, expect, it } from "vitest";
import { oneHospital } from "@/lib/permissions/scope";
import { createDataset } from "@/lib/mock-data";
import { dayState, freeSlots, slotProblem, slotsFor } from "@/lib/scheduling";
import { addDays, today, toMinutes } from "@/lib/utils/dates";

const db = oneHospital(createDataset(), "HSP-1");
const tomorrow = addDays(today(), 1);
const sharma = db.doctors[2];

describe("demo data", () => {
  it("has the promised number of records, with 8 supplies beside the 20 medicines", () => {
    const { branches, doctors, departments, patients, appointments, products, staff, conversations, activities, invoices, agents } = db;
    expect([branches, doctors, departments, patients, appointments, products, staff, conversations, activities, invoices, agents].map((x) => x.length)).toEqual([3, 15, 8, 100, 50, 28, 15, 20, 10, 15, 7]);
  });
  it("never books a doctor twice, outside hours or on a day off, on any weekday", () => {
    for (let i = 0; i < 7; i++) {
      const now = new Date(Date.now() + i * 864e5);
      const set = oneHospital(createDataset(now), "HSP-1");
      const seen = new Set<string>();
      expect(set.appointments).toHaveLength(50);
      for (const a of set.appointments) {
        const d = set.doctors.find((x) => x.id === a.doctorId)!;
        const key = `${a.doctorId} ${a.date} ${a.time}`;
        expect(seen.has(key), key).toBe(false);
        seen.add(key);
        expect(dayState(d, a.date).open).toBe(true);
        expect(toMinutes(a.time)).toBeGreaterThanOrEqual(toMinutes(d.start));
      }
    }
  });
  it("gives every patient their own name and number", () => {
    expect(new Set(db.patients.map((p) => p.name)).size).toBe(100);
    expect(new Set(db.patients.map((p) => p.phone)).size).toBe(100);
  });
});

describe("slots", () => {
  it("marks booked and break slots", () => {
    const slots = slotsFor(sharma, tomorrow, db.appointments);
    expect(slots.find((s) => s.time === "10:00")?.state).toBe("booked");
    expect(slots.find((s) => s.time === "13:00")?.state).toBe("break");
    expect(slotProblem(sharma, tomorrow, "10:00", db.appointments)).toMatch(/taken/);
  });
  it("frees a slot when its visit is cancelled, or is the one being moved", () => {
    const cancelled = db.appointments.map((a) => (a.time === "10:00" && a.doctorId === sharma.id ? { ...a, status: "Cancelled" as const } : a));
    expect(slotProblem(sharma, tomorrow, "10:00", cancelled)).toBeUndefined();
    expect(slotProblem(sharma, tomorrow, "10:00", db.appointments, db.appointments[0].id)).toBeUndefined();
  });
  it("offers nothing on leave or in the past", () => {
    const onLeave = { ...sharma, leaves: [{ id: "x", from: tomorrow, to: tomorrow, reason: "" }] };
    expect(freeSlots(onLeave, tomorrow, [])).toHaveLength(0);
    expect(freeSlots(sharma, addDays(today(), -1), [])).toHaveLength(0);
  });
});
