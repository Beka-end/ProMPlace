import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import { requireAdmin } from "@/lib/auth";

const SECTIONS = [
  { href: "/admin", label: "Overview" },
  { href: "/admin/users", label: "Users" },
  { href: "/admin/projects", label: "Projects" },
  { href: "/admin/proposals", label: "Proposals" },
  { href: "/admin/reports", label: "Reports" },
];

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requireAdmin();

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex items-center gap-2">
        <ShieldCheck className="size-5 text-brand-600" />
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Admin</h1>
      </div>

      <nav className="mt-5 flex gap-1 overflow-x-auto border-b border-slate-200" aria-label="Admin sections">
        {SECTIONS.map((section) => (
          <Link
            key={section.href}
            href={section.href}
            className="shrink-0 border-b-2 border-transparent px-4 py-2.5 text-sm font-medium text-slate-500 transition-colors hover:border-slate-300 hover:text-slate-900"
          >
            {section.label}
          </Link>
        ))}
      </nav>

      <div className="mt-6">{children}</div>
    </div>
  );
}
