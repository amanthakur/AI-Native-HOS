"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useController, useFormContext } from "react-hook-form";
import { Button, Divider, Field, PasswordInput, SectionMessage } from "neev";
import { SchemaForm, TextField } from "@/components/ui/form";
import { forgotSchema, loginSchema } from "@/lib/validations";
import { BrandMark } from "./brand";

function Heading({ title, children }: { title: string; children: string }) {
  return (
    <header className="grid gap-2">
      <BrandMark size={36} />
      <h1 className="m-0 mt-3 text-2xl font-medium tracking-tight">{title}</h1>
      <p className="m-0 text-ink-2">{children}</p>
    </header>
  );
}

function PasswordField() {
  const { control } = useFormContext();
  const { field, fieldState } = useController({ name: "password", control });
  return <Field label="Password" error={fieldState.error?.message}><PasswordInput {...field} autoComplete="current-password" /></Field>;
}

export function LoginForm() {
  const router = useRouter();
  const enter = () => router.push("/dashboard");
  return (
    <>
      <Heading title="Sign in to Hospital OS">This is a demo, so no account is checked. Do not enter a real password.</Heading>
      <Button variant="primary" size="lg" onClick={enter}>Open the demo hospital</Button>
      <Divider>or sign in</Divider>
      <SchemaForm schema={loginSchema} defaults={{ email: "", password: "" }} submitLabel="Sign in" submitVariant="secondary" onSubmit={enter}>
        <TextField name="email" label="Work email" type="email" autoComplete="username" />
        <PasswordField />
        <Link className="text-sm text-accent underline-offset-2 hover:underline" href="/forgot-password">Forgot your password?</Link>
      </SchemaForm>
    </>
  );
}

export function ForgotForm() {
  const [sent, setSent] = useState("");
  return (
    <>
      <Heading title="Reset your password">Enter your work email. You will get a link to choose a new password.</Heading>
      {sent ? (
        <SectionMessage tone="success" title="Request recorded">In the real product, {sent} would now get a link. This demo sends no email.</SectionMessage>
      ) : (
        <SchemaForm schema={forgotSchema} defaults={{ email: "" }} submitLabel="Send reset link" onSubmit={({ email }) => setSent(email)}>
          <TextField name="email" label="Work email" type="email" autoComplete="username" />
        </SchemaForm>
      )}
      <Link className="text-sm text-accent underline-offset-2 hover:underline" href="/login">Back to sign in</Link>
    </>
  );
}
