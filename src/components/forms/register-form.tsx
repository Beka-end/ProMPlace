"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { Briefcase, Code2 } from "lucide-react";
import { registerAction } from "@/lib/actions/auth";
import { IDLE } from "@/lib/actions/types";
import { Field, Input } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { Alert } from "@/components/ui/alert";
import { cn } from "@/lib/utils";

const ROLES = [
  {
    value: "client",
    title: "I need work done",
    description: "Post projects and hire developers.",
    icon: Briefcase,
  },
  {
    value: "developer",
    title: "I am a developer",
    description: "Find projects and send proposals.",
    icon: Code2,
  },
] as const;

export function RegisterForm({ defaultRole }: { defaultRole?: string }) {
  const [state, formAction] = useActionState(registerAction, IDLE);
  const [role, setRole] = useState<string>(
    defaultRole === "developer" ? "developer" : "client",
  );

  return (
    <form action={formAction} className="space-y-5">
      {state.message ? (
        <Alert tone={state.ok ? "success" : "danger"}>{state.message}</Alert>
      ) : null}

      <fieldset>
        <legend className="field-label">How will you use DevMarket?</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          {ROLES.map((option) => {
            const Icon = option.icon;
            const active = role === option.value;
            return (
              <label
                key={option.value}
                className={cn(
                  "flex cursor-pointer gap-3 rounded-xl border p-4 transition-colors",
                  active
                    ? "border-brand-500 bg-brand-50/60 ring-2 ring-brand-100"
                    : "border-slate-200 bg-white hover:border-slate-300",
                )}
              >
                <input
                  type="radio"
                  name="role"
                  value={option.value}
                  checked={active}
                  onChange={() => setRole(option.value)}
                  className="sr-only"
                />
                <Icon className={cn("size-5 shrink-0", active ? "text-brand-600" : "text-slate-400")} />
                <span>
                  <span className="block text-sm font-semibold text-slate-900">{option.title}</span>
                  <span className="block text-xs text-slate-500">{option.description}</span>
                </span>
              </label>
            );
          })}
        </div>
        {state.fieldErrors?.role ? <p className="field-error">{state.fieldErrors.role}</p> : null}
      </fieldset>

      <Field label="Full name" htmlFor="fullName" required error={state.fieldErrors?.fullName}>
        <Input id="fullName" name="fullName" autoComplete="name" placeholder="Timur Abenov" required />
      </Field>

      <Field label="E-mail" htmlFor="email" required error={state.fieldErrors?.email}>
        <Input id="email" name="email" type="email" autoComplete="email" placeholder="you@example.com" required />
      </Field>

      <Field
        label="Password"
        htmlFor="password"
        required
        hint="At least 8 characters."
        error={state.fieldErrors?.password}
      >
        <Input
          id="password"
          name="password"
          type="password"
          autoComplete="new-password"
          minLength={8}
          required
        />
      </Field>

      <SubmitButton className="w-full" size="lg">
        Create account
      </SubmitButton>

      <p className="text-center text-sm text-slate-500">
        Already have an account?{" "}
        <Link href="/login" className="font-medium text-brand-600 hover:text-brand-700">
          Sign in
        </Link>
      </p>
    </form>
  );
}
