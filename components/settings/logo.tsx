"use client";

import { useRef, useState } from "react";
import { Button, toast } from "neev";
import { HospitalLogo } from "@/components/layout/hospital-logo";
import { Section } from "@/components/ui/layout";
import { useSettings } from "@/hooks/use-data";
import { useCan, useSession } from "@/hooks/use-session";
import { saveSettings } from "@/lib/api";
import { logoOf } from "@/lib/branding";
import { logoPicture } from "@/lib/utils/picture";

/** Upload, see it where it will stand, done. */
export function LogoSettings() {
  const settings = useSettings();
  const hospitalId = useSession()?.hospitalId ?? "";
  const may = useCan()("settings.manage");
  const picker = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const { hospital } = settings;
  const save = (logo: string | undefined) => saveSettings("hospital", { ...hospital, logo });
  const pick = async (file: File | undefined) => {
    if (!file) return;
    const before = hospital.logo;
    setBusy(true);
    try {
      await save(await logoPicture(file));
      toast.success("Logo changed", { action: { label: "Undo", onClick: () => void save(before) } });
    } catch {
      toast.error("That file can’t be used as a logo", { description: "Try a PNG, SVG or JPG of up to 5 MB." });
    }
    setBusy(false);
  };
  const remove = async () => {
    const before = hospital.logo;
    await save("");
    toast("Logo removed", { description: "The hospital’s initials stand in.", action: { label: "Undo", onClick: () => void save(before) } });
  };
  return (
    <Section title="Hospital logo" description="Staff and patients see it in the menu, on their badge, and on bills, prescriptions and reports.">
      <div className="logo-set">
        <figure><span className="logo-set__menu"><HospitalLogo size={40} /><span><strong>{hospital.name}</strong><small>In the menu</small></span></span></figure>
        <figure><span className="logo-set__paper"><HospitalLogo size={40} plain /><span><strong>{hospital.name}</strong><small>On bills and reports</small></span></span></figure>
        {may && (
          <div className="logo-set__do">
            <Button variant="primary" icon="upload" loading={busy} onClick={() => picker.current?.click()}>Upload logo</Button>
            {logoOf(hospitalId, settings) && <Button variant="ghost" onClick={() => void remove()}>Remove</Button>}
            <input ref={picker} type="file" accept="image/png,image/svg+xml,image/jpeg,image/webp" hidden aria-label="Logo file" onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ""; }} />
          </div>
        )}
      </div>
      <p className="quiet m-0">PNG, SVG or JPG. Empty space around the logo is cut off. Use a logo you have the right to use.</p>
    </Section>
  );
}
