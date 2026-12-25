"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useController, useFormContext } from "react-hook-form";
import { Button, Checkbox, CodeInput, CopyButton, Field, Icon, PasswordInput, PasswordStrength, ResendCode, SectionMessage, SegmentedControl, toast, type IconSource } from "neev";
import { building, calendarDays, clipboardList, heartPulse, pill, stethoscope } from "neev/icons";
import { BrandMark } from "@/components/layout/brand";
import { SchemaForm, TextField } from "@/components/ui/form";
import { loadAll } from "@/lib/api";
import { enter, findAccount, placesOf, signIn } from "@/lib/auth";
import { DEMO_ACCOUNTS, DEMO_CODE, DEMO_PASSWORD } from "@/lib/auth/demo";
import { ROLES, roleOf, type BaseRole } from "@/lib/permissions/roles";
import { loginSchema, newPasswordSchema, otpSchema } from "@/lib/validations";
import { useDb } from "@/store/db";
import { useSession } from "@/hooks/use-session";
import type { AppUser } from "@/types";
import { PlacePicker } from "./place-picker";

export function Heading({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <header className="grid gap-2">
      <span className="flex items-center gap-2.5 text-lg font-semibold tracking-tight"><BrandMark size={32} />Hospital OS</span>
      <h1 className="m-0 mt-4 text-2xl font-medium tracking-tight">{title}</h1>
      <p className="m-0 text-ink-2">{children}</p>
    </header>
  );
}

/** A safe page to open after sign-in: only addresses inside this app, and the guard still checks the role. */
function nextPage(home: string) {
  const next = new URLSearchParams(window.location.search).get("next");
  return next && /^\/[a-z]/.test(next) && next.split("/")[1] === home.split("/")[1] ? next : home;
}

export function LoginForm() {
  const router = useRouter();
  const session = useSession();
  const [way, setWay] = useState("password");
  const [identity, setIdentity] = useState("");
  const [remember, setRemember] = useState(false);
  const [step, setStep] = useState<{ name: "place" | "password"; user: AppUser } | null>(null);
  const [entering, setEntering] = useState(false);
  const requireOtp = useDb((s) => s.platformSettings?.requireOtp);
  useEffect(() => void (useDb.getState().ready || loadAll().catch(() => {})), []);

  const go = async (user: AppUser, hospitalId: string, branchId: string) => {
    setEntering(true);
    router.push(nextPage(await enter(user, hospitalId, branchId, remember)));
  };
  const accepted = async (user: AppUser, fresh = false) => {
    if (user.mustReset && !fresh) return setStep({ name: "password", user });
    const places = placesOf(user);
    if (places.length > 1 || (places[0]?.branches.length ?? 0) > 1) return setStep({ name: "place", user });
    await go(user, places[0]?.hospital.id ?? "", places[0]?.branches[0]?.id ?? "all");
  };

  if (step?.name === "password") return <NewPassword onDone={() => accepted(step.user, true)} />;
  if (step?.name === "place")
    return (
      <>
        <Heading title="Where are you working today?">You see only the hospitals and branches you are assigned to. You can switch later from the top bar.</Heading>
        <PlacePicker user={step.user} submitLabel="Continue" busy={entering} onPick={(h, b) => void go(step.user, h, b)} />
        <Button variant="ghost" icon="chevron-left" onClick={() => setStep(null)}>Use another account</Button>
      </>
    );
  return (
    <>
      <Heading title="Sign in">Use your work email or mobile number.</Heading>
      {session && <SectionMessage tone="info" title={`Signed in as ${session.user.name}`} actions={[{ label: "Continue", onClick: () => router.push(session.home) }]}>Sign in below to change to another account.</SectionMessage>}
      <SegmentedControl label="How to sign in" value={way} onValueChange={setWay} options={[{ value: "password", label: "Password" }, { value: "otp", label: "One-time code" }]} />
      {way === "password" ? (
        <SchemaForm key={identity} schema={loginSchema} defaults={{ identity, password: "" }} submitLabel="Sign in" problemTitle="Could not sign in" onSubmit={async (v) => {
          const user = await signIn(v.identity, v);
          if (requireOtp) { setIdentity(v.identity); setWay("otp"); toast("Your hospital also asks for a one-time code"); return; }
          await accepted(user);
        }}>
          <TextField name="identity" label="Email or mobile number" autoComplete="username" />
          <PasswordField name="password" label="Password" autoComplete="current-password" />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Checkbox label="Remember me" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
            <Link className="text-sm font-medium text-accent no-underline hover:text-ink" href="/forgot-password">Forgot password?</Link>
          </div>
        </SchemaForm>
      ) : <OtpForm identity={identity} onDone={accepted} />}
      <DemoAccounts onPick={(email) => signIn(email, { password: DEMO_PASSWORD }).then((u) => accepted(u)).catch((e: Error) => toast.error("Could not sign in", { description: e.message }))} />
    </>
  );
}

function PasswordField({ name, label, autoComplete, strength }: { name: string; label: string; autoComplete: "current-password" | "new-password"; strength?: boolean }) {
  const { control } = useFormContext();
  const { field, fieldState } = useController({ name, control });
  return <div className="grid gap-2"><Field label={label} error={fieldState.error?.message}><PasswordInput {...field} autoComplete={autoComplete} /></Field>{strength && field.value && <PasswordStrength value={field.value} />}</div>;
}

function OtpForm({ identity, onDone }: { identity: string; onDone: (user: AppUser) => Promise<void> }) {
  const [sentTo, setSentTo] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState<string>();
  if (!sentTo)
    return (
      <SchemaForm schema={otpSchema} defaults={{ identity }} submitLabel="Get a code" onSubmit={async (v) => { await findAccount(v.identity); setSentTo(v.identity); }}>
        <TextField name="identity" label="Email or mobile number" autoComplete="username" />
      </SchemaForm>
    );
  const check = async (value: string) => {
    setError(undefined);
    try {
      await onDone(await signIn(sentTo, { code: value }));
    } catch (e) {
      setCode("");
      setError(e instanceof Error ? e.message : "Try again.");
    }
  };
  return (
    <div className="grid gap-4">
      <SectionMessage tone="info" title={`The demo code is ${DEMO_CODE}`}>No message was sent. In the real product the code goes to {sentTo}.</SectionMessage>
      <CodeInput label="Six-digit code" value={code} onChange={setCode} onComplete={(v) => void check(v)} />
      {error && <p className="m-0 text-sm text-danger" role="alert">{error}</p>}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button variant="ghost" size="sm" onClick={() => setSentTo("")}>Change account</Button>
        <ResendCode onResend={() => void toast("No message is sent in the demo", { description: `Use ${DEMO_CODE}.` })} />
      </div>
    </div>
  );
}

function NewPassword({ onDone }: { onDone: () => Promise<void> }) {
  return (
    <>
      <Heading title="Choose a new password">An administrator reset your password.</Heading>
      <SectionMessage tone="info" title="Demo only">What you type here is checked and then thrown away. The shared demo password keeps working. Do not use a real one.</SectionMessage>
      <SchemaForm schema={newPasswordSchema} defaults={{ password: "", again: "" }} submitLabel="Save and continue" onSubmit={onDone}>
        <PasswordField name="password" label="New password" autoComplete="new-password" strength />
        <PasswordField name="again" label="Type it again" autoComplete="new-password" />
      </SchemaForm>
    </>
  );
}

const ROLE_ICON: Record<BaseRole, IconSource> = { super_admin: "globe", owner: building, admin: clipboardList, doctor: stethoscope, receptionist: calendarDays, pharmacist: pill, accountant: "rupee", nurse: heartPulse, store_manager: "box", patient: "user" };

function DemoAccounts({ onPick }: { onPick: (email: string) => Promise<unknown> }) {
  const [busy, setBusy] = useState("");
  return (
    <section className="grid gap-3 rounded-lg border border-line bg-sunken p-4" aria-labelledby="demo-accounts">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="demo-accounts" className="m-0 text-base font-medium">Try a role</h2>
        <span className="flex items-center gap-1 text-sm">Demo password <code className="rounded-sm bg-surface px-1.5 py-0.5 font-mono">{DEMO_PASSWORD}</code><CopyButton size="sm" value={DEMO_PASSWORD} label="Copy password" iconOnly /></span>
      </div>
      <ul className="m-0 grid list-none gap-1 p-0 min-[430px]:grid-cols-2">
        {DEMO_ACCOUNTS.map((a, i) => (
          <li key={a.email}>
            <button type="button" className="role-pick" disabled={!!busy} aria-busy={busy === a.email} title={a.email} onClick={() => { setBusy(a.email); void onPick(a.email).finally(() => setBusy("")); }}>
              <span className="role-pick__icon"><Icon name={ROLE_ICON[ROLES[i].id]} /></span>
              <span className="grid min-w-0"><strong>{ROLES[i].name.replace(/^(SaaS|Hospital) /, "")}</strong><small>{a.about}</small></span>
            </button>
          </li>
        ))}
      </ul>
      <p className="quiet m-0 flex gap-2"><Icon name="info" className="mt-0.5 shrink-0" />Demo sign-in with made-up people. It is not production security, and every record behind it is fictional.</p>
    </section>
  );
}

export const roleName = (user: AppUser) => roleOf(user.roleId).name;
