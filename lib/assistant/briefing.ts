import { invoiceDue, paymentStatus } from "@/lib/billing";
import { isExpiring, stockStatus } from "@/lib/inventory";
import { PLAN_TASKS } from "@/lib/mock-data/platform";
import type { ScreenId, ScreenLink } from "@/lib/routes/registry";
import { grantState } from "@/lib/services/people";
import { addDays, toISO } from "@/lib/utils/dates";
import { fmtDay, fmtTime, fmtWeekday, inr, num, plural } from "@/lib/utils/format";
import type { AssistantContext } from "./context";
import type { Tone } from "./types";

// The words at the top of each home page. They are put together from the person's own records, so every number
// in them can be opened and checked.

/** A part of the briefing. With `to`, it opens the page the number came from. */
export type Part = string | { text: string; to?: ScreenLink };
/** One thing that waits for this person. `ask` hands it to the assistant, which prepares the action. */
export type Decision = { id: string; icon: "chat" | "spark" | "undo" | "calendar" | "box" | "clock" | "heart" | "lock" | "rupee" | "home"; title: string; detail: string; tone: Tone; ask?: string; to?: ScreenLink; label: string };
export type Pulse = { title: string; /** How far into the current hour it is, from 0 to 1. */ part?: number; unit: string; money?: boolean; points: Beat[] };
/** One beat of the line. With `people`, they can be opened from it; with `ask`, it is a question to the assistant. */
export type Beat = { label: string; value: number; state: "past" | "now" | "next"; people?: { visitId: string; patientId: string; name: string; time: string; reason: string; status: string }[]; ask?: string };
export type Briefing = { greeting: string; lead: Part[]; decisions: Decision[]; pulse?: Pulse };

const hello = (h: number) => (h < 5 ? "Hello" : h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening");
const live = (s: string) => s !== "Cancelled" && s !== "No-show";
const are = (n: number) => (n === 1 ? "is" : "are");

/** Visits for each hour of today: the shape of the day. */
function visitPulse(c: AssistantContext): Pulse {
  const hour = c.now.getHours();
  const visits = c.list("appointments").filter((a) => a.date === c.today && live(a.status)).sort((a, b) => a.time.localeCompare(b.time));
  const at = (h: number) => visits.filter((a) => Number(a.time.slice(0, 2)) === h);
  return { title: "Visits through the day", part: c.now.getMinutes() / 60, unit: "visit", points: Array.from({ length: 11 }, (_, i) => i + 9).map((h) => ({ label: fmtTime(`${String(h).padStart(2, "0")}:00`).replace(":00", ""), value: at(h).length, people: at(h).map((a) => ({ visitId: a.id, patientId: a.patientId, name: a.patientName, time: a.time, reason: a.reason, status: a.status })), state: h < hour ? "past" : h === hour ? "now" : "next" })) };
}
/** Two weeks of daily totals, ending today. */
function dayPulse(c: AssistantContext, title: string, unit: string, items: { at: string; value: number }[], money?: boolean): Pulse {
  return { title, unit, money, points: Array.from({ length: 14 }, (_, i) => addDays(c.today, i - 13)).map((d) => ({ label: fmtDay(d), value: items.filter((x) => toISO(new Date(x.at)) === d).reduce((n, x) => n + x.value, 0), state: d === c.today ? "now" : "past" })) };
}

export function briefing(c: AssistantContext): Briefing {
  const { base, user } = c.session;
  const first = user.callMe || (user.name.startsWith("Dr. ") ? `Dr. ${user.name.split(" ").at(-1)}` : user.name.split(" ")[0]);
  return { greeting: `${hello(c.now.getHours())}, ${first}`, lead: lead(c), decisions: decisions(c), pulse: base === "patient" ? undefined : pulse(c) };
}

function pulse(c: AssistantContext): Pulse {
  switch (c.session.base) {
    case "super_admin": return { title: "AI tasks by hospital, this month", unit: "task", points: [...c.list("tenants")].filter((t) => t.aiTasks).sort((a, b) => b.aiTasks - a.aiTasks).map((t) => ({ label: t.name.split(" ")[0], value: t.aiTasks, ask: `Tell me about ${t.name}`, state: t.aiTasks / PLAN_TASKS[t.plan] > 0.8 ? "now" : "past" })) };
    case "pharmacist": return dayPulse(c, "Units dispensed, last two weeks", "unit", c.list("movements").filter((m) => m.quantity < 0).map((m) => ({ at: m.at, value: -m.quantity })));
    case "store_manager": return dayPulse(c, "Items issued, last two weeks", "item", c.list("movements").filter((m) => m.quantity < 0).map((m) => ({ at: m.at, value: -m.quantity })));
    case "accountant": return dayPulse(c, "Money received, last two weeks", "", c.list("invoices").flatMap((i) => i.payments).map((p) => ({ at: p.at, value: Math.max(0, p.amount) })), true);
    default: return visitPulse(c);
  }
}

function lead(c: AssistantContext): Part[] {
  const visits = c.list("appointments").filter((a) => a.date === c.today && live(a.status)).sort((a, b) => a.time.localeCompare(b.time));
  const waiting = visits.filter((a) => a.status === "Checked in").length;
  const inHouse = waiting ? [", and ", { text: `${plural(waiting, "patient is", "patients are")} waiting now`, to: { screen: "appointments" } } as Part] : [];
  switch (c.session.base) {
    case "super_admin": {
      const all = c.list("tenants");
      const active = all.filter((t) => t.status === "Active");
      return [{ text: plural(active.length, "hospital"), to: { screen: "tenants" } }, " run on Hospital OS, bringing in ", { text: `${inr(active.reduce((n, t) => n + t.mrr, 0))} a month`, to: { screen: "subscriptions" } }, ". ", { text: `${num(all.filter((t) => t.stage !== "Live").length)} more`, to: { screen: "tenants" } }, " on the way in."];
    }
    case "doctor": {
      const next = visits.find((a) => a.status === "Checked in") ?? visits.find((a) => a.status === "Confirmed" && a.time >= fmtNow(c));
      const left = visits.filter((a) => a.status !== "Completed").length;
      return left ? [{ text: plural(left, "visit"), to: { screen: "appointments" } }, " left today. ", ...(next ? [{ text: next.patientName, to: { screen: "patient-profile", params: { id: next.patientId } } } as Part, next.status === "Checked in" ? " is waiting outside" : ` is next, at ${fmtTime(next.time)}`, ` for ${next.reason.toLowerCase()}.`] : ["Nobody else is confirmed yet."])] : ["No visits left today. ", { text: "Your calendar", to: { screen: "calendar" } }, " shows the days ahead."];
    }
    case "nurse": {
      const mine = c.list("patients").length;
      return [{ text: plural(mine, "patient"), to: { screen: "patients" } }, " in your care, ", { text: `${plural(visits.length, "visit")} today`, to: { screen: "check-in" } }, ...inHouse, "."];
    }
    case "pharmacist": case "store_manager": {
      const all = c.list("products");
      const low = all.filter((p) => stockStatus(p) !== "In stock").length;
      const open = c.list("purchaseOrders").filter((o) => o.status === "Draft" || o.status === "Ordered").length;
      const what = c.session.base === "pharmacist" ? "medicine" : "product";
      return [{ text: plural(all.length - low, what), to: { screen: c.session.base === "pharmacist" ? "products" : "stock-levels" } }, ` ${are(all.length - low)} well stocked. `, { text: `${low} running low`, to: { screen: "products" } }, ", with ", { text: plural(open, "order"), to: { screen: "purchase-orders" } }, " open."];
    }
    case "accountant": {
      const invoices = c.list("invoices");
      const today = invoices.flatMap((i) => i.payments).filter((p) => toISO(new Date(p.at)) === c.today).reduce((n, p) => n + p.amount, 0);
      const open = invoices.filter((i) => invoiceDue(i) > 0);
      return [{ text: inr(today), to: { screen: "payments" } }, " came in today. ", { text: inr(open.reduce((n, i) => n + invoiceDue(i), 0)), to: { screen: "outstanding" } }, ` is still due on ${plural(open.length, "invoice")}.`];
    }
    case "patient": {
      const next = c.list("appointments").filter((a) => a.date >= c.today && (a.status === "Confirmed" || a.status === "Pending" || a.status === "Checked in")).sort((a, b) => `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`))[0];
      return next ? ["You see ", { text: c.find("doctors", next.doctorId)?.name ?? "your doctor", to: { screen: "portal-appointments" } }, ` ${next.date === c.today ? "today" : `on ${fmtWeekday(next.date)}`} at ${fmtTime(next.time)}.`] : ["You have no visit booked. ", { text: "Find a time that suits you", to: { screen: "portal-book" } }, "."];
    }
    default: {
      const ai = visits.filter((a) => a.source === "AI Agent").length;
      const branches = new Set(visits.map((a) => a.branchId)).size;
      return [{ text: `${plural(visits.length, "visit")} today`, to: { screen: "appointments" } }, branches > 1 ? ` across ${branches} branches` : "", ...inHouse, ". ", ...(ai ? ["The AI Receptionist ", { text: `booked ${ai} of them`, to: { screen: "receptionist" } } as Part, "."] : [])];
    }
  }
}
const fmtNow = (c: AssistantContext) => `${String(c.now.getHours()).padStart(2, "0")}:${String(c.now.getMinutes()).padStart(2, "0")}`;

function decisions(c: AssistantContext): Decision[] {
  const out: Decision[] = [];
  const add = (when: unknown, d: Decision) => { if (when) out.push(d); };
  const { base } = c.session;

  if (c.can("conversations.reply")) {
    const chats = c.list("conversations").filter((x) => x.status === "Human handoff");
    const urgent = chats.find((x) => /chest|emergency|crisis/i.test(x.handoffReason ?? ""));
    if (urgent) add(true, { id: "urgent", icon: "chat", tone: "bad", title: `${urgent.name} needs a person now`, detail: `${urgent.handoffReason}. The AI gave the emergency numbers and stopped.`, to: { screen: "conversations", params: { id: urgent.id } }, label: "Open chat" });
    const rest = chats.length - (urgent ? 1 : 0);
    add(rest > 0, { id: "chats", icon: "chat", tone: "warn", title: `${plural(rest, "more chat", "more chats")} for the front desk`.replace("more ", urgent ? "more " : ""), detail: chats.filter((x) => x !== urgent).map((x) => x.name).join(", "), ask: "Which chats need a person?", label: "Review" });
  }
  if (c.can("ai.approve_actions")) {
    const list = c.list("activities").filter((a) => a.approval === "Pending");
    add(list.length, { id: "approve", icon: "spark", tone: "warn", title: `${plural(list.length, "agent action")} to approve`, detail: list[0]?.title ?? "", ask: "What needs approval?", label: "Review" });
  }
  if (c.can("billing.view") && base !== "patient") {
    const list = c.list("refunds").filter((r) => r.status === "Requested");
    add(list.length && c.can("billing.refund"), { id: "refunds", icon: "undo", tone: "warn", title: `${plural(list.length, "refund")} to decide`, detail: `${inr(list.reduce((n, r) => n + r.amount, 0))} in all`, ask: "Any refunds waiting?", label: "Review" });
  }
  if (base === "accountant") {
    const late = c.list("invoices").filter((i) => paymentStatus(i) === "Overdue");
    add(late.length, { id: "late", icon: "rupee", tone: "bad", title: `${plural(late.length, "invoice is", "invoices are")} overdue`, detail: `${inr(late.reduce((n, i) => n + invoiceDue(i), 0))}, the oldest due ${late.map((i) => i.dueDate).sort()[0] ? fmtDay(late.map((i) => i.dueDate).sort()[0]) : ""}`, ask: "What is overdue?", label: "Show me" });
    const wait = c.list("refunds").filter((r) => r.status === "Requested");
    add(wait.length, { id: "refund-wait", icon: "undo", tone: "neutral", title: `${plural(wait.length, "refund waits", "refunds wait")} for approval`, detail: "The hospital owner decides", ask: "Any refunds waiting?", label: "Show me" });
  }
  if (base === "receptionist" || base === "admin") {
    const list = c.list("appointments").filter((a) => a.status === "Pending" && a.date >= c.today);
    add(list.length && c.can("appointments.edit"), { id: "confirm", icon: "calendar", tone: "warn", title: `${plural(list.length, "visit")} to confirm`, detail: list.slice(0, 3).map((a) => a.patientName).join(", ") + (list.length > 3 ? ` and ${list.length - 3} more` : ""), ask: "Confirm pending visits", label: "Review" });
  }
  if (base === "admin" || base === "owner") {
    const absent = c.list("staff").filter((s) => s.status === "Active" && s.attendance === "Absent");
    add(absent.length && base === "admin", { id: "absent", icon: "clock", tone: "warn", title: `${plural(absent.length, "person is", "people are")} absent`, detail: absent.map((s) => `${s.name}, ${s.role.toLowerCase()}`).join(". "), ask: "Who is absent today?", label: "Show me" });
  }
  if (c.can("settings.manage")) {
    const ask = c.list("supportGrants").find((g) => grantState(g, c.now.getTime()) === "Requested");
    if (ask) add(true, { id: "support", icon: "lock", tone: "neutral", title: "Support asks to look at your setup", detail: ask.reason, to: { screen: "settings", params: { section: "support" } }, label: "Decide" });
  }
  if (base === "doctor" || base === "nurse") {
    const me = [c.session.user.doctorId, c.session.user.staffId];
    const urgent = c.list("clinicalTasks").filter((t) => !t.done && t.priority === "Urgent" && me.includes(t.assigneeId));
    add(urgent.length, { id: "tasks", icon: "clock", tone: "bad", title: urgent[0]?.title ?? "", detail: `Urgent, for ${c.find("patients", urgent[0]?.patientId)?.name ?? "a patient"}`, ask: "What are my tasks?", label: "All tasks" });
    const late = c.list("followUps").filter((f) => f.status === "Pending" && f.dueOn <= c.today);
    add(late.length, { id: "follow", icon: "calendar", tone: "warn", title: `${plural(late.length, "follow-up")} due`, detail: late.map((f) => c.find("patients", f.patientId)?.name).filter(Boolean).slice(0, 3).join(", "), ask: "Any follow-ups due?", label: "Show me" });
  }
  if (base === "nurse") {
    const done = new Set(c.list("vitals").filter((v) => toISO(new Date(v.at)) === c.today).map((v) => v.patientId));
    const list = c.list("appointments").filter((a) => a.date === c.today && (a.status === "Confirmed" || a.status === "Checked in") && !done.has(a.patientId));
    add(list.length, { id: "vitals", icon: "heart", tone: "warn", title: `${plural(list.length, "patient needs", "patients need")} vitals`, detail: "Before their visit today", to: { screen: "vitals" }, label: "Record" });
  }
  if (c.can("inventory.manage_purchase_orders")) {
    const open = new Set(c.list("purchaseOrders").filter((o) => o.status === "Draft" || o.status === "Ordered").flatMap((o) => o.items.map((i) => i.productId)));
    const low = c.list("products").filter((p) => stockStatus(p) !== "In stock" && !open.has(p.id));
    add(low.length, { id: "low", icon: "box", tone: "warn", title: `${plural(low.length, "product")} to reorder`, detail: low.slice(0, 3).map((p) => p.name.split(",")[0]).join(", "), ask: "Draft a purchase order for low stock", label: "Draft order" });
  }
  if (base === "store_manager" || base === "pharmacist") {
    const wait = c.list("stockRequests").filter((r) => r.status === "Pending");
    add(wait.length, { id: "requests", icon: "box", tone: "warn", title: `${plural(wait.length, "stock request")} from the wards`, detail: wait.map((r) => r.department).join(", "), ask: "Which stock requests can go out?", label: "Review" });
    const soon = c.list("products").filter(isExpiring);
    add(soon.length, { id: "expiry", icon: "clock", tone: "neutral", title: `${plural(soon.length, "batch expires", "batches expire")} within 60 days`, detail: soon.slice(0, 2).map((p) => p.name.split(",")[0]).join(", "), ask: "What expires soon?", label: "Show me" });
  }
  if (base === "super_admin") {
    const all = c.list("tenants");
    const near = all.filter((t) => t.status !== "Suspended" && t.aiTasks / PLAN_TASKS[t.plan] > 0.8);
    add(near.length, { id: "limit", icon: "spark", tone: "warn", title: `${near[0]?.name} is close to its AI limit`, detail: `${num(near[0]?.aiTasks ?? 0)} of ${num(near[0] ? PLAN_TASKS[near[0].plan] : 0)} tasks this month`, to: { screen: "subscriptions" }, label: "See plan" });
    const trial = all.filter((t) => t.status === "Trial").sort((a, b) => a.renewsOn.localeCompare(b.renewsOn))[0];
    if (trial) add(true, { id: "trial", icon: "clock", tone: "neutral", title: `${trial.name}’s trial ends ${fmtDay(trial.renewsOn)}`, detail: `At the ${trial.stage.toLowerCase()} step`, to: { screen: "tenants", params: { id: trial.id } }, label: "Open" });
    const applied = all.find((t) => t.stage === "Applied");
    if (applied) add(true, { id: "applied", icon: "home", tone: "neutral", title: `${applied.name} has applied`, detail: `${applied.kind}, ${applied.city}`, to: { screen: "tenants", params: { id: applied.id } }, label: "Start" });
  }
  if (base === "patient") {
    const bills = c.list("invoices").filter((i) => invoiceDue(i) > 0);
    add(bills.length, { id: "bill", icon: "rupee", tone: "neutral", title: `${inr(bills.reduce((n, i) => n + invoiceDue(i), 0))} to pay`, detail: `${plural(bills.length, "bill")}, due ${bills[0] ? fmtDay(bills.map((i) => i.dueDate).sort()[0]) : ""}`, to: { screen: "portal-bills" }, label: "See bill" });
  }
  return out.slice(0, 4);
}

/** One useful line for a page, with a question to follow it up. Pages without something to say show nothing. */
export function insight(screen: ScreenId, c: AssistantContext): { text: string; ask: string; label: string } | undefined {
  const pending = () => c.list("appointments").filter((a) => a.status === "Pending" && a.date >= c.today).length;
  const low = () => c.list("products").filter((p) => stockStatus(p) !== "In stock").length;
  switch (screen) {
    case "appointments": case "calendar": {
      const n = pending();
      if (n && c.can("appointments.edit") && c.session.base !== "doctor") return { text: `${plural(n, "upcoming visit is", "upcoming visits are")} not confirmed yet.`, ask: "Confirm pending visits", label: "Confirm them" };
      const today = c.list("appointments").filter((a) => a.date === c.today && live(a.status)).length;
      return { text: today ? `${plural(today, "visit")} today. I can find the gaps in the day.` : "Nothing is booked today.", ask: "Who is free today?", label: "Show free slots" };
    }
    case "doctors": case "doctor-availability": return { text: "I can compare every doctor’s hours and bookings at once.", ask: "Who is free today?", label: "Who is free first?" };
    case "stock": case "products": case "stock-levels": { const n = low(); return n ? { text: `${plural(n, "product is", "products are")} below the reorder level.`, ask: c.can("inventory.manage_purchase_orders") ? "Draft a purchase order for low stock" : "What is low in stock?", label: c.can("inventory.manage_purchase_orders") ? "Draft the order" : "Show them" } : undefined; }
    case "batches": { const n = c.list("products").filter(isExpiring).length; return n ? { text: `${plural(n, "batch expires", "batches expire")} within 60 days.`, ask: "What expires soon?", label: "Show the order to use them" } : undefined; }
    case "billing": case "invoices": case "outstanding": { const n = c.list("invoices").filter((i) => paymentStatus(i) === "Overdue").length; return n ? { text: `${plural(n, "invoice is", "invoices are")} past the due date.`, ask: "What is overdue?", label: "Show them" } : undefined; }
    case "staff": { const n = c.list("staff").filter((s) => s.status === "Active" && s.attendance === "Absent").length; return n ? { text: `${plural(n, "person is", "people are")} absent today.`, ask: "Who is absent today?", label: "Show who" } : undefined; }
    case "analytics": return { text: "Ask for a number instead of looking for its chart.", ask: "How much came in today?", label: "Try one" };
    case "subscriptions": case "tenants": { const n = c.list("tenants").filter((t) => t.status === "Trial").length; return n ? { text: `${plural(n, "hospital is", "hospitals are")} on trial.`, ask: "Who is on trial?", label: "Show them" } : undefined; }
    case "clinical-tasks": case "follow-ups": return { text: "I can put your day in order, urgent first.", ask: "What are my tasks?", label: "Put them in order" };
    default: return undefined;
  }
}

/** A first draft for the front desk. Bookings and bills only: health questions get an offer of a visit. */
export function draftReply(conversation: { name: string; handoffReason?: string; messages: { from: string; text: string }[] }, hospital: string) {
  const first = conversation.name.split(" ")[0];
  const last = conversation.messages.findLast((m) => m.from === "patient")?.text ?? "";
  const about = `${conversation.handoffReason ?? ""} ${last}`;
  if (/chest|breath|bleed|unconscious|emergency|stroke/i.test(about)) return `${first}, this is the front desk at ${hospital}. If this is happening now, please call 112 or 108, or come straight to our emergency entrance. May I call you on this number?`;
  if (/bill|charge|invoice|refund|paid|payment/i.test(about)) return `Hello ${first}, thank you for telling us. I am checking your bill now and will write back here with the details. Could you send me the invoice number, if you have it?`;
  if (/complain|rude|late|wait/i.test(about)) return `Hello ${first}, I am sorry about that. I would like to understand what happened. When would be a good time to call you today?`;
  if (/report|medicine|tablet|dose|pain|fever/i.test(about)) return `Hello ${first}, a doctor needs to answer that. I can book you the next free visit. Would today or tomorrow suit you?`;
  if (/book|appointment|visit|reschedul|cancel/i.test(about)) return `Hello ${first}, I can help with that. Which day suits you, and do you prefer the morning or the evening?`;
  return `Hello ${first}, this is the front desk at ${hospital}. I have read your messages. How can I help?`;
}
