import Link from "next/link";
import { Code2 } from "lucide-react";

export function SiteFooter() {
  return (
    <footer className="mt-auto border-t border-slate-200 bg-white">
      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-12 sm:px-6 md:grid-cols-4 lg:px-8">
        <div className="md:col-span-2">
          <div className="flex items-center gap-2">
            <span className="grid size-8 place-items-center rounded-lg bg-brand-600 text-white">
              <Code2 className="size-5" />
            </span>
            <span className="text-lg font-bold tracking-tight text-slate-900">DevMarket</span>
          </div>
          <p className="mt-3 max-w-sm text-sm text-slate-500">
            A marketplace for software development work. Clients post projects, developers bid,
            and the whole deal — chat, milestones and delivery — stays in one place.
          </p>
        </div>

        <div>
          <p className="text-sm font-semibold text-slate-900">For clients</p>
          <ul className="mt-3 space-y-2 text-sm text-slate-500">
            <li><Link href="/projects/new" className="hover:text-slate-900">Post a project</Link></li>
            <li><Link href="/developers" className="hover:text-slate-900">Find developers</Link></li>
            <li><Link href="/dashboard" className="hover:text-slate-900">My projects</Link></li>
          </ul>
        </div>

        <div>
          <p className="text-sm font-semibold text-slate-900">For developers</p>
          <ul className="mt-3 space-y-2 text-sm text-slate-500">
            <li><Link href="/projects" className="hover:text-slate-900">Find work</Link></li>
            <li><Link href="/proposals" className="hover:text-slate-900">My proposals</Link></li>
            <li><Link href="/settings" className="hover:text-slate-900">My profile</Link></li>
          </ul>
        </div>
      </div>

      <div className="border-t border-slate-100">
        <div className="mx-auto flex max-w-7xl flex-col gap-2 px-4 py-5 text-xs text-slate-400 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
          <p>© {new Date().getFullYear()} DevMarket. A portfolio MVP — payments are not enabled.</p>
          <p>Chat is monitored for off-platform contact and payment details.</p>
        </div>
      </div>
    </footer>
  );
}
