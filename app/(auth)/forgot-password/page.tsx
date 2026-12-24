import type { Metadata } from "next";
import { ForgotForm } from "@/components/layout/login-form";

export const metadata: Metadata = { title: "Reset your password" };
export default function ForgotPasswordPage() {
  return <ForgotForm />;
}
