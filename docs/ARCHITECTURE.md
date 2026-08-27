# Architecture

## Shape of the system

```
Browser
  │  server components read through the anon key
  │  forms post to server actions
  ▼
Next.js (App Router, server components + server actions)
  │  every mutation: zod validation → authorisation → RPC
  ▼
PostgreSQL / Supabase
     row level security on every table
     SECURITY DEFINER functions for each state transition
     triggers that enforce what policies cannot express
```

The important property: **the database is the authority, not the UI**. Every rule the
product depends on — who may accept a proposal, who may approve a milestone, what a chat
message may contain — is enforced in SQL. The application layer repeats those checks for a
better error message, never as the only line of defence. That is what makes
`npm run db:test` a meaningful test: it bypasses the entire application and the rules still
hold.

## Authentication and roles

Supabase Auth owns identities. A trigger on `auth.users` creates the matching row in
`public.profiles` and reads the requested role from the sign-up metadata — with `admin`
rejected, so it can never be self-assigned.

Three roles:

| Role | Can |
| --- | --- |
| `client` | Post projects, review proposals, hire, run the workspace, review the developer |
| `developer` | Maintain a profile, search projects, send proposals, deliver work |
| `admin` | Moderate users, projects, proposals and reports; read platform statistics |

`src/lib/auth.ts` exposes `getSessionUser`, `requireUser`, `requireRole` and `requireAdmin`.
`getSessionUser` is wrapped in React `cache`, so a page that needs the profile in several
places still makes one round trip.

A trigger (`guard_profile_columns`) stops a user from editing their own `role`,
`is_blocked`, `violation_count`, `rating`, `reviews_count`, `completed_projects` or
`total_earned`. It is deliberately **not** `SECURITY DEFINER`: a trigger runs under the
current execution context, so `current_user` is `authenticated` for a direct API update
(and the guard applies) but the function owner inside the RPCs that legitimately maintain
those counters.

## Data model

| Table | Purpose |
| --- | --- |
| `profiles` | One per auth user: role, skills, rate, reputation, moderation state |
| `categories` | Project taxonomy |
| `projects` | The brief: budget, deadline, skills, status, selected developer |
| `proposals` | One per (project, developer): price, delivery time, cover letter |
| `workspaces` | Created when a proposal is accepted; carries the payment columns |
| `milestones` | Stages with their own amount, due date and status |
| `tasks` | The shared task board inside a workspace |
| `project_files` | Metadata for objects in the `project-files` storage bucket |
| `conversations` / `messages` | One thread per (project, developer) |
| `violations` | Every blocked message, with the reasons that matched |
| `reports` | User complaints and automatic moderation reports |
| `reviews` | One per (workspace, reviewer), only after completion |
| `notifications` | In-app notifications |
| `app_settings` | Commission percentage and the moderation thresholds |

## Access control

Row level security is on for every table. Policies use `SECURITY DEFINER` helpers
(`is_admin`, `auth_role`, `is_project_owner`, `is_workspace_member`, …) so a policy never
recurses into the table it protects.

Where a policy cannot express the rule, column privileges do:

```sql
grant update (read_at) on public.messages to authenticated;
grant update (title, description, amount, due_date, position) on public.milestones to authenticated;
grant update (deadline) on public.workspaces to authenticated;
```

So a participant can mark a message read but never rewrite one; a client can reshape a
milestone but its status only moves through `set_milestone_status()`, which checks who is
allowed to move it; and the agreed amount, the commission and the payment status on a
workspace are set once by `accept_proposal()` and are not writable from the API at all.

`messages` has no INSERT privilege for `authenticated` whatsoever. The only way a message
can be stored is `public.send_message()`, which runs the contact guard first.

## Business logic

Each state transition is one function that authorises itself:

| Function | What it does |
| --- | --- |
| `submit_proposal` | Validates the cover letter, creates the proposal, opens the chat thread, notifies the client |
| `accept_proposal` | Accepts one proposal, rejects the rest, creates the workspace with the payment columns and a default three-stage milestone plan |
| `reject_proposal` | Declines a proposal and notifies the developer |
| `update_workspace_status` | The state machine, with a per-role table of allowed transitions |
| `set_milestone_status` | Developer submits, client approves — never the other way round |
| `send_message` | The contact guard, then delivery |
| `record_violation` | Moderation bookkeeping for a blocked message; has no delivery path at all |
| `leave_review` | Only after completion, only by a participant; recomputes the rating |
| `admin_block_user` / `admin_unblock_user` / `admin_resolve_report` / `admin_stats` | Moderation, admin-only |
| `platform_stats` / `featured_projects` / `featured_developers` | Public reads for the landing page, exposing only safe columns |

## The contact guard

Two independent implementations, tested against one shared corpus:

- `src/lib/guard/contact-filter.ts` — TypeScript, used by the composer and the server
  actions. Returns the reasons and the fragments that matched.
- `public.detect_contact_info()` — PL/pgSQL, used by `send_message()`, `submit_proposal()`
  and the `BEFORE INSERT` trigger on `messages`.

Both examine the text on four surfaces, because an evader mixes scripts and separators:

| Surface | Defeats |
| --- | --- |
| normalised original | plain text |
| Cyrillic look-alikes folded to Latin | `тelegram` |
| Latin look-alikes folded to Cyrillic | `tелеграм` |
| all separators removed | `t-e-l-e-g-r-a-m`, `t . me / user` |

Phone detection collapses separators that sit between two digits and then looks for a run
of 9–15 digits, with an exemption for amounts of money — which is why `+7 (707) 123-45-67`
matches and `бюджет 1 000 000 тенге` does not.

Messenger names get one further rule. On a development marketplace they are frequently the
work itself, so a bare mention inside a technical context (`bot`, `API`, `integration`,
`parser`, `webhook`, `newsletter`, …) is allowed, while a handle or a link is never
allowed. That keeps "нужен Telegram bot для склада" deliverable and
"мой телеграм @devmaster" blocked.

When a message matches, `record_violation()` writes the violation, increments the counter,
files an automatic report at the reporting threshold and blocks the account at the block
threshold. The message itself is never stored.

Note that a JavaScript `\b` is ASCII-only and silently fails against Cyrillic; every
pattern in the TypeScript guard therefore uses explicit Unicode look-arounds. This was a
real bug caught by the test corpus.

## Payments

Not connected, by design. The columns exist and are populated:

```
project_amount           the accepted bid
platform_fee_percentage  the rate agreed for this deal, copied from app_settings
platform_fee_amount      generated column: project_amount × fee ÷ 100
developer_amount         generated column: project_amount − platform_fee_amount
payment_status           unpaid → pending → escrow → released / refunded
```

Completing a project moves `payment_status` to `pending` and credits the developer's
`total_earned` with the **net** amount, so the reported earnings already exclude the
commission. The future flow is `client → payment provider → platform commission +
developer payout`; the provider is the only missing part.

Changing the commission in the admin panel affects deals accepted from then on. Existing
workspaces keep the rate they were created with, because the percentage is stored per deal
rather than read from settings at display time.

## Types

`src/lib/database.types.ts` is generated from a live database by `scripts/gen-types.mjs`,
including enums, function signatures and foreign key relationships (so embedded selects
such as `.select("*, categories(name)")` are typed). Hand-written types drift from the SQL;
generated ones cannot.

```bash
npm run db:types
```
