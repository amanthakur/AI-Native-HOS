import { AuthPanel } from "@/components/layout/auth-panel";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="auth">
      <div className="auth__form">{children}</div>
      <AuthPanel />
    </main>
  );
}
