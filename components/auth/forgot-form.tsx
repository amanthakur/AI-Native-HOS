"use client";

import Link from "next/link";
import { useState } from "react";
import { SectionMessage } from "neev";
import { SchemaForm, TextField } from "@/components/ui/form";
import { otpSchema } from "@/lib/validations";
import { Heading } from "./login-form";

export function ForgotForm() {
  const [sent, setSent] = useState("");
  return (
    <>
      <Heading title="Reset your password">Enter your email or mobile number. You will get a link to choose a new password.</Heading>
      {sent ? <SectionMessage tone="success" title="Request recorded">If {sent} has an account, the real product would now send a link. This demo sends nothing.</SectionMessage> : (
        <SchemaForm schema={otpSchema} defaults={{ identity: "" }} submitLabel="Send reset link" onSubmit={({ identity }) => setSent(identity)}>
          <TextField name="identity" label="Email or mobile number" autoComplete="username" />
        </SchemaForm>
      )}
      <Link className="text-sm font-medium text-accent no-underline hover:text-ink" href="/login">Back to sign in</Link>
    </>
  );
}
