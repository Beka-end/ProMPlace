import Link from "next/link";
import { Bell, Code2 } from "lucide-react";
import { getSessionUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { ButtonLink } from "@/components/ui/button";
import { UserMenu } from "./user-menu";
import { MobileNav } from "./mobile-nav";

export async function SiteHeader() {
  const user = await getSessionUser();

  let unread = 0;
  if (user) {
    const supabase = await createClient();
    const { count } = await supabase
      .from("notifications")
      .select("id", { count: "exact", head: true })
      .eq("user_id", user.id)
      .eq("is_read", false);
    unread = count ?? 0;
  }

  const links = user
    ? [
        { href: "/projects", label: "Projects" },
        { href: "/developers", label: "Developers" },
        { href: "/dashboard", label: "Dashboard" },
        ...(user.profile.role === "developer" ? [{ href: "/proposals", label: "My proposals" }] : []),
        { href: "/messages", label: "Messages" },
      ]
    : [
        { href: "/projects", label: "Browse projects" },
        { href: "/developers", label: "Find developers" },
      ];

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/90 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-4 px-4 sm:px-6 lg:px-8">
        <Link href="/" className="flex shrink-0 items-center gap-2">
          <span className="grid size-8 place-items-center rounded-lg bg-brand-600 text-white">
            <Code2 className="size-5" />
          </span>
          <span className="text-lg font-bold tracking-tight text-slate-900">DevMarket</span>
        </Link>

        <nav className="hidden flex-1 items-center gap-1 md:flex">
          {links.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="rounded-lg px-3 py-2 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900"
            >
              {link.label}
            </Link>
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-2">
          {user ? (
            <>
              <Link
                href="/dashboard#notifications"
                aria-label={`Notifications${unread ? `, ${unread} unread` : ""}`}
                className="relative rounded-lg p-2 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
              >
                <Bell className="size-5" />
                {unread > 0 ? (
                  <span className="absolute top-1 right-1 grid min-w-4 place-items-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white">
                    {unread > 9 ? "9+" : unread}
                  </span>
                ) : null}
              </Link>
              {user.profile.role === "client" ? (
                <ButtonLink href="/projects/new" size="sm" className="hidden sm:inline-flex">
                  Post a project
                </ButtonLink>
              ) : null}
              <UserMenu profile={user.profile} />
            </>
          ) : (
            <>
              <ButtonLink href="/login" variant="ghost" size="sm">
                Sign in
              </ButtonLink>
              <ButtonLink href="/register" size="sm">
                Get started
              </ButtonLink>
            </>
          )}
          <MobileNav links={links} />
        </div>
      </div>
    </header>
  );
}
