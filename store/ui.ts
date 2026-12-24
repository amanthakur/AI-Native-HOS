import { create } from "zustand";
import type { Appointment } from "@/types";

export type AppointmentDefaults = Partial<Pick<Appointment, "patientId" | "departmentId" | "doctorId" | "date" | "time">>;
type Panel =
  | { kind: "new-appointment"; defaults?: AppointmentDefaults }
  | { kind: "edit-appointment" | "view-appointment" | "reschedule-appointment" | "cancel-appointment"; id: string }
  | { kind: "register-patient" }
  | { kind: "activity"; id: string };

type Ui = {
  /** "all", or a branch id. Every page follows it. */
  branchId: string;
  setBranch: (id: string) => void;
  /** The one dialog or drawer that any page can open. */
  panel: Panel | null;
  open: (panel: Panel) => void;
  close: () => void;
};

export const useUi = create<Ui>()((set) => ({
  branchId: "all",
  setBranch: (branchId) => set({ branchId }),
  panel: null,
  open: (panel) => set({ panel }),
  close: () => set({ panel: null }),
}));

/** The signed-in person. Fixed in the demo; a real session replaces it. */
export const ME = { name: "Meera Nair", role: "Hospital administrator", email: "meera.nair@aarohan.example" };
