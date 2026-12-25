import { invoiceDue, invoiceTotal } from "@/lib/billing";
import { addDays, toISO, today } from "@/lib/utils/dates";
import { inr, plural } from "@/lib/utils/format";
import type { ConsultationNote, Doctor, Invoice, ISODate, Patient, PatientDocument, SampleId } from "@/types";

// Everything on file for one patient, as one list: films, reports, prescriptions and bills.
// Callers pass only the lists this person may see, so nothing appears here that the rest of the app would hide.

export type FileKind = "scan" | "report" | "prescription" | "bill";
export type RecordFile = {
  id: string; kind: FileKind; title: string; date: ISODate; detail: string;
  document?: PatientDocument; note?: ConsultationNote; invoice?: Invoice;
};

export const FILMS: Partial<Record<SampleId, { src: string; part: string; view: string; findings: string[]; summary: string }>> = {
  "chest-a": { src: "chest-a.jpg", part: "Chest", view: "One view, back to front", findings: ["Both lungs are clear.", "The heart is of normal size.", "No fluid around the lungs.", "Ribs and collar bones look normal."], summary: "No abnormality seen." },
  "chest-b": { src: "chest-b.jpg", part: "Chest", view: "One view, back to front", findings: ["Both lungs are clear.", "The heart is of normal size.", "The patient breathed in a little less than usual."], summary: "No abnormality seen." },
  hand: { src: "hand.jpg", part: "Left hand", view: "One view, from the back of the hand", findings: ["No break in any bone.", "Joints are evenly spaced.", "Soft tissue looks normal."], summary: "No fracture seen." },
  knee: { src: "knee.jpg", part: "Right knee", view: "One view, front to back", findings: ["No break in any bone.", "The gap between the bones is kept on both sides."], summary: "No fracture seen." },
};
export const filmOf = (f: RecordFile | undefined) => (f?.document?.sample ? FILMS[f.document.sample] : undefined);

const day = (iso: string) => toISO(new Date(iso));
const newest = (a: { date: string }, b: { date: string }) => b.date.localeCompare(a.date);

export function recordsOf({ patient, notes = [], invoices = [], doctors }: { patient?: Patient; notes?: ConsultationNote[]; invoices?: Invoice[]; doctors: Pick<Doctor, "id" | "name">[] }): RecordFile[] {
  return [
    ...(patient?.documents ?? []).map((d): RecordFile => ({ id: d.id, kind: d.kind === "X-ray" || d.kind === "Image" ? "scan" : "report", title: d.name, date: d.uploadedOn, detail: d.kind, document: d })),
    ...notes.filter((n) => n.medicines.length).map((n): RecordFile => ({ id: `RX-${n.id}`, kind: "prescription", title: "Prescription", date: day(n.at), detail: `${doctors.find((d) => d.id === n.doctorId)?.name ?? "A doctor"}, ${plural(n.medicines.length, "medicine")}`, note: n })),
    ...invoices.map((i): RecordFile => ({ id: i.id, kind: "bill", title: `Bill: ${i.items.at(-1)?.description ?? i.id}`, date: i.date, detail: !invoiceDue(i) ? `${inr(invoiceTotal(i))}, paid` : invoiceDue(i) === invoiceTotal(i) ? `${inr(invoiceDue(i))} to pay` : `${inr(invoiceTotal(i))}, ${inr(invoiceDue(i))} to pay`, invoice: i })),
  ].sort(newest);
}

/** Older films of the same part of the body, for looking at two side by side. */
export const comparable = (files: RecordFile[], f: RecordFile) => files.filter((x) => x.id !== f.id && filmOf(x) && filmOf(x)?.part === filmOf(f)?.part);

export type MedicineLine = { id: string; name: string; dose: string; from: ISODate; to?: ISODate; now: boolean; by?: string };

/** What the patient takes now and what they were given before, newest first. */
export function medicinesOf(patient: Patient, notes: ConsultationNote[], doctors: Pick<Doctor, "id" | "name">[], on = today()): MedicineLine[] {
  const given = notes.flatMap((n) => n.medicines.map((m, i): MedicineLine => {
    const [from, to] = [day(n.at), addDays(day(n.at), Math.max(0, m.days - 1))];
    return { id: `${n.id}-${i}`, name: m.name, dose: m.dose, from, to, now: to >= on, by: doctors.find((d) => d.id === n.doctorId)?.name };
  }));
  const regular = patient.medications.map((m): MedicineLine => ({ id: m.id, name: m.name, dose: m.dose, from: m.since, now: true }));
  return [...regular, ...given].sort((a, b) => Number(b.now) - Number(a.now) || b.from.localeCompare(a.from));
}

/* ---------- Sample laboratory values ---------- */

export type LabRow = { test: string; value: string; unit: string; range: string; flag?: "High" | "Low" };

/** The same file always shows the same numbers. */
function numbers(id: string) {
  let h = 2166136261;
  for (const ch of id) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return (low: number, high: number) => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h ^= h >>> 13;
    return low + ((h >>> 0) / 4294967296) * (high - low);
  };
}
const row = (test: string, v: number, unit: string, low: number | undefined, high: number | undefined, digits = 1): LabRow => {
  const n = Number(v.toFixed(digits));
  const show = (x: number) => x.toLocaleString("en-IN", { maximumFractionDigits: 2 });
  return { test, value: v.toLocaleString("en-IN", { minimumFractionDigits: digits, maximumFractionDigits: digits }), unit, range: low === undefined ? `Below ${show(high!)}` : high === undefined ? `Above ${show(low)}` : `${show(low)} to ${show(high)}`, flag: high !== undefined && (low === undefined ? n >= high : n > high) ? "High" : low !== undefined && n < low ? "Low" : undefined };
};

export function labRows(d: PatientDocument, female: boolean): LabRow[] {
  const at = numbers(d.id + d.sample);
  switch (d.sample) {
    case "blood-count": {
      // The red cell figures depend on each other, so three are drawn and the rest are worked out.
      const hb = female ? at(11.4, 14.4) : at(13.2, 16.4), mch = at(27.6, 31), mchc = at(32, 34);
      const red = (hb * 10) / mch, packed = (hb * 100) / mchc;
      return [
        row("Haemoglobin", hb, "g/dL", female ? 12 : 13, female ? 15 : 17), row("Red blood cells", red, "million/µL", female ? 3.8 : 4.5, female ? 4.8 : 5.5, 2), row("Packed cell volume", packed, "%", female ? 36 : 40, female ? 46 : 50),
        row("MCV", (packed * 10) / red, "fL", 83, 101), row("MCH", mch, "pg", 27, 32), row("MCHC", mchc, "g/dL", 31.5, 34.5),
        row("White blood cells", Math.round(at(52, 104)) * 100, "/µL", 4000, 10000, 0), row("Platelets", at(1.8, 3.6), "lakh/µL", 1.5, 4.1, 2),
      ];
    }
    case "lipids": {
      const hdl = at(42, 60), fats = at(95, 172), ldl = at(88, 128), rest = fats / 5;
      return [row("Total cholesterol", Math.round(hdl) + Math.round(ldl) + Math.round(rest), "mg/dL", undefined, 200, 0), row("HDL cholesterol", hdl, "mg/dL", female ? 50 : 40, undefined, 0), row("LDL cholesterol", ldl, "mg/dL", undefined, 100, 0), row("VLDL cholesterol", rest, "mg/dL", undefined, 30, 0), row("Triglycerides", fats, "mg/dL", undefined, 150, 0)];
    }
    case "thyroid":
      return [row("T3, total", at(92, 170), "ng/dL", 80, 200, 0), row("T4, total", at(6, 11.5), "µg/dL", 5.1, 14.1), row("TSH", at(0.9, 4.4), "µIU/mL", 0.27, 4.2, 2)];
    case "sugar":
      return [row("Glucose, fasting", at(82, 106), "mg/dL", 70, 100, 0), row("Glucose, two hours after food", at(104, 146), "mg/dL", undefined, 140, 0), row("HbA1c", at(5, 5.9), "%", undefined, 5.7)];
    default:
      return [];
  }
}

/** Files added in this visit, kept in memory so they can be opened until the page reloads. */
export const openedHere = new Map<string, { url: string; pdf: boolean }>();
