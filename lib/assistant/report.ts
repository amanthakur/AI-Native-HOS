import { invoiceDue, paymentStatus } from "@/lib/billing";
import { isExpiring, stockStatus } from "@/lib/inventory";
import { PLAN_TASKS } from "@/lib/mock-data/platform";
import { addDays, toISO } from "@/lib/utils/dates";
import { fmtDate, fmtTime, inr, num, plural } from "@/lib/utils/format";
import type { AssistantContext } from "./context";
import { byTime, live } from "./shared";

/** A written report from the records this person may see. A section they have no permission for is left out, not shown empty. */
export function report(c: AssistantContext, week = false): { title: string; lead: string; markdown: string; read: string[]; next: string[] } {
  const from = week ? addDays(c.today, -6) : c.today;
  const span = week ? `${fmtDate(from)} to ${fmtDate(c.today)}` : fmtDate(c.today);
  const inSpan = (iso: string) => { const d = toISO(new Date(iso)); return d >= from && d <= c.today; };
  const parts: string[] = [];
  const read: string[] = [];
  const section = (title: string, lines: (string | false | undefined)[]) => parts.push(`## ${title}\n\n${lines.filter(Boolean).map((l) => `- ${l}`).join("\n")}`);
  let lead = "";

  if (c.session.base === "super_admin") {
    const all = c.list("tenants");
    const active = all.filter((t) => t.status === "Active");
    lead = `**${plural(active.length, "hospital")}** active, **${inr(active.reduce((n, t) => n + t.mrr, 0))}** a month.`;
    read.push(`Read ${plural(all.length, "hospital account")}`);
    section("Hospitals", [`${active.length} active, ${all.filter((t) => t.status === "Trial").length} on trial, ${all.filter((t) => t.status === "Onboarding").length} onboarding, ${all.filter((t) => t.status === "Suspended").length} suspended`, `Recurring revenue: ${inr(active.reduce((n, t) => n + t.mrr, 0))} a month`]);
    section("Coming up", all.filter((t) => t.status === "Trial").sort((a, b) => a.renewsOn.localeCompare(b.renewsOn)).map((t) => `${t.name}: trial ends ${fmtDate(t.renewsOn)}`));
    const near = all.filter((t) => t.aiTasks / PLAN_TASKS[t.plan] > 0.8);
    section("Usage", [`${num(all.reduce((n, t) => n + t.aiTasks, 0))} AI tasks this month`, ...(near.length ? near.map((t) => `${t.name} has used ${Math.round((t.aiTasks / PLAN_TASKS[t.plan]) * 100)}% of its plan`) : ["No hospital is close to its limit"])]);
  } else {
    if (c.can("appointments.view")) {
      const visits = c.list("appointments").filter((a) => a.date >= from && a.date <= c.today).sort(byTime);
      const n = (s: string) => visits.filter((a) => a.status === s).length;
      const ai = visits.filter((a) => a.source === "AI Agent").length;
      read.push(`Read ${plural(visits.length, "visit")}`);
      lead = `**${plural(visits.filter(live).length, "visit")}**, ${n("Completed")} completed.`;
      section("Visits", [`${visits.filter(live).length} booked, ${n("Completed")} completed, ${n("Checked in")} waiting, ${n("Cancelled")} cancelled, ${n("No-show")} did not come`, n("Pending") > 0 && `${n("Pending")} still to confirm`, ai > 0 && `The AI Receptionist booked ${ai}`]);
      if (c.session.base === "doctor" || c.session.base === "nurse") {
        const left = visits.filter((a) => a.date === c.today && (a.status === "Checked in" || a.status === "Confirmed"));
        if (left.length) section("Still to see today", left.map((a) => `${fmtTime(a.time)}, ${a.patientName}: ${a.reason}`));
      }
    }
    if (c.session.base === "doctor" || c.session.base === "nurse") {
      const me = [c.session.user.doctorId, c.session.user.staffId];
      const tasks = c.list("clinicalTasks").filter((t) => !t.done && me.includes(t.assigneeId));
      const due = c.list("followUps").filter((f) => f.status === "Pending" && f.dueOn <= addDays(c.today, 1));
      read.push(`Read ${plural(tasks.length, "open task")}`);
      section("To hand over", [...tasks.map((t) => `${t.priority === "Urgent" ? "Urgent: " : ""}${t.title}, ${c.find("patients", t.patientId)?.name ?? "patient"}`), ...due.map((f) => `Follow-up due: ${f.reason}, ${c.find("patients", f.patientId)?.name ?? "patient"}`), !tasks.length && !due.length && "Nothing is open"]);
    }
    if (c.can("billing.view") || c.can("reports.finance")) {
      const invoices = c.list("invoices");
      const paid = invoices.flatMap((i) => i.payments).filter((p) => inSpan(p.at)).reduce((n, p) => n + p.amount, 0);
      const late = invoices.filter((i) => paymentStatus(i) === "Overdue");
      read.push(`Read ${plural(invoices.length, "invoice")}`);
      lead += `${lead ? " " : ""}**${inr(paid)}** received.`;
      section("Money", [`${inr(paid)} received`, `${inr(invoices.reduce((n, i) => n + invoiceDue(i), 0))} still to come in`, late.length > 0 && `${plural(late.length, "invoice")} overdue, ${inr(late.reduce((n, i) => n + invoiceDue(i), 0))} in all`, c.can("billing.view") && `${plural(c.list("refunds").filter((r) => r.status === "Requested").length, "refund")} waiting for a decision`]);
    }
    if (c.can("inventory.view")) {
      const all = c.list("products");
      const low = all.filter((p) => stockStatus(p) !== "In stock");
      read.push(`Read ${plural(all.length, "product")}`);
      if (!lead) lead = `**${plural(low.length, "product")}** below the reorder level.`;
      section("Stock", [low.length ? `Below the reorder level: ${low.map((p) => `${p.name.split(",")[0]} (${num(p.quantity)})`).join(", ")}` : "Everything is above its reorder level", `${plural(all.filter(isExpiring).length, "batch", "batches")} to use within 60 days`, `${plural(c.list("purchaseOrders").filter((o) => o.status === "Ordered").length, "order")} on the way`]);
    }
    if (c.can("conversations.view") && c.session.base !== "nurse") section("Conversations", [`${plural(c.list("conversations").filter((x) => x.status === "Human handoff").length, "chat")} waiting for a person`]);
    if (c.can("staff.view")) {
      const team = c.list("staff").filter((s) => s.status === "Active");
      const out = team.filter((s) => s.attendance === "Absent" || s.attendance === "On leave");
      section("Team today", [`${team.length - out.length} of ${team.length} are in`, ...out.map((s) => `${s.name}, ${s.role.toLowerCase()}: ${s.attendance.toLowerCase()}`)]);
    }
  }
  const title = !week && (c.session.base === "nurse" || c.session.base === "doctor") ? "Handover" : week ? "Weekly report" : "Daily report";
  const place = c.session.base === "super_admin" ? "Hospital OS" : c.settings?.hospital.name ?? "";
  return { title, lead, markdown: `# ${title}\n\n${place}, ${span}. Written for ${c.session.user.name} from demo records.\n\n${parts.join("\n\n")}`, read, next: week ? ["Write a daily report"] : ["Write a weekly report"] };
}
