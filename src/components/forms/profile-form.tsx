"use client";

import { useActionState } from "react";
import { updateProfileAction } from "@/lib/actions/profile";
import { IDLE } from "@/lib/actions/types";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { Alert } from "@/components/ui/alert";
import { SkillsInput } from "./skills-input";
import { EXPERIENCE_LEVELS } from "@/lib/constants";
import type { Profile } from "@/lib/auth";

export function ProfileForm({ profile }: { profile: Profile }) {
  const [state, formAction] = useActionState(updateProfileAction, IDLE);
  const isDeveloper = profile.role === "developer";

  return (
    <form action={formAction} className="space-y-6">
      {state.message ? (
        <Alert tone={state.ok ? "success" : "danger"}>{state.message}</Alert>
      ) : null}

      <div className="card p-6">
        <h2 className="text-sm font-semibold text-slate-900">Basics</h2>
        <div className="mt-5 space-y-5">
          <Field label="Full name" htmlFor="fullName" required error={state.fieldErrors?.fullName}>
            <Input id="fullName" name="fullName" defaultValue={profile.full_name} required />
          </Field>

          <Field
            label="Headline"
            htmlFor="headline"
            hint="One line that says what you do. Shown in search results."
            error={state.fieldErrors?.headline}
          >
            <Input
              id="headline"
              name="headline"
              defaultValue={profile.headline ?? ""}
              placeholder={isDeveloper ? "Senior Full-Stack Engineer · Next.js & PostgreSQL" : "Founder at Acme"}
              maxLength={120}
            />
          </Field>

          <Field label="About" htmlFor="bio" error={state.fieldErrors?.bio}>
            <Textarea
              id="bio"
              name="bio"
              rows={6}
              defaultValue={profile.bio ?? ""}
              placeholder="What you work on, how you work, what you are good at."
            />
          </Field>

          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="Country" htmlFor="country">
              <Input id="country" name="country" defaultValue={profile.country ?? ""} />
            </Field>
            <Field label="City" htmlFor="city">
              <Input id="city" name="city" defaultValue={profile.city ?? ""} />
            </Field>
          </div>
        </div>
      </div>

      {isDeveloper ? (
        <div className="card p-6">
          <h2 className="text-sm font-semibold text-slate-900">Developer profile</h2>
          <div className="mt-5 space-y-5">
            <Field
              label="Skills"
              hint="Clients filter by these. Up to 15."
              error={state.fieldErrors?.skills}
            >
              <SkillsInput defaultValue={profile.skills} />
            </Field>

            <div className="grid gap-5 sm:grid-cols-2">
              <Field label="Hourly rate (USD)" htmlFor="hourlyRate" error={state.fieldErrors?.hourlyRate}>
                <Input
                  id="hourlyRate"
                  name="hourlyRate"
                  type="number"
                  min={0}
                  step="1"
                  defaultValue={profile.hourly_rate ?? ""}
                />
              </Field>

              <Field label="Experience level" htmlFor="experienceLevel">
                <Select
                  id="experienceLevel"
                  name="experienceLevel"
                  defaultValue={profile.experience_level ?? ""}
                >
                  <option value="">Not set</option>
                  {EXPERIENCE_LEVELS.map((level) => (
                    <option key={level.value} value={level.value}>
                      {level.label}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>

            <Field label="Portfolio URL" htmlFor="portfolioUrl" error={state.fieldErrors?.portfolioUrl}>
              <Input
                id="portfolioUrl"
                name="portfolioUrl"
                type="url"
                defaultValue={profile.portfolio_url ?? ""}
                placeholder="https://"
              />
            </Field>

            <Field label="GitHub URL" htmlFor="githubUrl" error={state.fieldErrors?.githubUrl}>
              <Input
                id="githubUrl"
                name="githubUrl"
                type="url"
                defaultValue={profile.github_url ?? ""}
                placeholder="https://github.com/username"
              />
            </Field>

            <Field label="Website" htmlFor="websiteUrl" error={state.fieldErrors?.websiteUrl}>
              <Input
                id="websiteUrl"
                name="websiteUrl"
                type="url"
                defaultValue={profile.website_url ?? ""}
                placeholder="https://"
              />
            </Field>

            <label className="flex items-center gap-2.5">
              <input
                type="checkbox"
                name="available"
                defaultChecked={profile.available}
                className="size-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
              />
              <span className="text-sm text-slate-700">
                I am available for new projects
              </span>
            </label>
          </div>
        </div>
      ) : (
        <>
          {profile.skills.map((skill) => (
            <input key={skill} type="hidden" name="skills" value={skill} />
          ))}
        </>
      )}

      <div className="flex justify-end">
        <SubmitButton size="lg">Save profile</SubmitButton>
      </div>
    </form>
  );
}
