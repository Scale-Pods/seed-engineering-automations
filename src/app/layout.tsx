import type { Metadata, Viewport } from "next";
import "@fontsource-variable/open-sans";
import "@fontsource/dm-serif-text";
import "@fontsource/roboto-mono/400.css";
import "@fontsource/roboto-mono/500.css";
import "./globals.css";
import { ToastProvider } from "@/components/ui/Toast";

export const metadata: Metadata = {
  title: { default: "SEED Engineering · Project Intelligence", template: "%s · SEED Project Intelligence" },
  description: "Project Intelligence & Technical Workflow Coordination Platform for SEED Engineering.",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#141855" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body><ToastProvider>{children}</ToastProvider></body>
    </html>
  );
}
