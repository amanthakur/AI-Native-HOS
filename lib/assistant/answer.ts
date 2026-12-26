import { findDepartment, isUrgent } from "@/lib/ai/receptionist";
import { invoiceDue, invoicePaid, paymentStatus } from "@/lib/billing";
import { daysToExpiry, isExpiring, stockStatus } from "@/lib/inventory";
import { PLAN_TASKS } from "@/lib/mock-data/platform";
import { labelOf } from "@/lib/permissions/permissions";
import { mayOpen, routesOf } from "@/lib/routes/registry";
import { dayState, freeSlots, nextFree } from "@/lib/scheduling";
import { api } from "@/lib/api";
import { medicinesOf, recordsOf } from "@/lib/records";
import { bookAppointment, cancelAppointment } from "@/lib/services/appointments";
import { checkIn } from "@/lib/services/clinical";
import { decideRefund } from "@/lib/services/finance";
import { decideActivity } from "@/lib/services/operations";
import { answerRequest } from "@/lib/services/supply";
import { addDays, toISO } from "@/lib/utils/dates";
import { fmtDate, fmtTime, fmtWeekday, inr, num, plural } from "@/lib/utils/format";
import type { Appointment, Product } from "@/types";
import type { AssistantContext } from "./context";
import { answerPending, factsInstead, SKILLS } from "./skills";
export { patientBrief };
import { byTime, dayName, findPerson, live, parseDate, patientBrief, patientRow, readTime, taken, visitRow, whoIs, type Intent } from "./shared";
import type { Memory, Proposal, Reply, Row } from "./types";

// The assistant of the demo. It is a set of rules, not a language model: it finds what a message asks for, reads the
// records the person may see, and prepares actions for them to approve. A model can take over `answer`
// later. The limits have to stay in code, around it: permissions, approval before every change, and no medical advice.

const INTENTS: Intent[] = [
  /* ---------- Doing things ---------- */
  {
    id: "book", needs: ["appointments.create", "portal.book"], test: /\b(book|schedule|appointment for|fix (a|an) (visit|appointment)|new (visit|appointment|booking))\b/i,
    run: (text, c, memory) => book(text, c, memory),
  },
  {
    id: "cancel", needs: ["appointments.cancel", "portal.book"], test: /\bcancel\b.*\b(visit|appointment|booking|hos-)|\bcancel\b/i,
    run: (text, c) => {
      const open = c.list("appointments").filter((a) => a.date >= c.today && (a.status === "Confirmed" || a.status === "Pending")).sort(byTime);
      const ref = open.find((a) => text.toUpperCase().includes(a.id));
      const who = new Set(c.session.base === "patient" ? open.map((a) => a.patientId) : findPerson(text, c.list("patients")).map((p) => p.id));
      const hits = ref ? [ref] : open.filter((a) => who.has(a.patientId));
      const read = [`Checked ${plural(open.length, "open booking")}`];
      if (!hits.length) return { text: "I could not find an open booking for that. Tell me the patient’s name or the booking reference.", read };
      if (hits.length > 1) return { text: "Which one should I cancel? Say its reference.", read, blocks: [{ kind: "rows", rows: hits.slice(0, 5).map((a) => ({ ...visitRow(c)(a), value: a.id })) }], next: hits.slice(0, 3).map((a) => `Cancel ${a.id}`) };
      const a = hits[0];
      const before = a.status;
      return {
        text: "This is the booking I would cancel.", read,
        blocks: [{ kind: "proposal", proposal: {
          id: `cancel-${a.id}`, title: `Cancel ${a.id}`, facts: [["Patient", a.patientName], ["When", `${fmtWeekday(a.date)} at ${fmtTime(a.time)}`], ["Doctor", c.find("doctors", a.doctorId)?.name ?? ""]], approveLabel: "Cancel visit",
          run: async () => { await cancelAppointment(a.id, "Cancelled through the assistant"); return `${a.id} is cancelled and the slot is free.`; },
          undo: c.can("appointments.edit") ? () => api.appointments.update(a.id, { status: before, cancelReason: undefined }) : undefined,
        } }],
      };
    },
  },
  {
    id: "confirm", needs: ["appointments.edit"], test: /\bconfirm\b|\bpending (visit|appointment|booking|confirmation)s?\b|\bto confirm\b/i,
    run: (_t, c) => {
      const list = c.list("appointments").filter((a) => a.status === "Pending" && a.date >= c.today).sort(byTime);
      const read = [`Read ${plural(c.list("appointments").length, "appointment")}`];
      if (!list.length) return { text: "Every upcoming visit is confirmed.", read, next: ["Who is coming today?"] };
      return {
        text: `**${plural(list.length, "visit")}** still wait for a yes. I can confirm them together, or you can open one first.`, read,
        blocks: [{ kind: "rows", rows: list.slice(0, 6).map(visitRow(c)) }, { kind: "proposal", proposal: {
          id: `confirm-${list.map((a) => a.id).join("")}`, title: `Confirm ${plural(list.length, "visit")}`, description: "Their slots stay as they are. No message goes out in the demo.", facts: [["First", `${list[0].patientName}, ${fmtTime(list[0].time)}`], ["Last", `${list.at(-1)!.patientName}, ${fmtWeekday(list.at(-1)!.date)}`]], approveLabel: "Confirm all",
          run: async () => { for (const a of list) await api.appointments.update(a.id, { status: "Confirmed" }); return `${plural(list.length, "visit is", "visits are")} confirmed.`; },
          undo: async () => { for (const a of list) await api.appointments.update(a.id, { status: "Pending" }); },
        } }],
      };
    },
  },
  {
    id: "check-in", needs: ["patients.check_in"], test: /\bcheck(ed)?[- ]?in\b|\barrived\b/i,
    run: (text, c) => {
      const due = c.list("appointments").filter((a) => a.date === c.today && a.status === "Confirmed").sort(byTime);
      const ids = new Set(findPerson(text, c.list("patients")).map((p) => p.id));
      const a = due.find((x) => ids.has(x.patientId));
      const read = [`Read ${plural(due.length, "visit")} still expected today`];
      if (!a) return { text: due.length ? "Who has arrived? These people are still expected." : "Nobody else is expected today.", read, blocks: due.length ? [{ kind: "rows", rows: due.slice(0, 6).map(visitRow(c)) }] : undefined, next: due.slice(0, 3).map((x) => `Check in ${x.patientName}`) };
      return { text: `${a.patientName} is expected at **${fmtTime(a.time)}**.`, read, blocks: [{ kind: "proposal", proposal: { id: `in-${a.id}`, title: `Check in ${a.patientName}`, facts: [["Visit", `${fmtTime(a.time)} with ${c.find("doctors", a.doctorId)?.name}`], ["Reference", a.id]], approveLabel: "Check in", run: async () => { await checkIn(a); return `${a.patientName} is in the waiting room.`; }, undo: c.can("appointments.edit") ? () => api.appointments.update(a.id, { status: "Confirmed", checkedInAt: undefined }) : undefined } }] };
    },
  },
  {
    id: "reorder", needs: ["inventory.manage_purchase_orders"], test: /\b(re-?order|purchase order|order (more|stock|again)|draft.*order|refill)\b/i,
    run: (_t, c) => {
      const low = c.list("products").filter((p) => stockStatus(p) !== "In stock");
      const open = new Set(c.list("purchaseOrders").filter((o) => o.status === "Draft" || o.status === "Ordered").flatMap((o) => o.items.map((i) => i.productId)));
      const need = low.filter((p) => !open.has(p.id));
      const read = [`Compared ${plural(c.list("products").length, "product")} with their reorder levels`, `Checked ${plural(open.size, "product")} already on order`];
      if (!need.length) return { text: low.length ? "Everything that is low is already on a purchase order." : "Nothing is below its reorder level.", read, blocks: low.length ? [{ kind: "rows", rows: low.map(stockRow), more: { label: "Open purchase orders", to: { screen: "purchase-orders" } } }] : undefined };
      const groups = Map.groupBy(need, (p: Product) => p.supplierId);
      const blocks = [...groups].slice(0, 3).map(([supplierId, items]) => {
        const s = c.find("suppliers", supplierId);
        const lines = items.map((p) => ({ productId: p.id, name: p.name, quantity: Math.max(p.reorderLevel * 2 - p.quantity, 1), price: p.purchasePrice }));
        const total = lines.reduce((n, l) => n + l.quantity * l.price, 0);
        const proposal: Proposal = {
          id: `po-${supplierId}-${items.map((i) => i.id).join("")}`, title: `Order from ${s?.name ?? "the supplier"}`, description: lines.map((l) => `${num(l.quantity)} × ${l.name}`).join(". "), facts: [["Total", inr(total)], ["Delivers in", plural(s?.leadDays ?? 3, "day")]], approveLabel: "Save draft order",
          run: async () => { const o = await api.purchaseOrders.create({ supplierId, items: lines, status: "Draft", createdOn: c.today, expectedOn: addDays(c.today, s?.leadDays ?? 3), createdBy: c.session.user.name }); return `${o.id} is saved as a draft. Nothing is sent to the supplier.`; },
        };
        return { kind: "proposal" as const, proposal };
      });
      return { text: `**${plural(need.length, "product")}** ${need.length === 1 ? "is" : "are"} low and not on order. I filled each one up to twice its reorder level.`, read, blocks };
    },
  },
  {
    id: "refund", needs: ["billing.view"], test: /\brefunds?\b/i,
    run: (_t, c) => {
      const list = c.list("refunds").filter((r) => r.status === "Requested");
      const read = [`Read ${plural(c.list("refunds").length, "refund")}`];
      if (!list.length) return { text: "No refund is waiting.", read };
      const may = c.can("billing.refund");
      return {
        text: `**${plural(list.length, "refund")}** wait${list.length === 1 ? "s" : ""} for a decision, ${inr(list.reduce((n, r) => n + r.amount, 0))} in all.${may ? "" : " Someone who may approve refunds has to decide."}`, read,
        blocks: may ? list.slice(0, 3).map((r) => ({ kind: "proposal" as const, proposal: { id: r.id, title: `Refund ${inr(r.amount)} to ${r.patientName}`, description: r.reason, facts: [["Invoice", r.invoiceId], ["Pay back by", r.method], ["Asked by", r.requestedBy]], approveLabel: "Approve refund", irreversible: true, run: async () => { await decideRefund(r, true); return `${inr(r.amount)} is marked as refunded on ${r.invoiceId}. No money moves in the demo.`; } } }))
          : [{ kind: "rows" as const, rows: list.map((r) => ({ id: r.id, title: r.patientName, detail: r.reason, value: inr(r.amount) })) }],
      };
    },
  },
  {
    id: "approvals", needs: ["ai.view"], test: /\bapprov(e|al|als)\b|\bwaiting for approval\b/i,
    run: (_t, c) => {
      const list = c.list("activities").filter((a) => a.approval === "Pending");
      const read = [`Read ${plural(c.list("activities").length, "agent action")}`];
      if (!list.length) return { text: "No agent is waiting for approval.", read };
      const may = c.can("ai.approve_actions");
      return { text: `**${plural(list.length, "agent action")}** wait${list.length === 1 ? "s" : ""} for a yes.`, read, blocks: may ? list.slice(0, 3).map((a) => ({ kind: "proposal" as const, proposal: { id: a.id, title: a.title, description: a.interpretation, facts: [["Prepared by", c.find("agents", a.agentId)?.name ?? "An agent"], ...a.actions.slice(-1).map((x) => [x.label, x.detail ?? "Ready"] as [string, string])], approveLabel: "Approve", run: async () => { await decideActivity(a, true); return "Approved. The agent carries on."; } } })) : [{ kind: "rows" as const, rows: list.map((a) => ({ id: a.id, title: a.title, detail: a.interpretation })) }] };
    },
  },
  {
    id: "requests", needs: ["inventory.manage_stock"], test: /\b(stock )?requests?\b|\bissue\b/i,
    run: (_t, c) => {
      const list = c.list("stockRequests").filter((r) => r.status === "Pending");
      const read = [`Read ${plural(c.list("stockRequests").length, "stock request")}`];
      if (!list.length) return { text: "No ward is waiting for stock.", read };
      const [ready, short] = [list.filter((r) => (c.find("products", r.productId)?.quantity ?? 0) >= r.quantity), list.filter((r) => (c.find("products", r.productId)?.quantity ?? 0) < r.quantity)];
      return {
        text: `**${plural(list.length, "request")}** waiting. ${ready.length ? `${plural(ready.length, "one", "of them")} can go out now.` : ""}${short.length ? ` ${short.map((r) => r.productName).join(", ")} ${short.length === 1 ? "is" : "are"} short.` : ""}`, read,
        blocks: ready.slice(0, 3).map((r) => ({ kind: "proposal" as const, proposal: { id: r.id, title: `Issue ${num(r.quantity)} × ${r.productName}`, facts: [["For", r.department], ["Asked by", r.requestedBy], ["In stock", num(c.find("products", r.productId)?.quantity ?? 0)]], approveLabel: "Issue stock", run: async () => { await answerRequest(r, true); return `Issued to ${r.department}.`; } } })),
        next: short.length ? ["Draft a purchase order for low stock"] : undefined,
      };
    },
  },

  /* ---------- Finding things out ---------- */
  {
    id: "waiting", needs: ["appointments.view"], test: /\bwaiting\b(?!.*(approval|person))|\bqueue\b/i,
    run: (_t, c) => {
      const list = c.list("appointments").filter((a) => a.date === c.today && a.status === "Checked in").sort((a, b) => (a.checkedInAt ?? "").localeCompare(b.checkedInAt ?? ""));
      const mins = (a: Appointment) => Math.max(0, Math.round((c.now.getTime() - Date.parse(a.checkedInAt ?? c.now.toISOString())) / 60_000));
      const read = ["Read today’s check-ins"];
      return list.length ? { text: `**${plural(list.length, "patient")}** in the waiting room. ${list[0].patientName} has waited longest, ${plural(mins(list[0]), "minute")}.`, read, blocks: [{ kind: "rows", rows: list.map((a) => ({ ...visitRow(c)(a), value: `${mins(a)} min`, tone: mins(a) > 20 ? "warn" : "neutral" })) }] } : { text: "The waiting room is empty.", read, next: ["Who is coming today?"] };
    },
  },
  {
    id: "handoffs", needs: ["conversations.view"], test: /\bhand-?(off|over)s?\b|\bneeds? a person\b|\bconversations?\b|\bchats?\b|\bunanswered\b/i,
    run: (_t, c) => {
      const list = c.list("conversations").filter((x) => x.status === "Human handoff");
      const read = [`Read the status of ${plural(c.list("conversations").length, "conversation")}`];
      return list.length ? { text: `**${plural(list.length, "chat")}** need${list.length === 1 ? "s" : ""} a person. The AI Receptionist has stopped replying there.`, read, blocks: [{ kind: "rows", rows: list.map((x) => ({ id: x.id, face: true, title: x.name, detail: x.handoffReason, value: x.assignee ?? "Nobody yet", tone: /chest|emergency/i.test(x.handoffReason ?? "") ? "bad" : "warn", to: { screen: "conversations", params: { id: x.id } } })) }] } : { text: "The AI Receptionist is handling every open chat.", read };
    },
  },
  {
    id: "free", needs: ["doctors.view", "portal.book"], test: /\b(free|available|availability|open slots?|next slot|on leave)\b/i,
    run: (text, c) => {
      const date = parseDate(text, c.today) ?? c.today;
      const busy = c.busy();
      let doctors = c.session.base === "doctor" ? c.list("doctors").filter((d) => d.id === c.session.user.doctorId) : c.list("doctors");
      const named = findPerson(text, doctors);
      const department = findDepartment(text, c.list("departments"));
      if (named.length) doctors = named; else if (department) doctors = doctors.filter((d) => d.departmentId === department.id);
      const read = [`Read the hours of ${plural(doctors.length, "doctor")}`, `Compared them with ${plural(busy.filter((a) => a.date === date).length, "booking")}`];
      if (/on leave/i.test(text)) {
        const off = doctors.filter((d) => !dayState(d, date).open);
        return { text: off.length ? `**${plural(off.length, "doctor is", "doctors are")}** not in ${dayName(c, date)}.` : `Every doctor is in ${dayName(c, date)}.`, read, blocks: off.length ? [{ kind: "rows", rows: off.map((d) => { const s = dayState(d, date); return { id: d.id, title: d.name, detail: d.specialization, value: s.open ? "" : s.label }; }) }] : undefined };
      }
      const open = doctors.map((d) => ({ d, times: freeSlots(d, date, busy).map((s) => s.time) })).filter((x) => x.times.length).sort((a, b) => a.times[0].localeCompare(b.times[0]));
      if (!open.length) {
        const later = doctors.map((d) => ({ d, n: nextFree(d, date, busy) })).filter((x) => x.n).sort((a, b) => `${a.n!.date}${a.n!.time}`.localeCompare(`${b.n!.date}${b.n!.time}`))[0];
        return { text: later ? `Nobody is free ${dayName(c, date)}. The next slot is **${later.d.name}, ${fmtWeekday(later.n!.date)} at ${fmtTime(later.n!.time)}**.` : "I found no free slot in the next two weeks.", read };
      }
      return { text: `**${open[0].d.name}** is free first ${dayName(c, date)}, at ${fmtTime(open[0].times[0])}.${open.length > 1 ? ` ${plural(open.length - 1, "other doctor has", "other doctors have")} room too.` : ""}`, read, blocks: open.slice(0, 3).map((x) => ({ kind: "slots", doctorId: x.d.id, name: `${x.d.name}, ${x.d.specialization}`, date, times: x.times.slice(0, 6) })) };
    },
  },
  {
    id: "stock", needs: ["inventory.view"], test: /\b(stock|low|expir\w*|medicines?|inventory|products?)\b/i,
    run: (text, c) => {
      const all = c.list("products");
      const read = [`Read ${plural(all.length, "product")}`];
      if (/expir/i.test(text)) {
        const list = all.filter(isExpiring).sort((a, b) => a.expiry.localeCompare(b.expiry));
        return { text: list.length ? `**${plural(list.length, "batch", "batches")}** expire${list.length === 1 ? "s" : ""} within 60 days. Use the first one first.` : "Nothing expires in the next 60 days.", read, blocks: list.length ? [{ kind: "rows", rows: list.map((p) => ({ id: p.id, title: p.name, detail: `Batch ${p.batch}, ${num(p.quantity)} in stock`, value: daysToExpiry(p) < 0 ? "Expired" : plural(daysToExpiry(p), "day"), tone: daysToExpiry(p) < 30 ? "bad" : "warn" })) }] : undefined };
      }
      const low = all.filter((p) => stockStatus(p) !== "In stock").sort((a, b) => a.quantity / a.reorderLevel - b.quantity / b.reorderLevel);
      return { text: low.length ? `**${plural(low.length, "product")}** ${low.length === 1 ? "is" : "are"} below the reorder level. ${low[0].name} is the most urgent.` : "Everything is above its reorder level.", read, blocks: low.length ? [{ kind: "rows", rows: low.slice(0, 8).map(stockRow) }] : undefined, next: low.length && c.can("inventory.manage_purchase_orders") ? ["Draft a purchase order for low stock", "What expires soon?"] : ["What expires soon?"] };
    },
  },
  {
    id: "platform", needs: ["platform.view"], test: /\b(hospitals?|trials?|mrr|subscriptions?|usage|limits?|onboarding|plans?|revenue|tenants?)\b/i,
    run: (text, c) => {
      const all = c.list("tenants");
      const read = [`Read ${plural(all.length, "hospital account")}`];
      const row = (value: (t: (typeof all)[number]) => string) => (t: (typeof all)[number]): Row => ({ id: t.id, title: t.name, detail: `${t.plan} plan, ${t.city}`, value: value(t), to: { screen: "tenants", params: { id: t.id } } });
      if (/usage|limit/i.test(text)) {
        const near = all.filter((t) => t.aiTasks / PLAN_TASKS[t.plan] > 0.8);
        return { text: near.length ? `**${near.map((t) => t.name).join(", ")}** ${near.length === 1 ? "is" : "are"} above 80% of the plan.` : "Every hospital is well inside its plan.", read, blocks: [{ kind: "bars", title: "AI tasks this month", unit: "Tasks", items: [...all].sort((a, b) => b.aiTasks - a.aiTasks).slice(0, 6).map((t) => ({ label: t.name, value: t.aiTasks })) }] };
      }
      if (/trial|onboard/i.test(text)) {
        const list = all.filter((t) => t.stage !== "Live");
        return { text: `**${plural(list.length, "hospital")}** ${list.length === 1 ? "is" : "are"} not live yet.`, read, blocks: [{ kind: "rows", rows: list.map(row((t) => t.stage)) }] };
      }
      const mrr = all.reduce((n, t) => n + t.mrr, 0);
      return { text: `Recurring revenue is **${inr(mrr)}** a month from ${plural(all.filter((t) => t.status === "Active").length, "active hospital")}.`, read, blocks: [{ kind: "bars", title: "Revenue each month", unit: "Revenue", money: true, items: [...all].filter((t) => t.mrr).sort((a, b) => b.mrr - a.mrr).map((t) => ({ label: t.name, value: t.mrr })) }], next: ["Who is on trial?", "Who is close to a limit?"] };
    },
  },
  {
    id: "money", needs: ["billing.view", "reports.finance"], test: /\b(revenue|collect\w*|came in|payments?|paid|earn\w*|outstanding|overdue|unpaid|invoices?|dues?|bills?|money)\b/i,
    run: (text, c) => {
      const invoices = c.list("invoices");
      const read = [`Read ${plural(invoices.length, "invoice")}`];
      if (/outstanding|overdue|unpaid|due|owe/i.test(text)) {
        const open = invoices.filter((i) => invoiceDue(i) > 0).sort((a, b) => a.dueDate.localeCompare(b.dueDate));
        const late = open.filter((i) => paymentStatus(i) === "Overdue");
        return { text: open.length ? `**${inr(open.reduce((n, i) => n + invoiceDue(i), 0))}** is still to come in on ${plural(open.length, "invoice")}. ${late.length ? `${plural(late.length, "is", "are")} past the due date.` : "None is late."}` : "Every invoice is paid.", read, blocks: open.length ? [{ kind: "rows", rows: open.slice(0, 6).map((i) => ({ id: i.id, face: true, title: i.patientName, detail: `${i.id}, due ${fmtDate(i.dueDate)}`, value: inr(invoiceDue(i)), tone: paymentStatus(i) === "Overdue" ? "bad" : "neutral" })), more: { label: "Open all", to: { screen: "outstanding" } } }] : undefined };
      }
      const payments = invoices.flatMap((i) => i.payments);
      const todays = payments.filter((p) => toISO(new Date(p.at)) === c.today);
      const methods = ["UPI", "Card", "Cash", "Bank transfer"].map((m) => ({ label: m, value: payments.filter((p) => p.method === m).reduce((n, p) => n + p.amount, 0) })).filter((x) => x.value > 0);
      return { text: `**${inr(todays.reduce((n, p) => n + p.amount, 0))}** came in today, in ${plural(todays.length, "payment")}. All invoices together have ${inr(invoices.reduce((n, i) => n + invoicePaid(i), 0))} paid.`, read, blocks: [{ kind: "bars", title: "How people paid", unit: "Received", money: true, items: methods }], next: ["What is overdue?", ...(c.can("billing.view") ? ["Any refunds waiting?"] : [])] };
    },
  },
  {
    id: "add-report", needs: ["portal.add_reports"], test: /\b(add|upload|send|share|attach|give)\b.*\b(reports?|files?|pdf|photos?|pictures?|images?|videos?|x-?rays?|scans?|tests?|results?|documents?)\b/i,
    run: () => ({ text: "You can add a PDF, a photo or a video from any lab. Your doctors here can then open it.", read: [], blocks: [{ kind: "rows", rows: [{ id: "add", title: "Add a report", detail: "PDF, photo or video", to: { screen: "portal-documents", params: { add: "1" } } }] }] }),
  },
  {
    id: "my-bills", needs: ["portal.view"], test: /\b(bills?|pay|due|owe|invoices?)\b/i,
    run: (_t, c) => {
      const open = c.list("invoices").filter((i) => invoiceDue(i) > 0);
      return { text: open.length ? `You have **${inr(open.reduce((n, i) => n + invoiceDue(i), 0))}** to pay on ${plural(open.length, "bill")}.` : "You have nothing to pay.", read: ["Read your bills"], blocks: open.length ? [{ kind: "rows", rows: open.map((i) => ({ id: i.id, title: i.items[0]?.description ?? i.id, detail: `${i.id}, due ${fmtDate(i.dueDate)}`, value: inr(invoiceDue(i)), to: { screen: "portal-bills" } })) }] : undefined };
    },
  },
  {
    id: "my-visits", needs: ["portal.view"], test: /\b(visits?|appointments?|when|next|doctors?|tomorrow|today)\b/i,
    run: (_t, c) => {
      const next = c.list("appointments").filter((a) => a.date >= c.today && live(a) && a.status !== "Completed").sort(byTime);
      return next.length ? { text: `Your next visit is **${fmtWeekday(next[0].date)} at ${fmtTime(next[0].time)}** with ${c.find("doctors", next[0].doctorId)?.name}.`, read: ["Read your visits"], blocks: [{ kind: "rows", rows: next.map((a) => ({ id: a.id, title: c.find("doctors", a.doctorId)?.name ?? "", detail: `${fmtWeekday(a.date)}, ${fmtTime(a.time)}. ${a.id}`, value: a.status, to: { screen: "portal-appointments" } })) }], next: ["Do I have anything to pay?"] } : { text: "You have no visit booked.", read: ["Read your visits"], next: ["Book a skin doctor", "Book a general check-up"] };
    },
  },
  {
    id: "my-documents", needs: ["portal.view"], test: /\b(prescriptions?|documents?|records?|reports?|medicines?|x-?rays?|scans?|ecg|blood tests?)\b/i,
    run: (text, c) => {
      const patient = c.list("patients")[0];
      const [notes, doctors] = [c.list("notes"), c.list("doctors")];
      const more = { label: "Open my records", to: { screen: "portal-documents" as const } };
      if (patient && /\b(prescriptions?|medicines?)\b/i.test(text)) {
        const list = medicinesOf(patient, notes, doctors);
        const now = list.filter((m) => m.now);
        return { text: list.length ? `You have ${plural(now.length, "medicine")} on record now. Please ask your doctor before you change anything.` : "There is no medicine on your record.", read: ["Read your prescriptions"], blocks: list.length ? [{ kind: "rows", rows: (now.length ? now : list).slice(0, 5).map((m) => ({ id: m.id, title: m.name, detail: m.dose, value: m.to ? `Until ${fmtDate(m.to)}` : `Since ${fmtDate(m.from)}` })), more }] : undefined };
      }
      const files = recordsOf({ patient, doctors }).filter((f) => !/x-?ray|scan/i.test(text) || f.kind === "scan");
      return { text: files.length ? `You have ${plural(files.length, "file")} here. Your doctor can explain what they mean.` : "There is nothing like that on your record yet.", read: ["Read your records"], blocks: files.length ? [{ kind: "rows", rows: files.slice(0, 5).map((f) => ({ id: f.id, title: f.title, detail: f.detail, value: fmtDate(f.date), to: more.to })), more }] : undefined };
    },
  },
  {
    id: "vitals", needs: ["patients.record_vitals"], test: /\bvitals?\b/i,
    run: (_t, c) => {
      const done = new Set(c.list("vitals").filter((v) => toISO(new Date(v.at)) === c.today).map((v) => v.patientId));
      const list = c.list("appointments").filter((a) => a.date === c.today && (a.status === "Confirmed" || a.status === "Checked in") && !done.has(a.patientId)).sort(byTime);
      return { text: list.length ? `**${plural(list.length, "patient")}** still need${list.length === 1 ? "s" : ""} vitals before the visit.` : "Vitals are recorded for everyone today.", read: ["Compared today’s visits with today’s readings"], blocks: list.length ? [{ kind: "rows", rows: list.map((a) => ({ ...visitRow(c)(a), visitId: undefined, to: { screen: "patient-profile", params: { id: a.patientId } } })) }] : undefined };
    },
  },
  {
    id: "tasks", needs: ["tasks.view", "dashboard.view"], test: /\b(tasks?|to-?do|follow-?ups?|what should i do|next up|priorit\w+)\b/i,
    run: (text, c) => {
      const me = [c.session.user.doctorId, c.session.user.staffId];
      if (!c.can("tasks.view")) { const t = c.list("tasks").filter((x) => !x.done); return { text: t.length ? `**${plural(t.length, "task")}** open.` : "No open tasks.", read: ["Read the task list"], blocks: t.length ? [{ kind: "rows", rows: t.map((x) => ({ id: x.id, title: x.title, detail: x.detail, to: x.link })) }] : undefined }; }
      const rows: Row[] = /follow/i.test(text)
        ? c.list("followUps").filter((f) => f.status === "Pending").sort((a, b) => a.dueOn.localeCompare(b.dueOn)).map((f) => ({ id: f.id, title: c.find("patients", f.patientId)?.name ?? f.patientId, detail: f.reason, value: f.dueOn < c.today ? "Overdue" : f.dueOn === c.today ? "Today" : fmtDate(f.dueOn), tone: f.dueOn < c.today ? "bad" : "neutral", to: { screen: "patient-profile", params: { id: f.patientId } } }))
        : c.list("clinicalTasks").filter((t) => !t.done && me.includes(t.assigneeId)).sort((a, b) => Number(b.priority === "Urgent") - Number(a.priority === "Urgent") || a.dueAt.localeCompare(b.dueAt)).map((t) => ({ id: t.id, title: t.title, detail: c.find("patients", t.patientId)?.name, value: t.priority === "Urgent" ? "Urgent" : undefined, tone: t.priority === "Urgent" ? "bad" : "neutral", to: { screen: "patient-profile", params: { id: t.patientId } } }));
      return { text: rows.length ? `**${rows.length}** to do. I put the urgent ones first, then the earliest.` : "Nothing is waiting for you.", read: [/follow/i.test(text) ? "Read your follow-ups" : "Read your clinical tasks"], blocks: rows.length ? [{ kind: "rows", rows: rows.slice(0, 8) }] : undefined };
    },
  },
  {
    id: "agents", needs: ["ai.view"], test: /\b(agents?|ai receptionist|what did (the )?ai|automation)\b/i,
    run: (_t, c) => {
      const agents = c.list("agents");
      const issues = agents.filter((a) => a.issue || !a.enabled);
      return { text: `Agents finished **${num(agents.reduce((n, a) => n + a.completed, 0))} tasks** today.${issues.length ? ` ${issues.map((a) => a.name).join(", ")} ${issues.length === 1 ? "needs" : "need"} attention.` : " All of them are healthy."}`, read: [`Read ${plural(agents.length, "agent log")}`], blocks: [{ kind: "bars", title: "Tasks done today", unit: "Tasks", items: [...agents].sort((a, b) => b.completed - a.completed).map((a) => ({ label: a.name, value: a.completed })) }], next: ["What needs approval?"] };
    },
  },
  {
    id: "staff", needs: ["staff.view"], test: /\b(staff|absent|attendance|shifts?|nurses?)\b/i,
    run: (_t, c) => {
      const team = c.list("staff").filter((s) => s.status === "Active");
      const out = team.filter((s) => s.attendance === "Absent" || s.attendance === "On leave" || s.attendance === "Late");
      return { text: `**${team.length - out.filter((s) => s.attendance !== "Late").length} of ${team.length}** people are in today.`, read: [`Read attendance for ${plural(team.length, "person", "people")}`], blocks: out.length ? [{ kind: "rows", rows: out.map((s) => ({ id: s.id, face: true, title: s.name, detail: `${s.role}, ${c.find("branches", s.branchId)?.city ?? ""}`, value: s.attendance, tone: s.attendance === "Absent" ? "bad" : "warn" })), more: { label: "Open staff", to: { screen: "staff" } } }] : undefined };
    },
  },
  {
    id: "summarise", needs: ["patients.view"], test: /\b(summar\w+|tell me about|who is|find|show me|patient|record of|history)\b/i,
    run: (text, c) => {
      const hits = findPerson(text, c.list("patients"));
      const read = [`Searched ${plural(c.list("patients").length, "patient record")}`];
      if (!hits.length) return undefined;
      if (hits.length > 1) return { text: `**${hits.length} people** match. Which one?`, read, blocks: [{ kind: "rows", rows: hits.slice(0, 6).map(patientRow) }] };
      const p = hits[0];
      return { text: patientBrief(p, c), read: [...read, "Read this patient’s visits"], blocks: [{ kind: "rows", rows: [patientRow(p)] }], next: c.can("appointments.create") ? [`Book ${p.name}`] : undefined };
    },
  },
  {
    id: "visits", needs: ["appointments.view"], test: /\b(visits?|appointments?|bookings?|coming|today|tomorrow|busy|schedule|calendar|day)\b/i,
    run: (text, c) => {
      const date = parseDate(text, c.today) ?? c.today;
      const doctors = findPerson(text, c.list("doctors"));
      const department = doctors.length ? undefined : findDepartment(text, c.list("departments"));
      const list = c.list("appointments").filter((a) => a.date === date && live(a) && (!doctors.length || doctors.some((d) => d.id === a.doctorId)) && (!department || a.departmentId === department.id)).sort(byTime);
      const read = [`Read ${plural(c.list("appointments").length, "appointment")}`];
      const where = doctors.length === 1 ? ` with ${doctors[0].name}` : department ? ` in ${department.name}` : "";
      if (!list.length) return { text: `No visits${where} ${dayName(c, date)}.`, read, next: ["Who is free tomorrow?"] };
      const pending = list.filter((a) => a.status === "Pending").length;
      const ai = list.filter((a) => a.source === "AI Agent").length;
      return { text: `**${plural(list.length, "visit")}**${where} ${dayName(c, date)}, the first at ${fmtTime(list[0].time)}.${pending ? ` ${plural(pending, "one is", "are")} not confirmed yet.` : ""}${ai ? ` The AI Receptionist booked ${ai}.` : ""}`, read, blocks: [{ kind: "rows", rows: list.slice(0, 8).map(visitRow(c)), more: { label: "Open appointments", to: { screen: "appointments" } } }], next: pending && c.can("appointments.edit") ? ["Confirm pending visits", "Who is free today?"] : ["Who is free today?"] };
    },
  },
];

const stockRow = (p: Product): Row => ({ id: p.id, title: p.name, detail: `Reorder at ${num(p.reorderLevel)}`, value: p.quantity ? `${num(p.quantity)} left` : "Out", tone: p.quantity ? "warn" : "bad", level: Math.min(1, p.quantity / p.reorderLevel) });

function book(text: string, c: AssistantContext, memory: Memory): Reply {
  const mine = c.session.base === "patient";
  const doctors = c.session.base === "doctor" ? c.list("doctors").filter((d) => d.id === c.session.user.doctorId) : c.list("doctors");
  // "with Dr. Kulkarni" is the doctor; the rest of the sentence is about the patient.
  const [, withDoctor = ""] = text.match(/\b(?:with|dr\.?|doctor)\s+(.+)/i) ?? [];
  const about = withDoctor ? text.slice(0, text.toLowerCase().indexOf(withDoctor.toLowerCase())) : text;
  const who: ReturnType<typeof whoIs> = mine ? { patient: c.list("patients")[0] } : whoIs(about, c, { ...memory, about: memory.patientId ?? memory.about });
  // "book zorro khan" in small letters: a word the booking can't explain is a name, so nobody else gets booked.
  const extra = !mine && !who.many && !memory.patientId && !(who.patient && findPerson(about, [who.patient]).length) ? about.toLowerCase().replace(/\b(book|schedule|fix|make|get|doctor|dr|someone|somebody|general|check|checkup|with|and|an?|the|visit|appointment|slot|consultation|for|her|him|them|this|next|first|free|patient|please|new|fix|follow|up|online|on|at|in|of|to|again|am|pm|morning|afternoon|evening|today|tomorrow|day|after|week|weeks|month|days|(mon|tues?|wednes|wed|thurs?|fri|satur|sat|sun)(day)?|\d+(st|nd|rd|th)?|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|two|one|three)\b/g, "").match(/\p{L}{3,}/u)?.[0] : undefined;
  const stranger = who.unknown ?? (extra && !findDepartment(extra, c.list("departments")) && !c.list("departments").some((d) => d.name.toLowerCase().includes(extra)) ? extra : undefined);
  const people = who.many ?? [];
  const patient = stranger ? undefined : who.patient;
  const named = findPerson(withDoctor || (patient ? "" : text), doctors);
  const department = findDepartment(text, c.list("departments"));
  const kept: Memory = { patientId: patient?.id, doctorId: named[0]?.id ?? (department ? undefined : memory.doctorId), departmentId: department?.id ?? memory.departmentId, date: parseDate(text, c.today) ?? memory.date };
  const read = mine ? ["Read your details"] : [`Searched ${plural(c.list("patients").length, "patient record")}`];
  if (!patient) return { text: people.length > 1 ? `**${people.length} patients** match. Which one?` : stranger ? `I can’t find **${stranger}** among the patients you may see. Check the spelling, or register them first.` : "Who is the visit for? Say the patient’s name or ID.", read, memory: kept, blocks: people.length > 1 ? [{ kind: "rows", rows: people.slice(0, 5).map(patientRow) }] : undefined, next: people.slice(0, 3).map((p) => `Book ${p.id}`) };
  const choice = kept.doctorId ? doctors.filter((d) => d.id === kept.doctorId) : c.session.base === "doctor" ? doctors : kept.departmentId ? doctors.filter((d) => d.departmentId === kept.departmentId) : [];
  if (!choice.length) return { text: mine ? "Which department would you like?" : `Which doctor or department should **${patient.name}** see?`, read, memory: kept, next: c.list("departments").filter((d) => d.status === "Active").slice(0, 4).map((d) => d.name) };
  const busy = c.busy();
  const from = kept.date ?? c.today;
  const options = choice.map((d) => {
    const free = freeSlots(d, from, busy).map((s) => s.time);
    const asked = readTime(text, free);
    const hit = asked ? { date: from, time: asked } : /morning/i.test(text) ? free.filter((t) => t < "12:00").map((time) => ({ date: from, time }))[0] : /evening|afternoon/i.test(text) ? free.filter((t) => t >= "12:00").map((time) => ({ date: from, time }))[0] : undefined;
    return { d, missed: taken(text, free), slot: hit ?? nextFree(d, from, busy) };
  }).filter((x) => x.slot).sort((a, b) => `${a.slot!.date}${a.slot!.time}`.localeCompare(`${b.slot!.date}${b.slot!.time}`));
  if (!options.length) return { text: "I found no free slot in the two weeks after that date. Try another doctor or department.", read, memory: kept };
  const { d, slot, missed } = options[0];
  const others = freeSlots(d, slot!.date, busy).map((s) => s.time).filter((t) => t !== slot!.time).slice(0, 3);
  return {
    text: `${kept.date && slot!.date !== kept.date ? `Nothing is free ${dayName(c, kept.date)}. The next slot` : `${missed}This slot`} is free. Check it, then book.`, read: [...read, `Checked the hours and bookings of ${plural(choice.length, "doctor")}`], memory: kept,
    blocks: [{ kind: "proposal", proposal: {
      id: `book-${patient.id}-${d.id}-${slot!.date}-${slot!.time}`, title: mine ? "Book your visit" : `Book ${patient.name}`, when: { date: slot!.date, time: slot!.time }, facts: [["Doctor", `${d.name}, ${d.specialization}`], ["When", `${fmtWeekday(slot!.date)} at ${fmtTime(slot!.time)}`], ["Where", c.find("branches", d.branchId)?.name ?? ""], ["Fee", inr(d.fee)]], approveLabel: "Book visit",
      run: async () => {
        const a = await bookAppointment({ patientId: patient.id, patientName: patient.name, phone: patient.phone, age: patient.age, gender: patient.gender, doctorId: d.id, date: slot!.date, time: slot!.time, type: "In-person", reason: "Booked through the assistant", source: mine ? "Website" : "Reception", status: mine && !c.settings?.appointments.autoConfirm ? "Pending" : "Confirmed" });
        booked.set(`${patient.id}${d.id}${slot!.date}${slot!.time}`, a.id);
        return `Booked. The reference is **${a.id}**.`;
      },
      undo: async () => { const id = booked.get(`${patient.id}${d.id}${slot!.date}${slot!.time}`); if (id) await cancelAppointment(id, "Undone in the assistant"); },
    } }],
    next: others.map((t) => `${fmtTime(t)} instead`),
  };
}
const booked = new Map<string, string>();

const MEDICAL = /\b(safe (to|for)|is (it|that|this) safe|can (i|we|she|he|they) (give|take|have|stop)|should (i|we) (give|stop|start|change|prescribe)|diagnos\w*|dos(e|age)s?|symptoms?|side effects?|treat(ment|ed)?|cure|should (i|he|she|they|the patient) (take|stop|eat)|what (medicine|tablet|drug)|is (it|this) serious|interpret|normal range|prescribe)\b/i;

const CHANGES = new Set(["cancel", "move", "sell", "pay"]);
const WRITING = new Set(["note", "record-vitals", "task-add", "reply", "message-desk"]);

export function answer(input: string, c: AssistantContext, memory: Memory = {}): Reply {
  const text = input.trim();
  if (c.session.base === "patient" && isUrgent(text)) return { text: "**This may be an emergency. Call 112 or 108 now**, or go to the nearest emergency room. Do not wait for a reply here.", read: [] };
  if (/^(what can you do|help|what else can you do|how do you work)\b/i.test(text)) return { text: "I read the records your role may see, and prepare work for you to approve. Type **@** to name someone. Try one of these.", read: [], next: suggestions(c) };
  if (memory.pending && !text.endsWith("?")) { const r = answerPending(text, c, memory); if (r) return r; }
  const allowed = (i: Intent) => !i.needs || i.needs.some(c.can);
  const said = [...SKILLS, ...INTENTS].filter((i) => i.test.test(text));
  const named = said.filter((i) => !i.wide);
  const refuse = (i: Intent): Reply => ({ text: `Your role does not include that. It needs the permission “${labelOf(i.needs!.find((p) => !p.startsWith("portal.")) ?? i.needs![0])}”.`, read: [], next: suggestions(c).slice(0, 3) });
  // Someone's own words may name a dose or a treatment. Writing them down is not advice.
  for (const i of SKILLS.filter((x) => WRITING.has(x.id) && allowed(x) && x.test.test(text))) { const r = i.run(text, c, memory); if (r) return r; }
  if (MEDICAL.test(text)) return factsInstead(text, c, memory) ?? { text: c.session.base === "patient" ? "I can’t give medical advice. I can book you a visit with a doctor, or you can write to the front desk." : "I can’t advise on diagnosis, medicines or treatment. I can find the record, the visit or a free slot.", read: [], next: c.session.base === "patient" ? ["Book a general check-up"] : suggestions(c).slice(0, 2) };
  if (/^(open|go to|take me to|show)\b/i.test(text)) {
    const want = text.replace(/^(open|go to|take me to|show)( me)?( the| my)?\s*/i, "").toLowerCase().replace(/ (page|screen)$/, "");
    const route = want.length > 2 && routesOf(c.session.area).filter((r) => (r.icon || r.own) && mayOpen(r, c.session.base, c.can)).find((r) => r.title.toLowerCase().includes(want));
    if (route) return { text: `Opening **${route.title}**.`, read: [], go: { screen: route.screen } };
  }
  // Asked to do something this role may not do, say so. Never answer a nearby question instead.
  const barred = named.find((i) => CHANGES.has(i.id) && !allowed(i));
  if (barred) return refuse(barred);
  // A booking in progress takes short answers like "Cardiology" or "11 AM instead".
  if (memory.patientId && !named.some((i) => i.id !== "visits" && i.id !== "free")) { const r = book(text, c, memory); if (r) return r; }
  for (const i of said.filter(allowed)) { const r = i.run(text, c, memory); if (r) return r; }
  const refused = named.find((i) => !allowed(i) && (c.session.base === "patient" || i.needs!.some((p) => !/^(portal|platform)\./.test(p))));
  if (refused) return refuse(refused);
  if (c.can("patients.view")) { const r = INTENTS.find((i) => i.id === "summarise")!.run(text, c, memory); if (r) return r; }
  return { text: "I did not understand that. This demo assistant follows rules, so short and direct works best. Here are some things I can do for you.", read: [], next: suggestions(c) };
}

/** What to offer someone who has not typed anything. Different for each role, and only what they may do. */
export function suggestions(c: AssistantContext): string[] {
  switch (c.session.base) {
    case "super_admin": return ["Who is on trial?", "Who is close to a limit?", "Revenue by hospital", "Write a daily report"];
    case "owner": return ["How was today?", "What needs approval?", "What is overdue?", "Draft a purchase order for low stock"];
    case "admin": return ["Who is absent today?", "Confirm pending visits", "Reply to the most urgent chat", "Write a daily report"];
    case "doctor": { const condition = c.list("patients").flatMap((p) => p.conditions)[0]; return ["Prepare me for my next patient", "What does my day look like?", ...(condition ? [`Which patients have ${condition.toLowerCase()}?`] : []), "What are my tasks?"]; }
    case "receptionist": return ["Confirm pending visits", "Who is waiting?", "Who is free today?", "Reply to the most urgent chat"];
    case "pharmacist": return ["What is low in stock?", "How much paracetamol is left?", "What expires soon?", "Which orders are open?"];
    case "accountant": return ["What is overdue?", "How much came in today?", "Any refunds waiting?", "Write a daily report"];
    case "nurse": return ["Whose vitals are missing?", "Prepare me for the next patient", "What are my tasks?", "Write a shift handover"];
    case "store_manager": return ["Which stock requests can go out?", "What is low in stock?", "Which orders are open?", "Draft a purchase order for low stock"];
    default: return ["When is my next visit?", "Book a skin doctor", "Do I have anything to pay?", "Message the front desk"];
  }
}
