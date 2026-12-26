"use client";

import { BrandMark } from "@/components/layout/brand";
import { HospitalLogo } from "@/components/layout/hospital-logo";
import { useLookup, useSettings } from "@/hooks/use-data";
import { invoiceDue, invoicePaid, invoiceTotal } from "@/lib/billing";
import { filmOf, labRows, type RecordFile } from "@/lib/records";
import { fmtDate, fmtDateTime, inr, plural } from "@/lib/utils/format";
import type { Patient } from "@/types";

export const sample = (src: string) => `${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/samples/${src}`;
export type Who = Pick<Patient, "id" | "name"> & Partial<Pick<Patient, "age" | "gender" | "phone" | "branchId">>;

const TITLES: Record<RecordFile["kind"], string> = { scan: "X-ray report", report: "Laboratory report", prescription: "Prescription", bill: "Bill of supply" };

/** One A4 page, 794 by 1123 pixels. It is always white, as it would be from a printer. */
export function Paper({ file: f, patient: p }: { file: RecordFile; patient: Who }) {
  const { hospital, billing } = useSettings();
  const branch = useLookup("branches")(f.invoice?.branchId ?? p.branchId);
  const kind = f.document?.sample;
  const title = kind === "visit-summary" ? "Visit summary" : kind === "referral" ? "Referral letter" : kind === "ecg" ? "ECG report" : f.kind === "bill" ? "Bill" : TITLES[f.kind];
  const facts: [string, string | undefined][] = [["Patient", p.name], ["Patient ID", p.id], ["Age and gender", p.age ? `${p.age}, ${p.gender}` : undefined], [f.kind === "bill" ? "Bill number" : "File number", f.id], ["Date", fmtDate(f.date)], ["Branch", branch?.name]];
  return (
    <article className="paper-a4">
      <header>
        <HospitalLogo size={52} plain />
        <div><strong>{hospital.name}</strong><span>{branch ? [branch.address, !branch.address.includes(branch.city) && branch.city].filter(Boolean).join(", ") : hospital.address}</span><span>{hospital.phone}, {hospital.email}</span></div>
        <h2>{title}</h2>
      </header>
      <dl>{facts.filter(([, v]) => v).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
      <Body file={f} patient={p} />
      <footer>
        <p><strong>Demo sample, not a real medical record.</strong> The person, the numbers and the names on this page are made up.</p>
        {f.kind === "bill" && <p>{billing.footer}</p>}
        <p className="paper-a4__made"><BrandMark size={16} />Made with Hospital OS</p>
      </footer>
    </article>
  );
}

function Body({ file: f, patient: p }: { file: RecordFile; patient: Who }) {
  const film = filmOf(f);
  if (f.invoice) return <Bill file={f} />;
  if (f.note) return <Prescription file={f} />;
  if (film) return (
    <>
      <h3>{film.part} X-ray</h3>
      <p>{film.view}</p>
      {/* eslint-disable-next-line @next/next/no-img-element -- a static export has no image server */}
      <img className="paper-a4__film" src={sample(film.src)} alt={`Drawn sample of a ${film.part.toLowerCase()} X-ray`} />
      <h4>What the picture shows</h4>
      <ul>{film.findings.map((x) => <li key={x}>{x}</li>)}</ul>
      <h4>Summary</h4>
      <p>{film.summary}</p>
      <p className="paper-a4__small">The picture is drawn by a computer from simple shapes. It is not an X-ray of a person, and the text is example wording.</p>
      <Sign name="Radiology desk" role="Example signature" />
    </>
  );
  if (!f.document) return null;
  const rows = labRows(f.document, p.gender === "Female");
  if (rows.length) return (
    <>
      <h3>{f.title}</h3>
      <table>
        <thead><tr><th scope="col">Test</th><th scope="col">Result</th><th scope="col">Unit</th><th scope="col">Usual range</th></tr></thead>
        <tbody>{rows.map((r) => <tr key={r.test} data-flag={r.flag}><th scope="row">{r.test}</th><td>{r.value}{r.flag && <em>{r.flag}</em>}</td><td>{r.unit}</td><td>{r.range}</td></tr>)}</tbody>
      </table>
      <p className="paper-a4__small">“High” and “Low” only say that a number is outside the range printed beside it. Ranges differ between laboratories. A doctor says what a result means for you.</p>
      <Sign name="Laboratory desk" role="Example signature" />
    </>
  );
  if (f.document.sample === "ecg") return (
    <>
      <h3>ECG, twelve leads</h3>
      <p>25 mm a second, 10 mm for one millivolt</p>
      <Tracing />
      <dl className="paper-a4__facts"><div><dt>Heart rate</dt><dd>75 a minute</dd></div><div><dt>PR interval</dt><dd>160 ms</dd></div><div><dt>QRS duration</dt><dd>90 ms</dd></div><div><dt>Rhythm</dt><dd>Regular</dd></div></dl>
      <p className="paper-a4__small">The lines are drawn by a formula. They were not measured on a person.</p>
      <Sign name="Cardiology desk" role="Example signature" />
    </>
  );
  if (f.document.sample === "visit-summary") return (
    <>
      <h3>Your visit in short</h3>
      <h4>Why you came</h4><p>Yearly health check.</p>
      <h4>What was done</h4><ul><li>Blood pressure, pulse, temperature and oxygen were measured.</li><li>A blood count was sent to the laboratory.</li></ul>
      <h4>What comes next</h4><ul><li>Bring your earlier reports to the next visit.</li><li>Call the front desk if you want to move the visit.</li></ul>
      <p className="paper-a4__small">This page holds example wording. It is not medical advice.</p>
      <Sign name="Front desk" role="Example signature" />
    </>
  );
  if (f.document.sample === "referral") return (
    <>
      <h3>To the Cardiology department</h3>
      <p>Dear colleague,</p>
      <p>Thank you for seeing {p.name}. I would value your opinion after the routine review. Earlier reports are in the same file.</p>
      <p>The patient has been told that you will arrange the next visit.</p>
      <p>With regards,</p>
      <Sign name="Internal Medicine desk" role="Example signature" />
    </>
  );
  return (
    <>
      <h3>{f.title}</h3>
      <p>This file is not in this browser. The demo keeps added files only in the browser where they were added. A real hospital would keep them in private storage.</p>
    </>
  );
}

const Sign = ({ name, role }: { name: string; role: string }) => <div className="paper-a4__sign"><strong>{name}</strong><span>{role}</span></div>;

function Prescription({ file: f }: { file: RecordFile }) {
  const doctor = useLookup("doctors")(f.note!.doctorId);
  const n = f.note!;
  return (
    <>
      <h3><span className="paper-a4__rx" aria-hidden="true">℞</span>{doctor?.name ?? "Doctor"}</h3>
      <p>{[doctor?.qualification, doctor?.specialization].filter(Boolean).join(", ")}</p>
      <table>
        <thead><tr><th scope="col">Medicine</th><th scope="col">How to take it</th><th scope="col">For</th></tr></thead>
        <tbody>{n.medicines.map((m, i) => <tr key={i}><th scope="row">{m.name}</th><td>{m.dose}</td><td>{plural(m.days, "day")}</td></tr>)}</tbody>
      </table>
      <h4>Note</h4><p>{n.text}</p>
      {n.followUpOn && <><h4>Come back on</h4><p>{fmtDate(n.followUpOn)}</p></>}
      <p className="paper-a4__small">Do not buy or take medicines from this sample page. Ask your doctor before you change how you take a medicine.</p>
      <Sign name={doctor?.name ?? "Doctor"} role="Example signature" />
    </>
  );
}

function Bill({ file: f }: { file: RecordFile }) {
  const i = f.invoice!;
  const { billing } = useSettings();
  const [total, paid, due] = [invoiceTotal(i), invoicePaid(i), invoiceDue(i)];
  return (
    <>
      <table className="paper-a4__bill">
        <thead><tr><th scope="col">For</th><th scope="col">Quantity</th><th scope="col">Rate</th><th scope="col">Amount</th></tr></thead>
        <tbody>{i.items.map((x, n) => <tr key={n}><th scope="row">{x.description}<small>{x.kind}</small></th><td>{x.quantity}</td><td>{inr(x.rate)}</td><td>{inr(x.quantity * x.rate)}</td></tr>)}</tbody>
      </table>
      <dl className="paper-a4__sum">
        {i.discount > 0 && <div><dt>Discount</dt><dd>−{inr(i.discount)}</dd></div>}
        {!!i.credits && <div><dt>Refunded</dt><dd>−{inr(i.credits)}</dd></div>}
        <div><dt>Total</dt><dd>{inr(total)}</dd></div>
        <div><dt>Paid</dt><dd>{inr(paid)}</dd></div>
        <div data-big=""><dt>{due ? "To pay" : "Balance"}</dt><dd>{inr(due)}</dd></div>
      </dl>
      <p className="paper-a4__stamp" data-paid={due ? undefined : ""}>{due ? `Pay by ${fmtDate(i.dueDate)}` : "Paid in full"}</p>
      {i.payments.length > 0 && <><h4>Payments</h4><ul>{i.payments.map((x) => <li key={x.id}>{inr(x.amount)} by {x.method}, {fmtDateTime(x.at)}{x.reference ? `, reference ${x.reference}` : ""}</li>)}</ul></>}
      {due > 0 && billing.upiId && billing.methods.includes("UPI") && <p>At any counter, or by UPI to {billing.upiId} (demo, do not pay).</p>}
    </>
  );
}

/* ---------- ECG ---------- */

/** One heartbeat as five bumps: position in the beat, height in millivolts, width. */
const WAVES: [at: number, height: number, width: number][] = [[0.2, 0.13, 0.026], [0.345, -0.09, 0.009], [0.37, 1.05, 0.0105], [0.395, -0.2, 0.0105], [0.62, 0.28, 0.045]];
/** How strongly each lead sees each bump. */
const LEADS: [name: string, p: number, q: number, r: number, s: number, t: number][] = [
  ["I", 0.7, 0.8, 0.62, 0.5, 0.75], ["aVR", -0.9, -0.6, -0.72, -0.4, -0.85], ["V1", 0.4, 0, 0.2, 4.2, -0.35], ["V4", 0.8, 0.8, 1.35, 1.6, 1.3],
  ["II", 1, 1, 0.98, 0.7, 1], ["aVL", 0.3, 0.9, 0.3, 0.5, 0.35], ["V2", 0.6, 0, 0.42, 5.2, 1.25], ["V5", 0.8, 1, 1.3, 0.9, 1.1],
  ["III", 0.4, 0.6, 0.42, 0.8, 0.35], ["aVF", 0.8, 0.8, 0.7, 0.7, 0.7], ["V3", 0.7, 0.3, 0.82, 3.6, 1.45], ["V6", 0.8, 1, 0.98, 0.4, 0.85],
];
const MM = 2.7; // one small square, in the drawing's units
function line(k: number[], seconds: number, offset: number) {
  const points: string[] = [];
  for (let i = 0; i <= seconds * 200; i++) {
    const t = i / 200;
    const beat = ((t + offset) % 0.8) / 0.8;
    const mv = WAVES.reduce((n, [at, h, w], j) => n + k[j] * h * Math.exp(-(((beat - at) / w) ** 2) / 2), 0);
    points.push(`${(t * 25 * MM).toFixed(1)} ${(-mv * 10 * MM).toFixed(1)}`);
  }
  return `M${points.join("L")}`;
}
function Tracing() {
  const [w, h] = [250 * MM, 118 * MM];
  return (
    <svg className="paper-a4__ecg" viewBox={`0 0 ${w} ${h}`} role="img" aria-label="Drawn sample of a twelve-lead ECG with a regular rhythm">
      <defs>
        <pattern id="ecg-mm" width={MM} height={MM} patternUnits="userSpaceOnUse"><path d={`M${MM} 0H0V${MM}`} fill="none" stroke="#f6cfd0" strokeWidth=".35" /></pattern>
        <pattern id="ecg-5mm" width={MM * 5} height={MM * 5} patternUnits="userSpaceOnUse"><rect width={MM * 5} height={MM * 5} fill="url(#ecg-mm)" /><path d={`M${MM * 5} 0H0V${MM * 5}`} fill="none" stroke="#eda6a8" strokeWidth=".6" /></pattern>
      </defs>
      <rect width={w} height={h} fill="#fffafa" /><rect width={w} height={h} fill="url(#ecg-5mm)" />
      {LEADS.map(([name, ...k], i) => {
        const [col, r] = [i % 4, Math.floor(i / 4)];
        return <g key={name} transform={`translate(${col * 62.5 * MM} ${(18 + r * 28) * MM})`}><path className="ecg-line" d={line(k, 2.5, col * 2.5)} /><text x="4" y={-11 * MM}>{name}</text></g>;
      })}
      <g transform={`translate(0 ${104 * MM})`}><path className="ecg-line" d={line([1, 1, 0.98, 0.7, 1], 10, 0)} /><text x="4" y={-11 * MM}>II</text></g>
    </svg>
  );
}
