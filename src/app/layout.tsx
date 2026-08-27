import type { Metadata } from "next";
import "./globals.css";
import { SiteHeader } from "@/components/layout/site-header";
import { SiteFooter } from "@/components/layout/site-footer";
import { isSupabaseConfigured } from "@/lib/env";

export const metadata: Metadata = {
  title: {
    default: "DevMarket — marketplace for software development",
    template: "%s · DevMarket",
  },
  description:
    "Clients post projects, developers send proposals, and the whole deal — chat, milestones and delivery — happens in one workspace.",
};

function SetupNotice() {
  return (
    <div className="bg-amber-50 px-4 py-2 text-center text-sm text-amber-900">
      Supabase is not configured. Copy <code className="font-mono">.env.example</code> to{" "}
      <code className="font-mono">.env.local</code> and add your project keys.
    </div>
  );
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="flex min-h-dvh flex-col">
        {isSupabaseConfigured ? null : <SetupNotice />}
        <SiteHeader />
        <main className="flex-1">{children}</main>
        <SiteFooter />
      </body>
    </html>
  );
}
