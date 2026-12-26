"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Avatar, Button, EmptyState, Icon, Lozenge, Tabs, TabsList, TabsPanel, TabsTrigger, ThemeToggle, toast } from "neev";
import { building, camera } from "neev/icons";
import { Practice } from "@/components/doctors/doctor-profile";
import { BrandMark } from "@/components/layout/brand";
import { HospitalLogo } from "@/components/layout/hospital-logo";
import { PageSkeleton, Facts, Section } from "@/components/ui/layout";
import { FormGrid, PhoneField, SchemaForm, TextField } from "@/components/ui/form";
import { PortalRecord } from "@/components/portal/portal-pages";
import { useLookup, useSettings } from "@/hooks/use-data";
import { useSession } from "@/hooks/use-session";
import { audit } from "@/lib/api";
import { placesOf, signOut } from "@/lib/auth";
import { PERMISSION_GROUPS, PLATFORM_PERMISSIONS, PORTAL_PERMISSIONS } from "@/lib/permissions/permissions";
import { saveOwnAccount } from "@/lib/services/people";
import { fmtDateTime } from "@/lib/utils/format";
import { smallPicture } from "@/lib/utils/picture";
import { accountSchema } from "@/lib/validations";
import { switchPlace, type Session } from "@/store/session";

/** One page for all ten roles: an ID badge, and beside it what the person may change and what they may do. */
export function ProfilePage() {
  const session = useSession();
  const doctor = useLookup("doctors")(session?.user.doctorId);
  if (!session) return <PageSkeleton />;
  const patient = session.base === "patient";
  const first = patient ? "record" : doctor ? "practice" : "account";
  return (
    <div className="page profile">
      <Badge session={session} />
      <Tabs defaultValue={first} variant="line" className="profile__side">
        <TabsList aria-label="My profile">
          {patient && <TabsTrigger value="record">My record</TabsTrigger>}
          {doctor && <TabsTrigger value="practice">Practice</TabsTrigger>}
          <TabsTrigger value="account">Account</TabsTrigger>
          <TabsTrigger value="access">What I can do</TabsTrigger>
          <TabsTrigger value="sign-ins">Sign-ins</TabsTrigger>
        </TabsList>
        {patient && <TabsPanel value="record" className="profile__panel"><PortalRecord /></TabsPanel>}
        {doctor && <TabsPanel value="practice" className="profile__panel"><Practice doctor={doctor} /></TabsPanel>}
        <TabsPanel value="account" className="profile__panel"><Account session={session} /></TabsPanel>
        <TabsPanel value="access" className="profile__panel"><Access session={session} /></TabsPanel>
        <TabsPanel value="sign-ins" className="profile__panel"><SignIns session={session} /></TabsPanel>
      </Tabs>
    </div>
  );
}

/** The badge people wear in a hospital. The one loud thing on the page. */
function Badge({ session }: { session: Session }) {
  const { user, base, roleName, branchIds } = session;
  const { name: hospital } = useSettings().hospital;
  const branch = useLookup("branches");
  const department = useLookup("departments")(user.departmentId);
  const picker = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const pick = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    try {
      await saveOwnAccount({ photo: await smallPicture(file) });
      toast.success("Photo changed");
    } catch {
      toast.error("That file is not a picture this browser can open", { description: "Try a JPG or PNG." });
    }
    setBusy(false);
  };
  const work = branchIds.length === 1 ? branch(branchIds[0])?.name : branchIds.length ? `${branchIds.length} branches` : undefined;
  const lines = [["ID", user.staffId ?? user.doctorId ?? user.patientId ?? user.id], ["Department", department?.name], [base === "patient" ? "Home branch" : "Works at", work]].filter((x): x is [string, string] => Boolean(x[1]));
  return (
    <section className="badge" aria-label="My badge">
      <span className="badge__strap" aria-hidden="true" />
      <div className="badge__card">
        <span className="badge__slot" aria-hidden="true" />
        <p className="badge__from">{base === "super_admin" ? <BrandMark size={28} /> : <HospitalLogo size={32} />}<span>{base === "super_admin" ? "Hospital OS" : hospital}</span></p>
        <div className="badge__photo">
          <Avatar name={user.name.replace("Dr. ", "")} src={user.photo} size="xl" decorative />
          <button type="button" onClick={() => picker.current?.click()} disabled={busy} aria-label={user.photo ? "Change photo" : "Add a photo"}><Icon name={camera} /></button>
          <input ref={picker} type="file" accept="image/*" hidden onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ""; }} />
        </div>
        <h1>{user.name}</h1>
        <p className="badge__role">{roleName}</p>
        <svg className="badge__beat" viewBox="0 0 300 40" preserveAspectRatio="none" aria-hidden="true"><path d="M0 24H104l8-3 7 7 13-25 14 34 9-13h145" vectorEffect="non-scaling-stroke" /></svg>
        <dl>{lines.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
        <p className="badge__demo">Demo badge, not a real ID</p>
      </div>
      {user.photo && <Button size="sm" variant="ghost" onClick={() => void saveOwnAccount({ photo: "" }).then(() => toast("Photo removed"))}>Remove photo</Button>}
    </section>
  );
}

function Account({ session }: { session: Session }) {
  const { user, base } = session;
  return (
    <>
      <Section title="About me" description={base === "patient" ? undefined : "An administrator changes your name, email and role."}>
        <SchemaForm key={`${user.callMe} ${user.phone}`} stays schema={accountSchema} submitLabel="Save changes" defaults={{ callMe: user.callMe ?? "", phone: user.phone }} onSubmit={async (v) => { await saveOwnAccount(v); toast.success("Profile saved"); }}>
          <FormGrid>
            <TextField name="callMe" label="Call me (optional)" description="The name in your greeting on the Ask page." placeholder={user.name.replace("Dr. ", "").split(" ")[0]} />
            <PhoneField name="phone" label="Mobile number for sign-in" />
          </FormGrid>
        </SchemaForm>
        <Facts items={[["Email", user.email], ["Role", session.roleName]]} />
      </Section>
      <Section title="Appearance" description="Only on this device." action={<ThemeToggle showLabels />}>{null}</Section>
      {base !== "super_admin" && base !== "patient" && <Places session={session} />}
    </>
  );
}

function Places({ session }: { session: Session }) {
  const router = useRouter();
  const go = (hospitalId: string, branchId: string, name: string) => {
    const moved = hospitalId !== session.hospitalId;
    if (moved) void audit("Switched hospital", hospitalId, "Access");
    switchPlace(hospitalId, branchId);
    if (moved) router.push(session.home);
    toast.success(`Now in ${name}`);
  };
  return (
    <Section title="Where I work" description="An administrator adds or removes places.">
      <ul className="rows">
        {placesOf(session.user).flatMap(({ hospital, branches }) => branches.map((b) => {
          const here = hospital.id === session.hospitalId && (session.branchId === b.id || session.branchIds.length === 1);
          return (
            <li key={b.id}>
              <Icon name={building} className="text-accent" />
              <span className="grid min-w-0 flex-1"><span>{b.name}</span><small className="quiet">{hospital.name}, {b.city}</small></span>
              {here ? <Lozenge tone="success">Working here</Lozenge> : <Button size="sm" onClick={() => go(hospital.id, b.id, b.name)} aria-label={`Work at ${b.name}`}>Work here</Button>}
            </li>
          );
        }))}
      </ul>
    </Section>
  );
}

const GROUPS: { title: string; items: readonly (readonly [string, string])[] }[] = [{ title: "Platform", items: PLATFORM_PERMISSIONS }, { title: "Patient portal", items: PORTAL_PERMISSIONS }, ...PERMISSION_GROUPS];

/** The role in plain words. It helps people know who to ask; the server decides what is allowed. */
function Access({ session }: { session: Session }) {
  const groups = GROUPS.map((g) => ({ title: g.title, all: g.items.length, mine: g.items.filter(([p]) => session.can(p as Parameters<Session["can"]>[0])) })).filter((g) => g.mine.length);
  return (
    <Section title={`My role: ${session.roleName}`} description="Need something else? Ask your administrator.">
      <ul className="powers">
        {groups.map((g) => (
          <li key={g.title}>
            <h3>{g.title}<span className="num">{g.mine.length === g.all ? "All" : `${g.mine.length} of ${g.all}`}</span></h3>
            <ul>{g.mine.map(([p, label]) => <li key={p}><Icon name="check" />{label}</li>)}</ul>
          </li>
        ))}
      </ul>
    </Section>
  );
}

function SignIns({ session }: { session: Session }) {
  const router = useRouter();
  const { logins } = session.user;
  return (
    <Section title="Recent sign-ins" description="Demo sign-in, not real security. Every demo account shares one password, so it can't be changed here." action={<Button icon="logout" onClick={() => { signOut(); router.push("/login"); }}>Sign out</Button>}>
      {logins.length ? (
        <ul className="rows">
          {logins.slice(0, 8).map((l) => <li key={l.at}><span className="grid flex-1">{l.device}<small className="quiet">{fmtDateTime(l.at)}</small></span><Lozenge tone={l.ok ? "success" : "danger"}>{l.ok ? "Signed in" : "Wrong password"}</Lozenge></li>)}
        </ul>
      ) : <EmptyState icon="clock" title="No sign-ins yet" />}
    </Section>
  );
}
