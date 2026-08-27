import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Input, Select } from "@/components/ui/field";
import { Button } from "@/components/ui/button";
import { Stars } from "@/components/ui/stars";
import { EmptyState } from "@/components/ui/empty-state";
import { blockUserAction, unblockUserAction } from "@/lib/actions/admin";
import { formatDate } from "@/lib/utils";

export const metadata: Metadata = { title: "Admin · Users" };

export default async function AdminUsersPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; role?: string; state?: string }>;
}) {
  const admin = await requireAdmin();
  const filters = await searchParams;
  const supabase = await createClient();

  let query = supabase.from("profiles").select("*").order("created_at", { ascending: false });

  if (filters.q) {
    const term = filters.q.replace(/[%,()]/g, " ").trim();
    if (term) query = query.or(`full_name.ilike.%${term}%,email.ilike.%${term}%`);
  }
  if (filters.role) query = query.eq("role", filters.role as "client" | "developer" | "admin");
  if (filters.state === "blocked") query = query.eq("is_blocked", true);
  if (filters.state === "flagged") query = query.gt("violation_count", 0);

  const { data: users } = await query.limit(100);

  return (
    <div className="space-y-6">
      <form className="card grid gap-3 p-4 sm:grid-cols-[1fr_160px_160px_auto]">
        <Input name="q" defaultValue={filters.q ?? ""} placeholder="Search by name or e-mail" aria-label="Search users" />
        <Select name="role" defaultValue={filters.role ?? ""} aria-label="Role">
          <option value="">All roles</option>
          <option value="client">Clients</option>
          <option value="developer">Developers</option>
          <option value="admin">Admins</option>
        </Select>
        <Select name="state" defaultValue={filters.state ?? ""} aria-label="State">
          <option value="">All users</option>
          <option value="flagged">With violations</option>
          <option value="blocked">Blocked</option>
        </Select>
        <Button type="submit">Filter</Button>
      </form>

      {users && users.length > 0 ? (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-3xl text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-left text-xs text-slate-500 uppercase">
              <tr>
                <th className="px-5 py-3 font-medium">User</th>
                <th className="px-4 py-3 font-medium">Role</th>
                <th className="px-4 py-3 font-medium">Rating</th>
                <th className="px-4 py-3 font-medium">Violations</th>
                <th className="px-4 py-3 font-medium">Joined</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-5 py-3 text-right font-medium">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {users.map((user) => (
                <tr key={user.id} className="hover:bg-slate-50">
                  <td className="px-5 py-3">
                    <Link href={`/profile/${user.id}`} className="flex items-center gap-2.5">
                      <Avatar name={user.full_name} url={user.avatar_url} size="sm" />
                      <span className="min-w-0">
                        <span className="block truncate font-medium text-slate-900">
                          {user.full_name}
                        </span>
                        <span className="block truncate text-xs text-slate-500">{user.email}</span>
                      </span>
                    </Link>
                  </td>
                  <td className="px-4 py-3 capitalize">{user.role}</td>
                  <td className="px-4 py-3">
                    <Stars value={user.rating} size={12} showValue count={user.reviews_count} />
                  </td>
                  <td className="px-4 py-3">
                    {user.violation_count > 0 ? (
                      <Badge className="bg-rose-50 text-rose-700 ring-rose-200">
                        {user.violation_count}
                      </Badge>
                    ) : (
                      <span className="text-slate-400">0</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-slate-500">{formatDate(user.created_at)}</td>
                  <td className="px-4 py-3">
                    {user.is_blocked ? (
                      <Badge className="bg-rose-50 text-rose-700 ring-rose-200" title={user.blocked_reason ?? ""}>
                        Blocked
                      </Badge>
                    ) : (
                      <Badge className="bg-emerald-50 text-emerald-700 ring-emerald-200">Active</Badge>
                    )}
                  </td>
                  <td className="px-5 py-3 text-right">
                    {user.id === admin.id ? (
                      <span className="text-xs text-slate-400">You</span>
                    ) : user.is_blocked ? (
                      <form action={unblockUserAction} className="flex items-center justify-end gap-2">
                        <input type="hidden" name="userId" value={user.id} />
                        <label className="flex items-center gap-1 text-xs text-slate-500">
                          <input type="checkbox" name="resetViolations" className="size-3.5 rounded border-slate-300" />
                          reset
                        </label>
                        <Button type="submit" size="sm" variant="outline">
                          Unblock
                        </Button>
                      </form>
                    ) : (
                      <form action={blockUserAction} className="flex items-center justify-end gap-2">
                        <input type="hidden" name="userId" value={user.id} />
                        <input
                          type="text"
                          name="reason"
                          placeholder="Reason"
                          className="w-32 rounded-md border border-slate-300 px-2 py-1 text-xs"
                          aria-label={`Reason for blocking ${user.full_name}`}
                        />
                        <Button type="submit" size="sm" variant="danger">
                          Block
                        </Button>
                      </form>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="card">
          <EmptyState title="No users match these filters" />
        </div>
      )}
    </div>
  );
}
