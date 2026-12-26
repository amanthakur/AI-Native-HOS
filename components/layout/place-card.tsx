"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Dialog, DialogContent, Icon, toast } from "neev";
import { PlacePicker } from "@/components/auth/place-picker";
import { useList, useSettings } from "@/hooks/use-data";
import { audit } from "@/lib/api";
import { placesOf } from "@/lib/auth";
import { plural } from "@/lib/utils/format";
import { switchPlace, type Session } from "@/store/session";
import { HospitalLogo } from "./hospital-logo";

export const hasPlaces = (session: Session) => session.base !== "super_admin" && session.base !== "patient" && placesOf(session.user).length > 1;

export function SwitchPlace({ session, open, onOpenChange }: { session: Session; open: boolean; onOpenChange: (open: boolean) => void }) {
  const router = useRouter();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open && (
        <DialogContent size="sm" title="Switch hospital or branch" description="Only the places you are assigned to.">
          <PlacePicker user={session.user} start={{ hospitalId: session.hospitalId, branchId: session.branchId }} submitLabel="Switch" onPick={(hospitalId, branchId) => {
            onOpenChange(false);
            if (hospitalId !== session.hospitalId) {
              router.push(session.home);
              void audit("Switched hospital", hospitalId, "Access");
            }
            switchPlace(hospitalId, branchId);
            toast.success("Switched", { description: placesOf(session.user).find((p) => p.hospital.id === hospitalId)?.hospital.name });
          }} />
        </DialogContent>
      )}
    </Dialog>
  );
}

/** Whose hospital this is, under the name of the product. With more than one hospital it is also the way to the others. */
export function PlaceCard({ session }: { session: Session }) {
  const { name } = useSettings().hospital;
  const branches = useList("branches");
  const [switching, setSwitching] = useState(false);
  const branch = branches.find((b) => b.id === session.branchId) ?? (branches.length === 1 ? branches[0] : undefined);
  const detail = session.base === "patient" ? "Patient portal" : branch?.name ?? plural(branches.length, "branch", "branches");
  const inside = <><HospitalLogo /><span className="place__text nv-sidebar__hide-on-rail"><strong>{name}</strong><small>{detail}</small></span></>;
  if (!hasPlaces(session)) return <div className="place" title={name}>{inside}</div>;
  return (
    <>
      <button type="button" className="place" aria-label={`${name}, ${detail}. Switch hospital or branch`} title={name} onClick={() => setSwitching(true)}>{inside}<Icon name="chevron-down" className="nv-sidebar__hide-on-rail" /></button>
      <SwitchPlace session={session} open={switching} onOpenChange={setSwitching} />
    </>
  );
}
