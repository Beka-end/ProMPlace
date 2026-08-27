"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ChevronDown, LayoutDashboard, LogOut, Settings, ShieldCheck, User } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { signOutAction } from "@/lib/actions/auth";
import type { Profile } from "@/lib/auth";

export function UserMenu({ profile }: { profile: Profile }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function onPointerDown(event: MouseEvent) {
      if (ref.current && !ref.current.contains(event.target as Node)) setOpen(false);
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  const links = [
    { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
    { href: `/profile/${profile.id}`, label: "My profile", icon: User },
    { href: "/settings", label: "Settings", icon: Settings },
    ...(profile.role === "admin"
      ? [{ href: "/admin", label: "Admin panel", icon: ShieldCheck }]
      : []),
  ];

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-haspopup="menu"
        className="flex items-center gap-2 rounded-full p-1 pr-2 transition-colors hover:bg-slate-100"
      >
        <Avatar name={profile.full_name} url={profile.avatar_url} size="sm" />
        <span className="hidden max-w-28 truncate text-sm font-medium text-slate-700 sm:block">
          {profile.full_name}
        </span>
        <ChevronDown className="size-4 text-slate-400" />
      </button>

      {open ? (
        <div
          role="menu"
          className="animate-in-up absolute right-0 z-50 mt-2 w-60 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg"
        >
          <div className="border-b border-slate-100 px-4 py-3">
            <p className="truncate text-sm font-semibold text-slate-900">{profile.full_name}</p>
            <p className="mt-0.5 text-xs text-slate-500 capitalize">{profile.role} account</p>
          </div>
          <div className="p-1">
            {links.map(({ href, label, icon: Icon }) => (
              <Link
                key={href}
                href={href}
                onClick={() => setOpen(false)}
                className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-slate-700 hover:bg-slate-50"
              >
                <Icon className="size-4 text-slate-400" />
                {label}
              </Link>
            ))}
          </div>
          <form action={signOutAction} className="border-t border-slate-100 p-1">
            <button
              type="submit"
              className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-rose-600 hover:bg-rose-50"
            >
              <LogOut className="size-4" />
              Sign out
            </button>
          </form>
        </div>
      ) : null}
    </div>
  );
}
