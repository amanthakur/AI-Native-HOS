"use client";

import { ActivityDrawer } from "@/components/ai/activity-drawer";
import { AppointmentDrawer } from "@/components/appointments/appointment-drawer";
import { AppointmentForm } from "@/components/appointments/appointment-form";
import { CancelDialog, RescheduleDialog } from "@/components/appointments/appointment-dialogs";
import { PatientForm } from "@/components/patients/patient-form";
import { useList } from "@/hooks/use-data";
import { useUi } from "@/store/ui";

/** Dialogs and drawers any page can open with `useUi().open(…)`. One at a time. */
export function GlobalPanels() {
  const { panel, close } = useUi();
  const appointments = useList("appointments");
  const activities = useList("activities");
  if (!panel) return null;
  if (panel.kind === "new-appointment") return <AppointmentForm defaults={panel.defaults} onClose={close} />;
  if (panel.kind === "register-patient") return <PatientForm onClose={close} />;
  if (panel.kind === "activity") {
    const activity = activities.find((a) => a.id === panel.id);
    return activity ? <ActivityDrawer activity={activity} onClose={close} /> : null;
  }
  const appointment = appointments.find((a) => a.id === panel.id);
  if (!appointment) return null;
  if (panel.kind === "edit-appointment") return <AppointmentForm appointment={appointment} onClose={close} />;
  if (panel.kind === "reschedule-appointment") return <RescheduleDialog appointment={appointment} onClose={close} />;
  if (panel.kind === "cancel-appointment") return <CancelDialog appointment={appointment} onClose={close} />;
  return <AppointmentDrawer appointment={appointment} onClose={close} />;
}
