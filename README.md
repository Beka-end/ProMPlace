# DevMarket

A marketplace for software development work. Clients post projects, developers send
proposals, and once a developer is selected the whole deal — chat, tasks, milestones,
files and delivery — happens in one workspace.

Built with **Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4, Supabase and
PostgreSQL**. Every feature reads and writes real data through row level security; nothing
on the screen is mocked.

---

## The flow

```
Register → Create project → Developer finds it → Proposal → Client accepts
        → Workspace (chat · tasks · milestones · files) → Complete → Review
```

Project lifecycle: `draft → open → pending → in_progress → submitted ⇄ revision → completed`

Each transition is a database function that checks who is allowed to perform it. A
developer cannot mark their own work as accepted; a client cannot submit work on the
developer's behalf. The rules live in the database, not only in the UI.

---

## Getting started

### 1. Create a Supabase project

Any free project works. From **Project Settings → API** copy the project URL, the anon key
and the service role key.

### 2. Configure the app

```bash
cp .env.example .env.local
```

```dotenv
NEXT_PUBLIC_SUPABASE_URL=https://your-project-ref.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=...
SUPABASE_SERVICE_ROLE_KEY=...
NEXT_PUBLIC_SITE_URL=http://localhost:3000
```

### 3. Create the schema

In the Supabase **SQL Editor**, run these files in order:

| File | What it creates |
| --- | --- |
| `supabase/migrations/0001_schema.sql` | Tables, enums, indexes, triggers |
| `supabase/migrations/0002_rls.sql` | Row level security, grants, storage bucket, realtime |
| `supabase/migrations/0003_functions.sql` | The chat guard and every business rule |
| `supabase/seed.sql` | Demo data — optional, but the site looks alive with it |

With the Supabase CLI instead:

```bash
supabase db push && supabase db execute --file supabase/seed.sql
```

In **Authentication → Providers → Email**, switch *Confirm email* off if you want sign-up
to log you straight in (recommended for a local demo).

### 4. Run it

```bash
npm install
npm run dev
```

### Demo accounts

The seed file creates 13 accounts. Password for all of them: `password123`

| Role | E-mail |
| --- | --- |
| Client | `client1@devmarket.dev` … `client4@devmarket.dev` |
| Developer | `dev1@devmarket.dev` … `dev8@devmarket.dev` |
| Admin | `admin@devmarket.dev` |

The seed also includes projects in every status, proposals, two completed projects with
reviews, an active workspace mid-delivery, and a developer with recorded chat violations
so the moderation queue is not empty.

---

## Protecting the commission

The platform earns from a commission on each deal, so the chat must not become a way to
take the deal elsewhere. A message containing contact or payment details **is not sent** —
it is never written to the database at all. The sender is told what to remove, and a
violation is recorded.

What is blocked: phone numbers, e-mail addresses, Telegram / WhatsApp / Viber / Skype
handles and links, bank and card details (including Kaspi, Halyk, IBAN and card numbers),
external payment links (PayPal, Revolut, Qiwi, crypto wallets), and direct offers to work
around the platform.

What is **not** blocked, because it is ordinary project talk:

> "Python 3.12" · "10 дней" · "$500" · "бюджет 1 000 000 тенге" · "PostgreSQL 16.13"
> · "@types/node" · "@media (min-width: 768px)" · "нужен Telegram bot для склада"
> · "WhatsApp Business API integration"

That last pair matters on a development marketplace: a messenger name is often the work
itself, so a bare mention inside a technical context is allowed while a handle or a link
is not.

Evasion is handled too — `t-e-l-e-g-r-a-m`, `john (at) mail dot com`, Cyrillic look-alikes
(`tелеграм`), zero-width characters and grouped phone numbers all match.

**Three layers, on purpose:**

1. `src/lib/guard/contact-filter.ts` — runs in the composer as you type and again in the
   server action.
2. `public.detect_contact_info()` — an independent implementation in SQL, called by
   `public.send_message()`, which is the only way a row can reach the `messages` table
   (`authenticated` has no INSERT privilege on it).
3. A `BEFORE INSERT` trigger on `messages` that rejects contact details even for a direct
   insert made with the service role.

Both implementations are tested against the same corpus in
`tests/fixtures/guard-cases.json`, so they cannot drift apart.

**Escalation:** every blocked message increments `profiles.violation_count`. At 3
violations an automatic report is filed for the admins; at 5 the account is blocked and
can no longer post projects, send proposals or use the chat. The thresholds live in
`app_settings` and an admin can reset them.

---

## Payments

Real payments are deliberately **not** connected. The workspace shows a disabled
**"Payment coming soon"** button.

The database is ready for them. Every workspace already stores:

| Column | Meaning |
| --- | --- |
| `project_amount` | The accepted bid |
| `platform_fee_percentage` | Commission rate agreed for this deal |
| `platform_fee_amount` | Generated: `project_amount × fee ÷ 100` |
| `developer_amount` | Generated: what the developer receives |
| `payment_status` | `unpaid → pending → escrow → released / refunded` |

The intended flow is `client → payment provider → platform commission + developer payout`.
Connecting a provider is the only missing piece; nothing else has to move.

---

## Verifying it

```bash
npm run verify     # typecheck + lint + unit tests + production build
npm run db:test    # the full marketplace flow against a real PostgreSQL server
npm run smoke      # boots the build and checks every route
```

`npm run db:test` is the interesting one. It creates a throwaway database, applies the
migrations and the seed, then walks the entire flow as five different users — each of them
connected through a non-superuser role with a JWT claim, exactly as Supabase does, so the
row level security policies are genuinely enforced rather than simulated.

It asserts 110 things, including:

- a sign-up creates the matching profile, and `admin` cannot be self-assigned;
- a developer cannot post a project and a client cannot bid on one;
- a competing developer cannot read other proposals, or the workspace, or the chat;
- blocked messages are recorded but never stored, and the account is blocked at the
  configured threshold;
- the status machine rejects every transition the actor is not allowed to make;
- `platform_fee_amount` and `developer_amount` are derived correctly from the accepted bid;
- a client cannot rewrite a delivered message, approve a milestone by hand, or lower the
  commission on their own deal.

Running it needs a local PostgreSQL 16 (see `scripts/local-supabase-shim.sql`, which
recreates the small part of Supabase the migrations depend on). It is never applied to a
real Supabase project.

---

## Layout

```
src/
  app/                      routes (App Router)
    (auth)/                 sign in, sign up
    projects/               browse, detail, create, edit
    workspace/[id]/         overview · chat · tasks · milestones · files
    messages/               conversation list and thread
    admin/                  users · projects · proposals · reports
  components/
    ui/                     buttons, fields, badges, avatars, alerts
    projects/ proposals/ workspace/ chat/ forms/ admin/ layout/
  lib/
    actions/                server actions — validation and authorisation
    guard/contact-filter.ts the anti-bypass filter
    supabase/               browser, server, admin clients and middleware
    database.types.ts       generated from the live schema
    validation.ts           zod schemas used by every server action
supabase/
  migrations/               0001 schema · 0002 access control · 0003 business logic
  seed.sql                  demo data
scripts/
  db-test.mjs               the flow test described above
  gen-types.mjs             regenerates database.types.ts from a live database
  smoke.mjs                 route-level smoke test
```

Full architecture notes are in [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

---

## Notes and limitations

- **E-mail delivery** is whatever your Supabase project is configured for. With
  *Confirm email* switched on, a new account has to confirm before signing in.
- **Realtime chat** needs the `messages` table in the `supabase_realtime` publication;
  `0002_rls.sql` adds it. If realtime is unavailable, messages still appear — the send
  action returns the stored row and the thread updates on navigation.
- **File uploads** use the private `project-files` storage bucket created by
  `0002_rls.sql`, with policies that scope every object to its workspace.
- **The browser-level end-to-end flow was not automated**, because Supabase Auth cannot
  run locally without Docker in this environment. The database half of that flow is
  covered by `npm run db:test` against a real PostgreSQL server, and the route half by
  `npm run smoke`.
