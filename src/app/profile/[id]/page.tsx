import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CheckCircle2, Code2, Globe, MapPin, Wallet } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getSessionUser } from "@/lib/auth";
import { Avatar } from "@/components/ui/avatar";
import { Badge, SkillTag } from "@/components/ui/badge";
import { Stars } from "@/components/ui/stars";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { formatDate, formatMoney, timeAgo } from "@/lib/utils";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const supabase = await createClient();
  const { data } = await supabase.from("profiles").select("full_name").eq("id", id).single();
  return { title: data?.full_name ?? "Profile" };
}

export default async function ProfilePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const viewer = await getSessionUser();

  const { data: profile } = await supabase.from("profiles").select("*").eq("id", id).single();
  if (!profile) notFound();

  const isSelf = viewer?.id === profile.id;

  const [{ data: reviews }, { data: completed }] = await Promise.all([
    supabase
      .from("reviews")
      .select("*, profiles!reviews_reviewer_id_fkey(id, full_name, avatar_url)")
      .eq("reviewee_id", id)
      .order("created_at", { ascending: false })
      .limit(10),
    supabase
      .from("projects")
      .select("id, title, skills, budget_max, currency, status")
      .eq(profile.role === "developer" ? "developer_id" : "client_id", id)
      .eq("status", "completed")
      .limit(6),
  ]);

  const links = [
    { href: profile.github_url, label: "GitHub", icon: Code2 },
    { href: profile.portfolio_url, label: "Portfolio", icon: Globe },
    { href: profile.website_url, label: "Website", icon: Globe },
  ].filter((link) => Boolean(link.href));

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="card p-6 sm:p-8">
        <div className="flex flex-wrap items-start gap-6">
          <Avatar name={profile.full_name} url={profile.avatar_url} size="xl" />

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                {profile.full_name}
              </h1>
              <Badge className="bg-slate-100 text-slate-700 ring-slate-200 capitalize">
                {profile.role}
              </Badge>
              {profile.role === "developer" && profile.available ? (
                <Badge className="bg-emerald-50 text-emerald-700 ring-emerald-200">
                  <CheckCircle2 className="size-3" />
                  Available
                </Badge>
              ) : null}
              {profile.is_blocked ? (
                <Badge className="bg-rose-50 text-rose-700 ring-rose-200">Blocked</Badge>
              ) : null}
            </div>

            {profile.headline ? (
              <p className="mt-1.5 text-slate-600">{profile.headline}</p>
            ) : null}

            <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-slate-500">
              <Stars value={profile.rating} showValue count={profile.reviews_count} />
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="size-4" />
                {profile.completed_projects} projects completed
              </span>
              {profile.city || profile.country ? (
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="size-4" />
                  {[profile.city, profile.country].filter(Boolean).join(", ")}
                </span>
              ) : null}
              {profile.hourly_rate ? (
                <span className="inline-flex items-center gap-1.5">
                  <Wallet className="size-4" />
                  {formatMoney(profile.hourly_rate)}/hour
                </span>
              ) : null}
              <span>Member since {formatDate(profile.created_at)}</span>
            </div>

            {links.length > 0 ? (
              <div className="mt-4 flex flex-wrap gap-3">
                {links.map((link) => (
                  <a
                    key={link.label}
                    href={link.href!}
                    target="_blank"
                    rel="noopener noreferrer nofollow"
                    className="inline-flex items-center gap-1.5 text-sm text-slate-600 hover:text-brand-700"
                  >
                    <link.icon className="size-4" />
                    {link.label}
                  </a>
                ))}
              </div>
            ) : null}
          </div>

          {isSelf ? (
            <ButtonLink href="/settings" variant="outline">
              Edit profile
            </ButtonLink>
          ) : null}
        </div>

        {profile.bio ? (
          <div className="mt-8 border-t border-slate-100 pt-6">
            <h2 className="text-sm font-semibold text-slate-900">About</h2>
            <div className="prose-block mt-2">{profile.bio}</div>
          </div>
        ) : null}

        {profile.skills.length > 0 ? (
          <div className="mt-6 border-t border-slate-100 pt-6">
            <h2 className="text-sm font-semibold text-slate-900">Skills</h2>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {profile.skills.map((skill) => (
                <SkillTag key={skill}>{skill}</SkillTag>
              ))}
            </div>
          </div>
        ) : null}
      </div>

      {/* -------------------------------------------------------- portfolio */}
      {completed && completed.length > 0 ? (
        <section className="mt-8">
          <h2 className="text-lg font-semibold text-slate-900">
            {profile.role === "developer" ? "Delivered work" : "Completed projects"}
          </h2>
          <ul className="mt-4 grid gap-4 sm:grid-cols-2">
            {completed.map((project) => (
              <li key={project.id} className="card p-5">
                <Link
                  href={`/projects/${project.id}`}
                  className="font-semibold text-slate-900 hover:text-brand-700"
                >
                  {project.title}
                </Link>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {project.skills.slice(0, 5).map((skill) => (
                    <SkillTag key={skill}>{skill}</SkillTag>
                  ))}
                </div>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {/* ---------------------------------------------------------- reviews */}
      <section className="mt-8">
        <h2 className="text-lg font-semibold text-slate-900">
          Reviews ({profile.reviews_count})
        </h2>

        {reviews && reviews.length > 0 ? (
          <ul className="mt-4 space-y-4">
            {reviews.map((review) => (
              <li key={review.id} className="card p-5">
                <div className="flex items-center gap-3">
                  <Avatar
                    name={review.profiles?.full_name}
                    url={review.profiles?.avatar_url}
                    size="sm"
                  />
                  <div className="min-w-0 flex-1">
                    <Link
                      href={`/profile/${review.profiles?.id}`}
                      className="text-sm font-semibold text-slate-900 hover:text-brand-700"
                    >
                      {review.profiles?.full_name}
                    </Link>
                    <p className="text-xs text-slate-500">{timeAgo(review.created_at)}</p>
                  </div>
                  <Stars value={review.rating} />
                </div>
                {review.comment ? (
                  <p className="mt-3 text-sm text-slate-600">{review.comment}</p>
                ) : null}
              </li>
            ))}
          </ul>
        ) : (
          <div className="card mt-4">
            <EmptyState
              title="No reviews yet"
              description="Reviews can only be left by people who completed a project together."
            />
          </div>
        )}
      </section>
    </div>
  );
}
