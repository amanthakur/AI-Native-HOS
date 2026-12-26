import { api, audit, ForbiddenError, system } from "@/lib/api";
import type { ReportKind } from "@/lib/report-kinds";
import { dropFile, fileType, keepFile, MAX_FILE } from "@/lib/files";
import { useDb } from "@/store/db";
import { getSession } from "@/store/session";
import { today } from "@/lib/utils/dates";
import type { ISODate, PatientDocument } from "@/types";

// Reports that people add. Patients add to their own record and can take back only what they added themselves.

export type NewReport = { kind: ReportKind; lab?: string; testedOn?: ISODate; note?: string; files: File[] };

const documentsOf = (id: string) => useDb.getState().patients.find((p) => p.id === id)?.documents ?? [];

/** The patient path does not go through "may edit patients": it checks that the record is their own, and changes nothing else in it. */
async function save(patientId: string, change: (list: PatientDocument[]) => PatientDocument[]) {
  const session = getSession();
  const documents = change(documentsOf(patientId));
  if (session?.base !== "patient") return api.patients.update(patientId, { documents });
  if (!session.can("portal.add_reports") || session.user.patientId !== patientId) throw new ForbiddenError("You can add reports only to your own record.");
  return system.patients.update(patientId, { documents });
}

export async function addReports(patientId: string, r: NewReport) {
  const mine = getSession()?.base === "patient";
  const odd = r.files.find((f) => !fileType(f) || f.size > MAX_FILE);
  if (odd) throw new Error(`${odd.name} can't be added. Use a PDF, a photo or a video of up to 50 MB.`);
  const stamp = Date.now();
  const added = r.files.map((f, i): PatientDocument => ({
    id: `D-${stamp}-${i}`, name: r.files.length > 1 ? `${r.kind} ${i + 1}` : r.kind, kind: fileType(f) === "video" ? "Video" : fileType(f) === "pdf" ? "PDF" : "Photo",
    size: f.size, uploadedOn: today(), scan: r.kind === "X-ray or scan" || undefined, from: mine ? "patient" : "staff", lab: r.lab || undefined, testedOn: r.testedOn || undefined, note: r.note || undefined,
  }));
  const saved: string[] = [];
  try {
    for (const [i, d] of added.entries()) { await keepFile(d.id, r.files[i]); saved.push(d.id); }
    await save(patientId, (list) => [...added, ...list]);
  } catch (error) {
    // All or nothing: no file without a record, and no record without a file.
    await Promise.all(saved.map(dropFile));
    throw error;
  }
  void audit(mine ? "Added own report" : "Added a patient file", added.map((d) => d.id).join(", "), "Access");
  return added;
}

/** Hospital reports stay. A patient takes back their own files, staff the ones staff added. */
export const removable = (d: PatientDocument, patient: boolean) => !d.sample && (patient ? d.from === "patient" : d.from !== "patient");

/** Returns the way back. */
export async function removeReport(patientId: string, d: PatientDocument) {
  if (!removable(d, getSession()?.base === "patient")) throw new ForbiddenError("Only the person who added this file can remove it.");
  await save(patientId, (list) => list.filter((x) => x.id !== d.id));
  const file = await dropFile(d.id);
  return async () => {
    if (file) await keepFile(d.id, file);
    await save(patientId, (list) => [d, ...list]);
  };
}

/** The first doctor to open a file the patient added. The patient sees who it was. A nurse who looks does not count, so it stays new for the doctor. */
export async function markSeen(patientId: string, id: string) {
  const session = getSession();
  const d = documentsOf(patientId).find((x) => x.id === id);
  if (session?.base !== "doctor" || d?.from !== "patient" || d.seen) return;
  await api.patients.update(patientId, { documents: documentsOf(patientId).map((x) => (x.id === id ? { ...x, seen: { by: session.user.name, at: new Date().toISOString() } } : x)) });
}
