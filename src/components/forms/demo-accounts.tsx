"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";

/**
 * The seed file creates these accounts so the site can be explored without
 * signing up.  Shown only in development.
 */
const ACCOUNTS = [
  { role: "Client", email: "client1@devmarket.dev" },
  { role: "Developer", email: "dev1@devmarket.dev" },
  { role: "Admin", email: "admin@devmarket.dev" },
];

export function DemoAccounts() {
  const [open, setOpen] = useState(false);
  if (process.env.NODE_ENV === "production") return null;

  return (
    <div className="mt-6 border-t border-slate-100 pt-5">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className="flex w-full items-center justify-between text-sm font-medium text-slate-600 hover:text-slate-900"
      >
        Demo accounts
        <ChevronDown className={open ? "size-4 rotate-180 transition" : "size-4 transition"} />
      </button>
      {open ? (
        <div className="mt-3 space-y-1.5 rounded-lg bg-slate-50 p-3 text-xs text-slate-600">
          {ACCOUNTS.map((account) => (
            <p key={account.email}>
              <span className="font-semibold text-slate-800">{account.role}:</span> {account.email}
            </p>
          ))}
          <p className="pt-1 text-slate-500">
            Password for all demo accounts: <code className="font-mono">password123</code>
          </p>
        </div>
      ) : null}
    </div>
  );
}
