import type { Agent, AiActivity, Appointment, AppNotification, Conversation, Doctor, Message, MessageFrom, Patient, Task, Workflow } from "@/types";
import { fmtTime, fmtWeekday, inr } from "@/lib/utils/format";

const ago = (now: Date, minutes: number) => new Date(now.getTime() - minutes * 60_000).toISOString();

export function seedAgents(now: Date): Agent[] {
  const a = (id: string, name: string, description: string, completed: number, failed: number, last: number, can: string[], cannot: string[], rest: Partial<Agent> = {}): Agent => ({
    id, name, description, completed, failed, can, cannot, enabled: true, requireApproval: false, lastActivityAt: ago(now, last), ...rest,
  });
  return [
    a("AG-1", "AI Receptionist", "Answers patients on WhatsApp and the website, and hands over to a person when it should.", 64, 1, 3,
      ["Answer questions about timings, fees and directions", "Book, move and cancel appointments", "Hand a conversation to the front desk"],
      ["Discuss symptoms, results or medicines", "Share one patient’s details with another"]),
    a("AG-2", "Appointment Agent", "Turns booking requests into slots, and fills gaps left by cancellations.", 31, 1, 3,
      ["Create, move and cancel bookings", "Offer freed slots to waiting patients"], ["Book outside a doctor’s hours", "Decide who is seen first"]),
    a("AG-3", "Doctor Availability Agent", "Watches leave, breaks and overruns, and flags the visits they affect.", 14, 0, 18,
      ["Read doctor schedules and leave", "Suggest new slots for affected visits"], ["Change a doctor’s hours", "Move a visit without approval"], { requireApproval: true }),
    a("AG-4", "Patient Communication Agent", "Sends reminders, directions and follow-up messages written by your team.", 42, 2, 6,
      ["Send approved message templates", "Record confirmations and declines"], ["Write medical advice", "Message patients who opted out"],
      { issue: "WhatsApp Business is not set up yet, so 2 reminders could not be sent." }),
    a("AG-5", "Hospital Admin Agent", "Prepares the daily brief, open tasks and staffing gaps for administrators.", 9, 0, 41,
      ["Read rosters, tasks and daily totals", "Draft roster changes"], ["Approve leave", "Change roles or permissions"], { requireApproval: true }),
    a("AG-6", "Inventory Agent", "Checks stock and expiry dates, and drafts purchase orders.", 12, 0, 27,
      ["Read stock levels and expiry dates", "Draft purchase orders"], ["Send an order without approval", "Suggest a different medicine to a patient"], { requireApproval: true }),
    a("AG-7", "Billing Assistant", "Drafts invoices from completed visits and prepares payment reminders.", 18, 0, 52,
      ["Draft invoices from the price list", "Prepare payment reminders"], ["Give discounts or refunds", "Take a payment"], { requireApproval: true }),
  ];
}

/* ---------- Conversations ---------- */

type Line = [from: "p" | "a" | "h" | "n" | "s", text: string];
type Draft = {
  /** Index into the seeded patients. */
  who: number;
  /** Minutes since the last message. */
  last: number;
  status: Conversation["status"];
  human?: string;
  reason?: string;
  unread?: number;
  linked?: boolean;
  lines: Line[];
};
const FROM: Record<Line[0], MessageFrom> = { p: "patient", a: "ai", h: "human", n: "note", s: "system" };

export function seedConversations(now: Date, patients: Patient[], doctors: Doctor[], appointments: Appointment[]): Conversation[] {
  const visit = (who: number) => {
    const a = appointments.find((x) => x.patientId === patients[who].id)!;
    const d = doctors.find((x) => x.id === a.doctorId)!;
    return { id: a.id, doctor: d.name, when: `${fmtWeekday(a.date)} at ${fmtTime(a.time)}`, fee: inr(d.fee), time: fmtTime(a.time) };
  };
  const booked = appointments.slice(0, 9).map((a) => patients.findIndex((p) => p.id === a.patientId));
  const [w0, w1, w2, w3, w4, w5, w6, w7, w8] = booked;
  const v = booked.map(visit);

  const drafts: Draft[] = [
    { who: w0, last: 3, status: "Open", linked: true, lines: [
      ["p", "I want to book an appointment with a cardiologist."], ["a", "Certainly. Would you prefer an appointment today or tomorrow?"],
      ["p", "Tomorrow morning."], ["a", "Dr. Sharma is available at 10:00 AM and 11:30 AM. Which slot would you prefer?"],
      ["p", "10 AM."], ["a", `Your appointment request is confirmed. Your booking reference is ${v[0].id}.`]] },
    { who: 60, last: 5, status: "Human handoff", human: undefined, reason: "Mentioned chest pain", unread: 1, lines: [
      ["p", "My father has chest pain since morning. Which tablet should he take?"],
      ["a", "I can’t give medical advice. Chest pain can be an emergency: please call 112, or 108 for an ambulance, or bring him to our emergency desk now. I am also alerting our front desk."],
      ["s", "AI Receptionist handed this conversation to the front desk"], ["p", "Ok we are leaving now"]] },
    { who: w1, last: 9, status: "Open", linked: true, lines: [
      ["p", "Hi, is my appointment tomorrow confirmed?"], ["a", `Yes. You are booked with ${v[1].doctor} on ${v[1].when}. Your reference is ${v[1].id}.`], ["p", "Thank you"]] },
    { who: 62, last: 14, status: "Human handoff", human: "Riya Kamble", reason: "Asked about a bill", unread: 2, lines: [
      ["p", "I was charged twice for the X-ray last week"], ["a", "I’m sorry about that. A person needs to check this with our billing desk, so I am passing you to them."],
      ["s", "Assigned to Riya Kamble"], ["h", "Hello, this is Riya from the front desk. Could you send a photo of both receipts?"], ["p", "Sending now"], ["p", "The second one is from the evening"]] },
    { who: w2, last: 22, status: "Open", linked: true, lines: [
      ["p", "Doctor ki fees kitni hai?"], ["a", `${v[2].doctor} ki consultation fee ${v[2].fee} hai. Aapki booking ${v[2].when} ki hai. Aur kuch madad chahiye?`], ["p", "Nahi, theek hai"]] },
    { who: w3, last: 31, status: "Pending", linked: true, lines: [
      ["p", "Can I come a little later tomorrow?"], ["a", `Your visit with ${v[3].doctor} is at ${v[3].time}. Would you like a later slot the same day, or another day?`]] },
    { who: 64, last: 38, status: "Human handoff", reason: "Asked for a person", unread: 1, lines: [
      ["p", "I need to talk to someone about my mother’s admission"], ["a", "Of course. I am passing you to our front desk. They will reply here."], ["s", "AI Receptionist handed this conversation to the front desk"], ["p", "Please call if possible"]] },
    { who: w4, last: 55, status: "Resolved", linked: true, lines: [
      ["p", "Where do I park?"], ["a", "There is patient parking at the main gate, free for the first two hours. Please arrive 10 minutes before your appointment."], ["p", "Great"]] },
    { who: 66, last: 63, status: "Pending", unread: 1, lines: [
      ["p", "Do you have a skin doctor?"], ["a", "Yes, our Dermatology department sees patients six days a week. Would you prefer an appointment today or tomorrow?"], ["p", "What are the timings"]] },
    { who: w5, last: 88, status: "Resolved", linked: true, lines: [
      ["a", `Reminder: you have an appointment with ${v[5].doctor} on ${v[5].when}. Reply 1 to confirm or 2 to change it.`], ["p", "1"], ["a", "Thank you, your visit is confirmed."]] },
    { who: 68, last: 104, status: "Open", human: "Jyoti More", lines: [
      ["p", "Is the lab open on Sunday?"], ["h", "Yes, sample collection is open from 8:00 AM to 12:00 PM on Sundays."], ["n", "Asked twice this month. Add Sunday lab hours to the receptionist’s answers."], ["p", "Ok thanks"]] },
    { who: w6, last: 126, status: "Resolved", linked: true, lines: [
      ["p", "Can the visit be online instead?"], ["a", `${v[6].doctor} does offer online visits. I have asked the front desk to change booking ${v[6].id} and they will confirm here.`], ["h", "Done. You will get a video link one hour before the visit."]], human: "Aditya Pawar" },
    { who: 70, last: 150, status: "Pending", lines: [
      ["p", "Vaccination for my 9 month old"], ["a", "Our Paediatrics department does vaccination visits every day. Would you prefer an appointment today or tomorrow?"]] },
    { who: w7, last: 185, status: "Resolved", linked: true, lines: [
      ["p", "What should I bring for my visit?"], ["a", "Please bring a photo ID, earlier reports if you have them, and your current prescriptions. The doctor will tell you if anything else is needed."], ["p", "Ok"]] },
    { who: 72, last: 214, status: "Resolved", lines: [
      ["p", "Pharmacy open now?"], ["a", "The pharmacy at our Baner branch is open from 8:00 AM to 9:00 PM."], ["p", "👍"]] },
    { who: 74, last: 260, status: "Resolved", human: "Riya Kamble", lines: [
      ["p", "Need a copy of my discharge summary"], ["a", "A person at our front desk can help with records. I am passing this on."], ["s", "Assigned to Riya Kamble"], ["h", "You can collect it at the records desk with your photo ID, any day between 10 and 5."], ["p", "Thank you Riya"]] },
    { who: w8, last: 330, status: "Resolved", linked: true, lines: [
      ["p", "Appointment book karna hai"], ["a", "Zaroor. Kis department ke liye?"], ["p", "Same as last time"], ["a", `Aapki booking ${v[8].doctor} ke saath ${v[8].when} ho gayi hai. Reference: ${v[8].id}.`]] },
    { who: 76, last: 1480, status: "Resolved", lines: [
      ["p", "Can I change the dose of my BP tablet?"], ["a", "I can’t advise on medicines. Please ask your doctor before you change anything. Shall I book a visit with your doctor?"], ["p", "No I will call"]] },
    { who: 78, last: 1610, status: "Resolved", lines: [
      ["p", "Address of Nashik branch please"], ["a", "Aarohan Nashik is at 52 College Road, Nashik 422005. It is open from 9:00 AM to 8:00 PM."]] },
    { who: 80, last: 1755, status: "Resolved", human: "Neelam Gupta", lines: [
      ["p", "Can I pay the balance by UPI?"], ["a", "Yes. Our billing desk will help you with that here."], ["h", "You can pay by UPI at any billing counter. Please quote your invoice number."], ["p", "Paid at counter today"]] },
  ];

  return drafts.map((d, i) => {
    const p = patients[d.who];
    const appt = d.linked ? appointments.find((a) => a.patientId === p.id) : undefined;
    const messages: Message[] = d.lines.map(([from, text], n) => ({
      id: `MSG-${i + 1}-${n + 1}`,
      from: FROM[from], text,
      author: from === "h" || from === "n" ? d.human : undefined,
      at: ago(now, d.last + (d.lines.length - 1 - n) * 2),
      status: from === "a" || from === "h" ? (n === d.lines.length - 1 ? "delivered" : "read") : undefined,
    }));
    return {
      id: `CON-${i + 1}`, patientId: p.id, name: p.name, phone: p.phone, branchId: p.branchId, status: d.status, messages,
      handler: d.human || d.status === "Human handoff" ? "human" : "ai",
      assignee: d.human, handoffReason: d.reason, unread: d.unread ?? 0, appointmentId: appt?.id,
      memory: { step: "idle" },
    };
  });
}

/* ---------- What the agents did ---------- */

export function seedActivities(now: Date, appointments: Appointment[], doctors: Doctor[], conversations: Conversation[]): AiActivity[] {
  const first = appointments[0];
  const second = appointments[1];
  const cancelled = appointments.find((a) => a.status === "Cancelled")!;
  const onLeave = doctors[4];
  const doc = (id: string) => doctors.find((d) => d.id === id)!.name;
  const from = fmtWeekday(onLeave.leaves[0].from);
  const list: Omit<AiActivity, "id" | "at">[] = [
    { agentId: "AG-1", branchId: first.branchId, title: `Booked ${first.patientName} with ${doc(first.doctorId)}`, channel: "WhatsApp", conversationId: conversations[0].id, appointmentId: first.id,
      request: "I want to book an appointment with a cardiologist.", interpretation: "New booking. Department: Cardiology. Preferred time: tomorrow morning.",
      actions: [{ label: "Checked Cardiology slots for tomorrow morning", detail: "Two times offered: 10:00 AM and 11:30 AM", ok: true }, { label: "Reserved the 10:00 AM slot", detail: doc(first.doctorId), ok: true }, { label: "Sent the booking reference", detail: first.id, ok: true }],
      result: `Appointment ${first.id} created for ${fmtWeekday(first.date)} at ${fmtTime(first.time)}.`, outcome: "Success", approval: "Not required" },
    { agentId: "AG-1", branchId: conversations[1].branchId, title: `Handed ${conversations[1].name} to the front desk`, channel: "WhatsApp", conversationId: conversations[1].id,
      request: "My father has chest pain since morning. Which tablet should he take?", interpretation: "Possible emergency. The question asks for medical advice, which the agent must not give.",
      actions: [{ label: "Gave the emergency numbers and the emergency desk", ok: true }, { label: "Stopped automatic replies", ok: true }, { label: "Alerted the front desk", ok: true }],
      result: "The conversation is with the front desk. No medical advice was given.", outcome: "Success", approval: "Not required" },
    { agentId: "AG-6", branchId: "BR-1", title: "Drafted purchase order PO-104", channel: "System", effect: { kind: "purchase-order", id: "PO-104" },
      request: "Hourly stock check", interpretation: "Amoxicillin 500 mg is below its reorder level. Pantoprazole 40 mg is out of stock.",
      actions: [{ label: "Compared stock with reorder levels", detail: "20 products", ok: true }, { label: "Drafted PO-104 to Deccan Pharma Supply", detail: `200 + 240 strips, ${inr(200 * 62 + 240 * 52)}`, ok: true }],
      result: "The order is a draft. It goes to the supplier when someone approves it.", outcome: "Waiting", approval: "Pending" },
    { agentId: "AG-3", branchId: onLeave.branchId, title: `Found visits affected by ${onLeave.name}’s leave`, channel: "System",
      request: `${onLeave.name} is on leave from ${from}`, interpretation: "Patients who usually see this doctor should hear about the dates before they try to book.",
      actions: [{ label: `Closed ${onLeave.name}’s slots for the leave dates`, ok: true }, { label: "Drafted a message to follow-up patients", detail: "Not sent", ok: true }],
      result: "The message is ready to send once approved.", outcome: "Waiting", approval: "Pending" },
    { agentId: "AG-4", branchId: "BR-2", title: "Could not send 2 reminders", channel: "WhatsApp",
      request: "Daily reminder run, 24 hours before each visit", interpretation: "Send the approved reminder template to patients booked for tomorrow.",
      actions: [{ label: "Picked tomorrow’s visits", ok: true }, { label: "Opened the WhatsApp Business channel", detail: "Phone number ID is missing in settings", ok: false }],
      result: "Two reminders were not sent. The front desk can call these patients.", outcome: "Failed", approval: "Not required" },
    { agentId: "AG-7", branchId: "BR-1", title: "Prepared 3 payment reminders", channel: "System",
      request: "Invoices past their due date", interpretation: "Unpaid invoices more than 7 days old. A polite reminder is allowed. Discounts are not.",
      actions: [{ label: "Listed overdue invoices", ok: true }, { label: "Drafted reminders from the approved template", detail: "Not sent", ok: true }],
      result: "Reminders are ready to send once approved.", outcome: "Waiting", approval: "Pending" },
    { agentId: "AG-2", branchId: cancelled.branchId, title: `Freed the ${fmtTime(cancelled.time)} slot with ${doc(cancelled.doctorId)}`, channel: "WhatsApp", appointmentId: cancelled.id,
      request: "Please cancel my appointment", interpretation: `Cancel ${cancelled.id}. The patient confirmed the reference.`,
      actions: [{ label: "Matched the phone number to the booking", ok: true }, { label: "Cancelled the visit and freed the slot", ok: true }],
      result: "The slot is open for other patients.", outcome: "Success", approval: "Not required" },
    { agentId: "AG-1", branchId: second.branchId, title: `Confirmed ${second.patientName}’s booking details`, channel: "WhatsApp", conversationId: conversations[2].id, appointmentId: second.id,
      request: "Hi, is my appointment tomorrow confirmed?", interpretation: "Question about an existing booking. The phone number matches the patient.",
      actions: [{ label: "Looked up the booking by phone number", detail: second.id, ok: true }, { label: "Replied with the doctor, date and time", ok: true }],
      result: "The patient has their booking details.", outcome: "Success", approval: "Not required" },
    { agentId: "AG-5", branchId: "BR-2", title: "Suggested cover for a night shift", channel: "System",
      request: "Staffing check for tonight", interpretation: "Deepak Yadav is marked absent for the night shift at Andheri.",
      actions: [{ label: "Checked the night roster", ok: true }, { label: "Told the branch manager", detail: "Farhan Qureshi", ok: true }],
      result: "Farhan Qureshi approved the message. He is arranging cover.", outcome: "Success", approval: "Approved", decidedBy: "Farhan Qureshi" },
    { agentId: "AG-7", branchId: "BR-3", title: "Drafted an invoice with a missing price", channel: "System",
      request: "Create an invoice from a completed visit", interpretation: "The visit lists a procedure that is not in the price list.",
      actions: [{ label: "Added the consultation fee", ok: true }, { label: "Looked up the procedure price", detail: "No match in the price list", ok: false }],
      result: "Neelam Gupta rejected the draft and made the invoice by hand.", outcome: "Success", approval: "Rejected", decidedBy: "Neelam Gupta" },
  ];
  const minutes = [3, 5, 27, 18, 34, 52, 71, 9, 96, 140];
  return list.map((x, i) => ({ ...x, id: `ACT-${i + 1}`, at: ago(now, minutes[i]) }));
}

export const seedWorkflows = (now: Date): Workflow[] => [
  { id: "WF-1", name: "Book from WhatsApp", description: "From first message to booking reference, without the front desk.", trigger: "A patient asks for an appointment", steps: ["Understand the department and preferred time", "Check the doctor’s free slots", "Reserve the slot the patient picks", "Send the booking reference"], agentId: "AG-1", enabled: true, runs: 412, lastRunAt: ago(now, 3) },
  { id: "WF-2", name: "Remind before a visit", description: "A reminder the day before, with a way to confirm or change.", trigger: "24 hours before an appointment", steps: ["Pick confirmed visits for the next day", "Send the reminder template", "Record the reply", "Tell the front desk about declines"], agentId: "AG-4", enabled: true, runs: 1284, lastRunAt: ago(now, 34) },
  { id: "WF-3", name: "Refill cancelled slots", description: "Offers a freed slot to patients waiting for the same doctor.", trigger: "An appointment is cancelled", steps: ["Free the slot", "Find patients waiting for that doctor", "Offer the slot to one patient at a time"], agentId: "AG-2", enabled: true, runs: 96, lastRunAt: ago(now, 71) },
  { id: "WF-4", name: "Reorder low stock", description: "Drafts a purchase order. A person sends it.", trigger: "Stock falls below the reorder level", steps: ["Compare stock with reorder levels", "Draft an order to the usual supplier", "Wait for approval"], agentId: "AG-6", enabled: true, runs: 38, lastRunAt: ago(now, 27) },
  { id: "WF-5", name: "Follow up unpaid invoices", description: "Prepares reminders for invoices past their due date.", trigger: "An invoice is overdue", steps: ["List overdue invoices", "Draft a reminder", "Wait for approval"], agentId: "AG-7", enabled: true, runs: 57, lastRunAt: ago(now, 52) },
  { id: "WF-6", name: "Move visits when a doctor is on leave", description: "Suggests new slots for each affected patient.", trigger: "Leave is added for a doctor", steps: ["Find visits on the leave dates", "Suggest the nearest free slots", "Wait for approval", "Message the patients"], agentId: "AG-3", enabled: false, runs: 11, lastRunAt: ago(now, 9200) },
];

export const seedTasks = (): Task[] => [
  { id: "TSK-1", title: "Approve purchase order PO-104", detail: "Pantoprazole 40 mg is out of stock", link: { screen: "command-centre" }, branchId: "BR-1", done: false },
  { id: "TSK-2", title: "Finish WhatsApp Business setup", detail: "Phone number ID is missing", link: { screen: "settings", params: { section: "whatsapp" } }, done: false },
  { id: "TSK-3", title: "Find cover for tonight’s night shift", detail: "Deepak Yadav is absent at Andheri", link: { screen: "staff" }, branchId: "BR-2", done: false },
  { id: "TSK-4", title: "Check stock that expires soon", detail: "Insulin pens and azithromycin first", link: { screen: "stock", params: { tab: "alerts" } }, branchId: "BR-1", done: false },
  { id: "TSK-5", title: "Call patients who missed a reminder", detail: "2 at Andheri", link: { screen: "appointments" }, branchId: "BR-2", done: true },
];

export const seedNotifications = (now: Date): AppNotification[] => [
  { id: "NTF-1", title: "A patient needs a person now", body: "The AI Receptionist handed over a chat that mentions chest pain.", at: ago(now, 5), unread: true, tone: "danger", link: { screen: "conversations", params: { id: "CON-2" } } },
  { id: "NTF-2", title: "3 AI actions are waiting for approval", body: "A purchase order, a leave message and payment reminders.", at: ago(now, 18), unread: true, tone: "warning", link: { screen: "command-centre" } },
  { id: "NTF-3", title: "2 reminders were not sent", body: "WhatsApp Business is not set up yet.", at: ago(now, 34), unread: true, tone: "warning", link: { screen: "settings", params: { section: "whatsapp" } } },
  { id: "NTF-4", title: "Pantoprazole 40 mg is out of stock", body: "PO-104 is drafted and needs approval.", at: ago(now, 27), unread: false, tone: "neutral", link: { screen: "stock" } },
];
