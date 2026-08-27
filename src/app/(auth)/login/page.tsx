import type { Metadata } from "next";
import { LoginForm } from "@/components/forms/login-form";
import { DemoAccounts } from "@/components/forms/demo-accounts";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const { next } = await searchParams;

  return (
    <div className="card p-8">
      <h1 className="text-2xl font-bold tracking-tight text-slate-900">Welcome back</h1>
      <p className="mt-1.5 mb-7 text-sm text-slate-500">
        Sign in to manage your projects, proposals and workspaces.
      </p>
      <LoginForm next={next} />
      <DemoAccounts />
    </div>
  );
}
