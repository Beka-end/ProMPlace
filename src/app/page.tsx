import Link from "next/link";
import {
  ArrowRight,
  BadgeCheck,
  Briefcase,
  CheckCircle2,
  MessageSquareLock,
  Milestone,
  ShieldCheck,
  Sparkles,
  Users,
} from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { Badge, SkillTag } from "@/components/ui/badge";
import { Avatar } from "@/components/ui/avatar";
import { Stars } from "@/components/ui/stars";
import { getLandingData } from "@/lib/data/public";
import { getSessionUser } from "@/lib/auth";
import { formatMoney, formatRange, timeAgo, truncate } from "@/lib/utils";

export default async function HomePage() {
  const [{ stats, projects, developers }, user] = await Promise.all([
    getLandingData(),
    getSessionUser(),
  ]);

  const numbers = [
    { label: "Developers", value: stats.developers, icon: Users },
    { label: "Open projects", value: stats.projects_open, icon: Briefcase },
    { label: "Completed", value: stats.projects_completed, icon: CheckCircle2 },
    { label: "Total budgets", value: formatMoney(stats.total_budget), icon: Sparkles },
  ];

  const steps = [
    {
      title: "Post your project",
      text: "Describe the work, set a budget range, a deadline and the skills you need.",
    },
    {
      title: "Compare proposals",
      text: "Developers send a price, a delivery time and a plan. You compare them side by side.",
    },
    {
      title: "Work in a shared workspace",
      text: "Chat, tasks, milestones and files live together, so nothing gets lost in inboxes.",
    },
    {
      title: "Accept and review",
      text: "Approve the delivery, close the project and leave a review that builds reputation.",
    },
  ];

  return (
    <>
      {/* ------------------------------------------------------------- hero */}
      <section className="relative overflow-hidden border-b border-slate-200 bg-white">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(60rem_30rem_at_70%_-10%,var(--color-brand-100),transparent)]"
        />
        <div className="relative mx-auto grid max-w-7xl gap-12 px-4 py-16 sm:px-6 lg:grid-cols-2 lg:px-8 lg:py-24">
          <div>
            <Badge className="bg-brand-50 text-brand-700 ring-brand-200">
              <ShieldCheck className="size-3.5" />
              Every deal stays on the platform
            </Badge>

            <h1 className="mt-5 text-4xl font-bold tracking-tight text-balance text-slate-900 sm:text-5xl">
              Hire developers for the work that actually ships
            </h1>

            <p className="mt-5 max-w-xl text-lg text-slate-600">
              DevMarket connects clients who need websites, apps, AI products and custom software
              with developers who build them. Proposals, chat, milestones and delivery — one place,
              one thread, one record of what was agreed.
            </p>

            <div className="mt-8 flex flex-wrap gap-3">
              {user ? (
                <ButtonLink href="/dashboard" size="lg">
                  Go to dashboard <ArrowRight className="size-4" />
                </ButtonLink>
              ) : (
                <>
                  <ButtonLink href="/register?role=client" size="lg">
                    Post a project <ArrowRight className="size-4" />
                  </ButtonLink>
                  <ButtonLink href="/register?role=developer" size="lg" variant="outline">
                    Find work as a developer
                  </ButtonLink>
                </>
              )}
            </div>

            <dl className="mt-12 grid grid-cols-2 gap-4 sm:grid-cols-4">
              {numbers.map(({ label, value, icon: Icon }) => (
                <div key={label} className="rounded-xl border border-slate-200 bg-white p-4">
                  <Icon className="size-4 text-brand-500" />
                  <dd className="mt-2 text-xl font-bold text-slate-900">{value}</dd>
                  <dt className="text-xs text-slate-500">{label}</dt>
                </div>
              ))}
            </dl>
          </div>

          <div className="lg:pl-8">
            <div className="card overflow-hidden">
              <div className="border-b border-slate-100 bg-slate-50 px-5 py-3">
                <p className="text-sm font-semibold text-slate-900">Latest open projects</p>
              </div>
              <ul className="divide-y divide-slate-100">
                {projects.slice(0, 4).map((project) => (
                  <li key={project.id}>
                    <Link
                      href={`/projects/${project.id}`}
                      className="block px-5 py-4 transition-colors hover:bg-slate-50"
                    >
                      <div className="flex items-start justify-between gap-4">
                        <p className="text-sm font-semibold text-slate-900">{project.title}</p>
                        <span className="shrink-0 text-sm font-semibold text-brand-600">
                          {formatRange(project.budget_min, project.budget_max, project.currency)}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-slate-500">
                        {project.category_name ?? "General"} · {project.proposals_count} proposals ·{" "}
                        {timeAgo(project.created_at)}
                      </p>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {project.skills.slice(0, 4).map((skill) => (
                          <SkillTag key={skill}>{skill}</SkillTag>
                        ))}
                      </div>
                    </Link>
                  </li>
                ))}
                {projects.length === 0 ? (
                  <li className="px-5 py-10 text-center text-sm text-slate-500">
                    No open projects yet — be the first to post one.
                  </li>
                ) : null}
              </ul>
              <div className="border-t border-slate-100 px-5 py-3">
                <Link
                  href="/projects"
                  className="inline-flex items-center gap-1 text-sm font-medium text-brand-600 hover:text-brand-700"
                >
                  Browse all projects <ArrowRight className="size-3.5" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------ how it works */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <h2 className="text-2xl font-bold tracking-tight text-slate-900">How DevMarket works</h2>
        <p className="mt-2 max-w-2xl text-slate-600">
          From a first brief to a signed-off delivery — the same four steps every time.
        </p>

        <ol className="mt-10 grid gap-6 md:grid-cols-2 lg:grid-cols-4">
          {steps.map((step, index) => (
            <li key={step.title} className="card p-6">
              <span className="grid size-9 place-items-center rounded-lg bg-brand-50 text-sm font-bold text-brand-700">
                {index + 1}
              </span>
              <p className="mt-4 font-semibold text-slate-900">{step.title}</p>
              <p className="mt-1.5 text-sm text-slate-600">{step.text}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* ------------------------------------------------------------ trust */}
      <section className="border-y border-slate-200 bg-white">
        <div className="mx-auto grid max-w-7xl gap-8 px-4 py-16 sm:px-6 md:grid-cols-3 lg:px-8">
          <div>
            <MessageSquareLock className="size-6 text-brand-600" />
            <p className="mt-3 font-semibold text-slate-900">Protected chat</p>
            <p className="mt-1.5 text-sm text-slate-600">
              Messages containing phone numbers, e-mails, messenger handles or payment details are
              not delivered at all. Repeated attempts are reported and lead to a block.
            </p>
          </div>
          <div>
            <Milestone className="size-6 text-brand-600" />
            <p className="mt-3 font-semibold text-slate-900">Milestone-based delivery</p>
            <p className="mt-1.5 text-sm text-slate-600">
              Split the work into stages with their own amounts and dates. Everyone can see what is
              done, what is submitted and what is still open.
            </p>
          </div>
          <div>
            <BadgeCheck className="size-6 text-brand-600" />
            <p className="mt-3 font-semibold text-slate-900">Reputation that means something</p>
            <p className="mt-1.5 text-sm text-slate-600">
              Reviews can only be left on a completed project by the two people who worked on it.
              No bought ratings.
            </p>
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------- developers */}
      {developers.length > 0 ? (
        <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
          <div className="flex items-end justify-between gap-4">
            <div>
              <h2 className="text-2xl font-bold tracking-tight text-slate-900">Top rated developers</h2>
              <p className="mt-2 text-slate-600">People who deliver and get reviewed for it.</p>
            </div>
            <Link
              href="/developers"
              className="hidden shrink-0 items-center gap-1 text-sm font-medium text-brand-600 hover:text-brand-700 sm:inline-flex"
            >
              See all <ArrowRight className="size-3.5" />
            </Link>
          </div>

          <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {developers.map((developer) => (
              <li key={developer.id} className="card p-5 transition-shadow hover:shadow-md">
                <Link href={`/profile/${developer.id}`} className="block">
                  <div className="flex items-center gap-3">
                    <Avatar name={developer.full_name} url={developer.avatar_url} />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-slate-900">
                        {developer.full_name}
                      </p>
                      <p className="truncate text-xs text-slate-500">{developer.country ?? "—"}</p>
                    </div>
                  </div>
                  <p className="mt-3 line-clamp-2 text-sm text-slate-600">
                    {truncate(developer.headline, 80)}
                  </p>
                  <div className="mt-3 flex items-center justify-between">
                    <Stars value={developer.rating} showValue count={developer.reviews_count} />
                    {developer.hourly_rate ? (
                      <span className="text-sm font-semibold text-slate-900">
                        {formatMoney(developer.hourly_rate)}/h
                      </span>
                    ) : null}
                  </div>
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {developer.skills.slice(0, 3).map((skill) => (
                      <SkillTag key={skill}>{skill}</SkillTag>
                    ))}
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {/* --------------------------------------------------------------- cta */}
      {user ? null : (
        <section className="bg-slate-900">
          <div className="mx-auto flex max-w-7xl flex-col items-start gap-6 px-4 py-14 sm:px-6 lg:flex-row lg:items-center lg:justify-between lg:px-8">
            <div>
              <h2 className="text-2xl font-bold text-white">Ready to start?</h2>
              <p className="mt-2 max-w-xl text-slate-300">
                Create an account in under a minute. Post a project, or set up a developer profile
                and start sending proposals today.
              </p>
            </div>
            <div className="flex gap-3">
              <ButtonLink href="/register" size="lg">
                Create an account
              </ButtonLink>
              <ButtonLink
                href="/login"
                size="lg"
                variant="outline"
                className="border-slate-700 bg-transparent text-white hover:bg-slate-800"
              >
                Sign in
              </ButtonLink>
            </div>
          </div>
        </section>
      )}
    </>
  );
}
