import type { Metadata, Viewport } from "next";
import { ThemeProvider, ThemeScript, Toaster } from "neev";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Hospital OS", template: "%s | Hospital OS" },
  description: "Appointments, patients, pharmacy and billing for Indian hospitals, with AI agents for the routine work. Demo data only.",
  robots: { index: false },
};
export const viewport: Viewport = { themeColor: [{ media: "(prefers-color-scheme: light)", color: "#f4f8fb" }, { media: "(prefers-color-scheme: dark)", color: "#0a1a2a" }] };

// Light on the first visit. After that Neev's own script applies whatever the person picked, including "follow the device".
const lightFirst = `try{if(!localStorage.getItem("hos-theme-set")){localStorage.setItem("hos-theme-set","1");if(!localStorage.getItem("neev-theme"))localStorage.setItem("neev-theme","light")}}catch(e){document.documentElement.classList.add("light")}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-IN" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: lightFirst }} />
        <ThemeScript />
      </head>
      <body>
        <ThemeProvider defaultTheme="light">
          {children}
          <Toaster position="top-center" />
        </ThemeProvider>
      </body>
    </html>
  );
}
