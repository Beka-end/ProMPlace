import type { Metadata } from "next";
import { RegisterForm } from "@/components/forms/register-form";

export const metadata: Metadata = { title: "Create an account" };

export default async function RegisterPage({
  searchParams,
}: {
  searchParams: Promise<{ role?: string }>;
}) {
  const { role } = await searchParams;

  return (
    <div className="card p-8">
      <h1 className="text-2xl font-bold tracking-tight text-slate-900">Create your account</h1>
      <p className="mt-1.5 mb-7 text-sm text-slate-500">
        One account, one role. You can post projects as a client or bid on them as a developer.
      </p>
      <RegisterForm defaultRole={role} />
    </div>
  );
}
