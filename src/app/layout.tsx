import type { Metadata } from "next";
import { AppShell } from "@/components/layout/AppShell";
import "katex/dist/katex.min.css";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import "./globals.css";
import "./practice.css";
import "./activity.css";

export const metadata: Metadata = {
  title: "Bagu — AI Technical Interview Workspace",
  description:
    "Self-hosted local AI technical interview workspace with Socratic Examiner, FSRS spaced repetition, and full-journey telemetry.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`dark ${GeistSans.variable} ${GeistMono.variable}`}>
      <body className="font-sans antialiased bg-canvas text-fg-primary selection:bg-accent/30 selection:text-fg-primary">
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
