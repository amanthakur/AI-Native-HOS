import { create } from "zustand";
import type { Appointment } from "@/types";

export type AppointmentDefaults = Partial<Pick<Appointment, "patientId" | "departmentId" | "doctorId" | "date" | "time"> & { /** Marked as booked once the visit is saved. */ followUpId: string }>;
type Panel =
  | { kind: "new-appointment"; defaults?: AppointmentDefaults }
  | { kind: "edit-appointment" | "view-appointment" | "reschedule-appointment" | "cancel-appointment"; id: string }
  | { kind: "register-patient" }
  | { kind: "activity"; id: string };

type Ui = {
  /** The one dialog or drawer that any page can open. */
  panel: Panel | null;
  open: (panel: Panel) => void;
  close: () => void;
};

export const useUi = create<Ui>()((set) => ({
  panel: null,
  open: (panel) => set({ panel }),
  close: () => set({ panel: null }),
}));
