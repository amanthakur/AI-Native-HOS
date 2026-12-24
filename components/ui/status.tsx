import { Lozenge, type LabelTone } from "neev";
import type { AccountStatus, AgentStatus, ApprovalState, Appointment, Attendance, Conversation, FollowUp, Integration, PurchaseOrder, Refund, StockRequest, SupportGrant, Tenant } from "@/types";
import type { PaymentStatus } from "@/lib/billing";
import type { StockStatus } from "@/lib/inventory";

type Status = Appointment["status"] | AgentStatus | ApprovalState | Conversation["status"] | PaymentStatus | StockStatus | PurchaseOrder["status"] | Attendance | Integration["status"] | "Active" | "Inactive" | "Available" | "Unavailable" | "Day off" | "Success" | "Failed" | "Waiting" | "Open" | "Closed" | AccountStatus | Tenant["status"] | Refund["status"] | StockRequest["status"] | FollowUp["status"] | SupportGrant["status"] | "Expired" | "Expires soon";

/** One tone for each state, the same on every page. */
const TONE: Partial<Record<Status, LabelTone>> = {
  Confirmed: "accent", "Checked in": "info", Completed: "success", Pending: "warning", "No-show": "danger",
  Active: "success", Paused: "neutral", "Needs attention": "warning",
  Approved: "success", Rejected: "neutral", "Not required": "neutral",
  Open: "accent", Resolved: "success", "Human handoff": "danger",
  Paid: "success", "Part paid": "warning", Unpaid: "warning", Overdue: "danger",
  "In stock": "success", "Low stock": "warning", "Out of stock": "danger",
  Draft: "neutral", Ordered: "info", Received: "success",
  Present: "success", Late: "warning", Absent: "danger", "On leave": "info",
  Connected: "success", "Configuration required": "warning", Available: "success", Unavailable: "neutral",
  Invited: "info", Trial: "info", Onboarding: "warning", Suspended: "danger", Requested: "warning", Issued: "success", Booked: "accent", Done: "success", Expired: "danger", "Expires soon": "warning",
  Success: "success", Failed: "danger", Waiting: "warning",
};

export function StatusBadge({ status }: { status: Status }) {
  return <Lozenge tone={TONE[status] ?? "neutral"}>{status}</Lozenge>;
}
