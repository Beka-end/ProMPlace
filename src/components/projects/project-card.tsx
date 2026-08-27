import Link from "next/link";
import { Clock, MessageSquare, Users } from "lucide-react";
import { Badge, SkillTag } from "@/components/ui/badge";
import { PROJECT_STATUS } from "@/lib/constants";
import { formatRange, timeAgo, truncate } from "@/lib/utils";
import type { Tables } from "@/lib/database.types";

export interface ProjectCardData extends Tables<"projects"> {
  categories?: { name: string } | null;
  profiles?: { full_name: string; rating: number } | null;
}

export function ProjectCard({ project, showStatus = false }: { project: ProjectCardData; showStatus?: boolean }) {
  const status = PROJECT_STATUS[project.status];

  return (
    <article className="card p-5 transition-shadow hover:shadow-md">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <Link href={`/projects/${project.id}`} className="group">
            <h3 className="text-base font-semibold text-slate-900 group-hover:text-brand-700">
              {project.title}
            </h3>
          </Link>
          <p className="mt-1 text-xs text-slate-500">
            {project.categories?.name ?? "General"} · posted {timeAgo(project.created_at)}
          </p>
        </div>
        <div className="text-right">
          <p className="font-semibold text-slate-900">
            {formatRange(project.budget_min, project.budget_max, project.currency)}
          </p>
          <p className="text-xs text-slate-500 capitalize">{project.project_type} price</p>
        </div>
      </div>

      <p className="prose-block mt-3 line-clamp-3 text-sm">{truncate(project.description, 260)}</p>

      {project.skills.length > 0 ? (
        <div className="mt-4 flex flex-wrap gap-1.5">
          {project.skills.slice(0, 6).map((skill) => (
            <SkillTag key={skill}>{skill}</SkillTag>
          ))}
          {project.skills.length > 6 ? (
            <span className="text-xs text-slate-400">+{project.skills.length - 6}</span>
          ) : null}
        </div>
      ) : null}

      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-slate-100 pt-3 text-xs text-slate-500">
        <span className="inline-flex items-center gap-1.5">
          <Users className="size-3.5" />
          {project.proposals_count} {project.proposals_count === 1 ? "proposal" : "proposals"}
        </span>
        {project.duration_days ? (
          <span className="inline-flex items-center gap-1.5">
            <Clock className="size-3.5" />
            {project.duration_days} days
          </span>
        ) : null}
        {project.experience_level ? (
          <span className="inline-flex items-center gap-1.5 capitalize">
            <MessageSquare className="size-3.5" />
            {project.experience_level} level
          </span>
        ) : null}
        {showStatus ? (
          <Badge className={`${status.className} ml-auto`}>{status.label}</Badge>
        ) : null}
      </div>
    </article>
  );
}
