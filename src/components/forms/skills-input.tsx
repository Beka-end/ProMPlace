"use client";

import { useMemo, useState } from "react";
import { Plus, X } from "lucide-react";
import { SKILL_SUGGESTIONS } from "@/lib/constants";
import { Input } from "@/components/ui/field";
import { cn } from "@/lib/utils";

/**
 * Tag input backed by hidden inputs, so the enclosing <form> submits the
 * selected skills with formData.getAll("skills") — no client state crosses the
 * network boundary.
 */
export function SkillsInput({
  name = "skills",
  defaultValue = [],
  max = 15,
  placeholder = "Add a skill and press Enter",
}: {
  name?: string;
  defaultValue?: string[];
  max?: number;
  placeholder?: string;
}) {
  const [skills, setSkills] = useState<string[]>(defaultValue);
  const [draft, setDraft] = useState("");

  const suggestions = useMemo(() => {
    const query = draft.trim().toLowerCase();
    const pool = SKILL_SUGGESTIONS.filter((skill) => !skills.includes(skill));
    if (!query) return pool.slice(0, 8);
    return pool.filter((skill) => skill.toLowerCase().includes(query)).slice(0, 8);
  }, [draft, skills]);

  function add(skill: string) {
    const value = skill.trim();
    if (!value || skills.length >= max) return;
    if (skills.some((existing) => existing.toLowerCase() === value.toLowerCase())) return;
    setSkills([...skills, value]);
    setDraft("");
  }

  return (
    <div>
      {skills.map((skill) => (
        <input key={skill} type="hidden" name={name} value={skill} />
      ))}

      {skills.length > 0 ? (
        <ul className="mb-2 flex flex-wrap gap-1.5">
          {skills.map((skill) => (
            <li key={skill}>
              <span className="inline-flex items-center gap-1 rounded-md bg-brand-50 py-1 pr-1 pl-2 text-xs font-medium text-brand-700 ring-1 ring-brand-200 ring-inset">
                {skill}
                <button
                  type="button"
                  aria-label={`Remove ${skill}`}
                  onClick={() => setSkills(skills.filter((item) => item !== skill))}
                  className="rounded p-0.5 hover:bg-brand-100"
                >
                  <X className="size-3" />
                </button>
              </span>
            </li>
          ))}
        </ul>
      ) : null}

      <Input
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === ",") {
            event.preventDefault();
            add(draft);
          }
          if (event.key === "Backspace" && !draft && skills.length) {
            setSkills(skills.slice(0, -1));
          }
        }}
        placeholder={skills.length >= max ? `Maximum ${max} skills` : placeholder}
        disabled={skills.length >= max}
      />

      {suggestions.length > 0 && skills.length < max ? (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {suggestions.map((skill) => (
            <button
              key={skill}
              type="button"
              onClick={() => add(skill)}
              className={cn(
                "inline-flex items-center gap-1 rounded-md border border-dashed border-slate-300 px-2 py-1",
                "text-xs text-slate-600 transition-colors hover:border-brand-400 hover:text-brand-700",
              )}
            >
              <Plus className="size-3" />
              {skill}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
