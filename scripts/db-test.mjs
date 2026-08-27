#!/usr/bin/env node
/**
 * End-to-end verification of the DevMarket database against a real PostgreSQL
 * server: schema, RLS policies, the anti-bypass chat guard and every state
 * transition of the marketplace flow.
 *
 * Each actor connects through the non-superuser `apiuser` login and switches to
 * the `authenticated` role with a JWT claim, exactly like Supabase does, so the
 * row level security policies are genuinely enforced.
 *
 *   npm run db:test
 *   DATABASE_URL=postgres://postgres@127.0.0.1:55432/postgres npm run db:test
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, "..");

const ADMIN_URL = process.env.DATABASE_URL ?? "postgres://postgres@127.0.0.1:55432/postgres";
const TEST_DB = process.env.TEST_DB ?? "devmarket_test";
const API_URL_BASE = process.env.API_DATABASE_URL ?? "postgres://apiuser:apiuser@127.0.0.1:55432";

let passed = 0;
let failed = 0;
const failures = [];

function ok(name) {
  passed++;
  console.log(`  \x1b[32m✓\x1b[0m ${name}`);
}
function bad(name, detail) {
  failed++;
  failures.push(`${name} — ${detail}`);
  console.log(`  \x1b[31m✗ ${name}\x1b[0m\n      ${detail}`);
}
function check(name, condition, detail = "condition was false") {
  if (condition) ok(name);
  else bad(name, detail);
}
function section(title) {
  console.log(`\n\x1b[1m${title}\x1b[0m`);
}

/** Runs `fn` and asserts that it fails with an error matching `pattern`. */
async function denied(name, fn, pattern) {
  try {
    await fn();
    bad(name, "expected the operation to be rejected, but it succeeded");
  } catch (error) {
    const message = String(error.message ?? error);
    if (!pattern || pattern.test(message)) ok(name);
    else bad(name, `rejected with an unexpected error: ${message}`);
  }
}

/** Runs `fn` and reports the error instead of aborting the whole suite. */
async function allowed(name, fn) {
  try {
    const value = await fn();
    ok(name);
    return value;
  } catch (error) {
    bad(name, String(error.message ?? error));
    return undefined;
  }
}

class Actor {
  constructor(label, userId) {
    this.label = label;
    this.userId = userId;
    this.client = new pg.Client({ connectionString: `${API_URL_BASE}/${TEST_DB}` });
  }
  async connect() {
    await this.client.connect();
    await this.client.query("set role authenticated");
    if (this.userId) {
      await this.client.query("select set_config('request.jwt.claims', $1, false)", [
        JSON.stringify({ sub: this.userId, role: "authenticated" }),
      ]);
    }
    return this;
  }
  async q(sql, params = []) {
    const result = await this.client.query(sql, params);
    return result.rows;
  }
  async one(sql, params = []) {
    const rows = await this.q(sql, params);
    return rows[0];
  }
  async end() {
    await this.client.end();
  }
}

async function main() {
  // ---------------------------------------------------------------- setup ---
  section("Setup — rebuilding the test database");
  const root = new pg.Client({ connectionString: ADMIN_URL });
  await root.connect();
  await root.query(
    `select pg_terminate_backend(pid) from pg_stat_activity where datname = $1 and pid <> pg_backend_pid()`,
    [TEST_DB],
  );
  await root.query(`drop database if exists ${TEST_DB}`);
  await root.query(`create database ${TEST_DB}`);
  await root.end();

  const adminUrl = new URL(ADMIN_URL.replace("postgres://", "http://"));
  const dbUrl = `postgres://${adminUrl.username || "postgres"}${adminUrl.password ? ":" + adminUrl.password : ""}@${adminUrl.hostname}:${adminUrl.port || 5432}/${TEST_DB}`;
  const db = new pg.Client({ connectionString: dbUrl });
  await db.connect();

  const files = [
    "scripts/local-supabase-shim.sql",
    "supabase/migrations/0001_schema.sql",
    "supabase/migrations/0002_rls.sql",
    "supabase/migrations/0003_functions.sql",
    "supabase/seed.sql",
  ];
  for (const file of files) {
    await db.query(readFileSync(join(ROOT, file), "utf8"));
    ok(`applied ${file}`);
  }

  // Helper used below to create accounts the way Supabase Auth would.
  await db.query(`
    create or replace function public.test_signup(p_email text, p_role text, p_name text)
    returns uuid language plpgsql as $fn$
    declare v_id uuid := gen_random_uuid();
    begin
      insert into auth.users (id, email, raw_user_meta_data)
      values (v_id, p_email, jsonb_build_object('role', p_role, 'full_name', p_name));
      return v_id;
    end $fn$;
  `);

  const ids = {
    admin: "a0000000-0000-4000-8000-000000000001",
    client: "c1000000-0000-4000-8000-000000000001",
    dev: "d1000000-0000-4000-8000-000000000001",
  };

  // ------------------------------------------------------- 1. registration ---
  section("1. Registration — a sign-up creates the matching profile");
  const newClientId = (await db.query(`select public.test_signup('flow.client@test.dev','client','Flow Client') as id`)).rows[0].id;
  const newDevId = (await db.query(`select public.test_signup('flow.dev@test.dev','developer','Flow Developer') as id`)).rows[0].id;
  const outsiderId = (await db.query(`select public.test_signup('outsider@test.dev','developer','Outsider') as id`)).rows[0].id;
  const escalatorId = (await db.query(`select public.test_signup('sneaky@test.dev','admin','Sneaky') as id`)).rows[0].id;

  const newClient = (await db.query(`select role, full_name from public.profiles where id = $1`, [newClientId])).rows[0];
  check("sign-up creates a profile with the requested role", newClient?.role === "client", `got ${JSON.stringify(newClient)}`);
  const newDev = (await db.query(`select role from public.profiles where id = $1`, [newDevId])).rows[0];
  check("developer sign-up gets the developer role", newDev?.role === "developer");
  const escalator = (await db.query(`select role from public.profiles where id = $1`, [escalatorId])).rows[0];
  check("'admin' cannot be self-assigned at sign-up", escalator?.role === "client", `got ${escalator?.role}`);

  const client = await new Actor("client", newClientId).connect();
  const dev = await new Actor("developer", newDevId).connect();
  const outsider = await new Actor("outsider", outsiderId).connect();
  const admin = await new Actor("admin", ids.admin).connect();

  await denied(
    "a user cannot promote themselves to admin",
    () => client.q(`update public.profiles set role = 'admin' where id = $1`, [newClientId]),
    /PROTECTED_COLUMN/,
  );
  await denied(
    "a user cannot change their own moderation counters",
    () => client.q(`update public.profiles set violation_count = 99 where id = $1`, [newClientId]),
    /PROTECTED_COLUMN/,
  );
  await denied(
    "a user cannot unblock themselves or inflate their rating",
    () => client.q(`update public.profiles set is_blocked = false, rating = 5 where id = $1`, [newClientId]),
    /PROTECTED_COLUMN/,
  );
  await allowed("a user can edit their own profile fields", () =>
    client.q(`update public.profiles set headline = 'Flow test client', city = 'Almaty' where id = $1`, [newClientId]),
  );

  // ------------------------------------------------------ 2. create project ---
  section("2. Client creates a project");
  const project = await allowed("client publishes a project", async () =>
    client.one(
      `insert into public.projects (client_id, category_id, title, description, skills, budget_min, budget_max, deadline, duration_days, status)
       values (auth.uid(), (select id from public.categories where slug = 'web-development'),
               'Flow test — analytics dashboard for a delivery service',
               'We need a dashboard that aggregates delivery times per city and per courier, with CSV export and a weekly email digest. The backend already exposes a documented REST API.',
               array['Next.js','TypeScript','PostgreSQL'], 2000, 4000, current_date + 30, 30, 'open')
       returning id, status, proposals_count`,
    ),
  );
  const projectId = project?.id;

  await denied(
    "a developer cannot publish a project",
    () =>
      dev.q(
        `insert into public.projects (client_id, title, description, budget_min, budget_max, status)
         values ($1, 'Developer trying to post a project', 'This insert must be rejected by the row level security policy on projects.', 100, 200, 'open')`,
        [newDevId],
      ),
    /row-level security|violates/i,
  );
  await denied(
    "a client cannot publish a project on behalf of somebody else",
    () =>
      client.q(
        `insert into public.projects (client_id, title, description, budget_min, budget_max, status)
         values ($1, 'Impersonating another client account', 'This insert must be rejected because client_id does not match the authenticated user.', 100, 200, 'open')`,
        [ids.client],
      ),
    /row-level security|violates/i,
  );

  // -------------------------------------------------- 3. developer finds it ---
  section("3. Developer discovers the project");
  const found = await dev.q(
    `select id from public.projects where status = 'open' and id = $1`, [projectId],
  );
  check("open project is visible to any developer", found.length === 1);

  const searchHits = await dev.q(
    `select count(*)::int as n from public.projects
      where status = 'open' and 'TypeScript' = any(skills)`,
  );
  check("skill filter returns projects", searchHits[0].n >= 1, `got ${searchHits[0].n}`);

  await db.query(`update public.projects set status = 'draft' where id = $1`, [projectId]);
  const draftVisible = await dev.q(`select id from public.projects where id = $1`, [projectId]);
  check("a draft project is hidden from other users", draftVisible.length === 0);
  const draftOwner = await client.q(`select id from public.projects where id = $1`, [projectId]);
  check("a draft project is still visible to its owner", draftOwner.length === 1);
  await db.query(`update public.projects set status = 'open' where id = $1`, [projectId]);

  // ------------------------------------------------------- 4. the proposal ---
  section("4. Developer sends a proposal");
  const proposalId = (
    await allowed("developer submits a proposal", () =>
      dev.one(`select public.submit_proposal($1, $2, $3, $4) as id`, [
        projectId,
        "I have built two delivery analytics dashboards. Plan: week one the aggregation queries, week two the dashboard and CSV export, week three the email digest and handover.",
        3200,
        24,
      ]),
    )
  )?.id;
  check("proposal was created", Boolean(proposalId));

  const counted = await client.one(`select proposals_count from public.projects where id = $1`, [projectId]);
  check("projects.proposals_count is kept in sync", counted?.proposals_count === 1, `got ${counted?.proposals_count}`);

  const convo = await dev.q(`select id from public.conversations where project_id = $1 and developer_id = $2`, [projectId, newDevId]);
  check("a chat thread is opened with the proposal", convo.length === 1);
  const conversationId = convo[0]?.id;

  await denied(
    "the same developer cannot send a second proposal",
    () => dev.q(`select public.submit_proposal($1, $2, $3, $4)`, [projectId, "Trying to send a duplicate proposal for the same project.", 3000, 20]),
    /duplicate key|unique/i,
  );
  await denied(
    "a client cannot submit a proposal",
    () => client.q(`select public.submit_proposal($1, $2, $3, $4)`, [projectId, "A client account must not be able to bid on a project at all.", 1000, 10]),
    /DEVELOPER_ONLY/,
  );
  await denied(
    "a proposal containing contact details is rejected",
    () =>
      outsider.q(`select public.submit_proposal($1, $2, $3, $4)`, [
        projectId,
        "I can do this quickly, write me on telegram @fastdev or call +7 707 123 45 67 to discuss.",
        2000,
        15,
      ]),
    /PROPOSAL_BLOCKED/,
  );

  const outsiderSees = await outsider.q(`select id from public.proposals where project_id = $1`, [projectId]);
  check("a competing developer cannot read other proposals", outsiderSees.length === 0, `saw ${outsiderSees.length}`);
  const clientSees = await client.q(`select id, bid_amount from public.proposals where project_id = $1`, [projectId]);
  check("the project owner sees the proposals", clientSees.length === 1);

  // ------------------------------------------------------ 5. chat + guard ----
  section("5. Chat — the anti-bypass guard");
  const clean = await dev.one(`select public.send_message($1, $2) as r`, [
    conversationId,
    "Hello! One question about the API: is the courier endpoint paginated?",
  ]);
  check("a normal message is delivered", clean?.r?.ok === true, JSON.stringify(clean?.r));

  const legit = [
    "We are on Python 3.12 and React 19 here.",
    "I need it in 10 дней, is that realistic?",
    "My rate for this is $500 for the whole milestone.",
    "Бюджет 1 000 000 тенге, это в рамках?",
    "PostgreSQL 16.13 with pgvector 0.8.1, release 2026-08-27.",
  ];
  for (const body of legit) {
    const res = await dev.one(`select public.send_message($1, $2) as r`, [conversationId, body]);
    check(`normal message delivered: "${body.slice(0, 40)}…"`, res?.r?.ok === true, JSON.stringify(res?.r));
  }

  const blockedSamples = [
    ["email address", "Write me at flow.dev@gmail.com and we can talk there."],
    ["telegram handle", "Мой телеграм @flowdev, пиши туда"],
    ["whatsapp", "Проще будет в whatsapp обсудить"],
    ["phone number", "Мой номер +7 707 123 45 67, звоните"],
    ["kaspi / card details", "Переведи на Kaspi Gold 4400 4302 1234 5678"],
    ["direct payment offer", "Давай напрямую, без комиссии платформы, дам скидку"],
    ["external payment link", "Оплати через paypal.me/flowdev"],
  ];
  let recordedViolations = 0;
  const guardActor = await new Actor("guard", outsiderId).connect();
  const guardConversationId = (
    await db.query(
      `insert into public.conversations (project_id, client_id, developer_id)
       values ($1, $2, $3) returning id`,
      [projectId, newClientId, outsiderId],
    )
  ).rows[0].id;

  for (const [label, body] of blockedSamples) {
    const before = await db.query(`select count(*)::int as n from public.messages where conversation_id = $1`, [guardConversationId]);
    let res;
    try {
      res = (await guardActor.one(`select public.send_message($1, $2) as r`, [guardConversationId, body])).r;
    } catch (error) {
      res = { error: String(error.message) };
    }
    const after = await db.query(`select count(*)::int as n from public.messages where conversation_id = $1`, [guardConversationId]);
    const stored = after.rows[0].n - before.rows[0].n;
    if (res?.blocked === true && stored === 0) {
      recordedViolations++;
      ok(`blocked and NOT stored — ${label} (${(res.reasons ?? []).join(", ")})`);
    } else if (res?.error) {
      // After the auto-block the RPC refuses outright, which is also correct.
      ok(`blocked before delivery — ${label} (${res.error.split("\n")[0]})`);
    } else {
      bad(`blocked and NOT stored — ${label}`, `result=${JSON.stringify(res)} stored=${stored}`);
    }
  }

  const violationRows = await db.query(`select count(*)::int as n from public.violations where user_id = $1`, [outsiderId]);
  check(
    "every blocked message is recorded as a violation",
    violationRows.rows[0].n >= recordedViolations && violationRows.rows[0].n >= 5,
    `recorded ${recordedViolations} client-side, ${violationRows.rows[0].n} in the database`,
  );

  const offender = (await db.query(`select violation_count, is_blocked from public.profiles where id = $1`, [outsiderId])).rows[0];
  check("violation_count increases", offender.violation_count >= 5, `got ${offender.violation_count}`);
  check("the user is blocked automatically after repeated violations", offender.is_blocked === true);

  const autoReport = await db.query(
    `select count(*)::int as n from public.reports where reported_user_id = $1 and is_automatic`, [outsiderId],
  );
  check("an automatic report is filed for the admins", autoReport.rows[0].n >= 1);

  await denied(
    "a blocked user can no longer send messages",
    () => guardActor.q(`select public.send_message($1, $2)`, [guardConversationId, "Just a normal message now."]),
    /USER_BLOCKED/,
  );

  await denied(
    "messages cannot be inserted directly, bypassing send_message()",
    () =>
      dev.q(`insert into public.messages (conversation_id, sender_id, body) values ($1, $2, 'direct insert attempt')`, [
        conversationId,
        newDevId,
      ]),
    /permission denied|row-level security|violates/i,
  );
  await denied(
    "a delivered message cannot be rewritten",
    () => dev.q(`update public.messages set body = 'rewritten' where conversation_id = $1`, [conversationId]),
    /permission denied|MESSAGE_IMMUTABLE/,
  );
  await allowed("a message can still be marked as read", () =>
    client.q(`update public.messages set read_at = now() where conversation_id = $1 and sender_id <> auth.uid()`, [
      conversationId,
    ]),
  );
  await denied(
    "even a privileged direct insert is stopped by the database trigger",
    () =>
      db.query(`insert into public.messages (conversation_id, sender_id, body) values ($1, $2, 'reach me on telegram @sneaky')`, [
        conversationId,
        newDevId,
      ]),
    /MESSAGE_BLOCKED/,
  );
  await denied(
    "an outsider cannot read a private conversation",
    async () => {
      const seen = await guardActor.q(`select id from public.messages where conversation_id = $1`, [
        conversationId,
      ]);
      if (seen.length > 0) throw new Error("outsider could read the messages");
      throw new Error("EXPECTED_EMPTY");
    },
    /EXPECTED_EMPTY/,
  );

  // The database guard is an independent implementation of the TypeScript one:
  // both must agree on the shared corpus in tests/fixtures/guard-cases.json.
  section("5b. The SQL guard agrees with the TypeScript guard");
  const corpus = JSON.parse(readFileSync(join(ROOT, "tests/fixtures/guard-cases.json"), "utf8"));
  let corpusFailures = 0;
  for (const text of corpus.allowed) {
    const reasons = (await db.query(`select public.detect_contact_info($1) as r`, [text])).rows[0].r ?? [];
    if (reasons.length) {
      corpusFailures++;
      bad(`SQL guard allows ordinary talk: "${text.slice(0, 46)}…"`, `blocked because of ${reasons.join(", ")}`);
    }
  }
  for (const [text, reason] of corpus.blocked) {
    const reasons = (await db.query(`select public.detect_contact_info($1) as r`, [text])).rows[0].r ?? [];
    if (!reasons.includes(reason)) {
      corpusFailures++;
      bad(`SQL guard blocks "${text.slice(0, 46)}…"`, `expected ${reason}, got [${reasons.join(", ")}]`);
    }
  }
  for (const text of corpus.obfuscated) {
    const reasons = (await db.query(`select public.detect_contact_info($1) as r`, [text])).rows[0].r ?? [];
    if (!reasons.length) {
      corpusFailures++;
      bad(`SQL guard sees through "${text.slice(0, 46)}…"`, "not detected");
    }
  }
  check(
    `SQL guard matches the shared corpus (${corpus.allowed.length} allowed, ${corpus.blocked.length} blocked, ${corpus.obfuscated.length} obfuscated)`,
    corpusFailures === 0,
    `${corpusFailures} disagreement(s)`,
  );

  // -------------------------------------------------- 6. accepting a bid ----
  section("6. Client accepts the proposal → workspace");
  const secondDevId = (await db.query(`select public.test_signup('second.dev@test.dev','developer','Second Developer') as id`)).rows[0].id;
  const secondDev = await new Actor("second-dev", secondDevId).connect();
  const secondProposalId = (
    await secondDev.one(`select public.submit_proposal($1, $2, $3, $4) as id`, [
      projectId,
      "I would approach this with materialised views for the aggregates so the dashboard stays fast as the data grows.",
      2900,
      28,
    ])
  ).id;

  await denied(
    "a developer cannot accept a proposal",
    () => dev.q(`select public.accept_proposal($1)`, [proposalId]),
    /FORBIDDEN/,
  );

  const workspaceId = (await allowed("client accepts the proposal", () =>
    client.one(`select public.accept_proposal($1) as id`, [proposalId]),
  ))?.id;
  check("a workspace was created", Boolean(workspaceId));

  const ws = (await db.query(`select * from public.workspaces where id = $1`, [workspaceId])).rows[0];
  check("workspace starts in the 'pending' status", ws.status === "pending", `got ${ws.status}`);
  check("project_amount equals the accepted bid", Number(ws.project_amount) === 3200, `got ${ws.project_amount}`);
  check("platform_fee_percentage is taken from app_settings", Number(ws.platform_fee_percentage) === 10, `got ${ws.platform_fee_percentage}`);
  check("platform_fee_amount is derived", Number(ws.platform_fee_amount) === 320, `got ${ws.platform_fee_amount}`);
  check("developer_amount is derived", Number(ws.developer_amount) === 2880, `got ${ws.developer_amount}`);
  check("payment_status starts as 'unpaid'", ws.payment_status === "unpaid", `got ${ws.payment_status}`);

  await denied(
    "the client cannot rewrite the agreed amount on the workspace",
    () => client.q(`update public.workspaces set project_amount = 1 where id = $1`, [workspaceId]),
    /permission denied|row-level security/i,
  );
  await denied(
    "the client cannot lower the platform commission on their deal",
    () => client.q(`update public.workspaces set platform_fee_percentage = 0 where id = $1`, [workspaceId]),
    /permission denied|row-level security/i,
  );
  await denied(
    "the payment status cannot be flipped by hand",
    () => client.q(`update public.workspaces set payment_status = 'released' where id = $1`, [workspaceId]),
    /permission denied|row-level security/i,
  );

  const losing = (await db.query(`select status from public.proposals where id = $1`, [secondProposalId])).rows[0];
  check("the other proposals are rejected", losing.status === "rejected", `got ${losing.status}`);

  const defaultMilestones = await db.query(`select count(*)::int as n, sum(amount)::numeric as total from public.milestones where workspace_id = $1`, [workspaceId]);
  check("a default milestone plan is created", defaultMilestones.rows[0].n === 3, `got ${defaultMilestones.rows[0].n}`);
  check("milestone amounts add up to the bid", Number(defaultMilestones.rows[0].total) === 3200, `got ${defaultMilestones.rows[0].total}`);

  await denied(
    "the project is no longer open for new proposals",
    () => secondDev.q(`select public.submit_proposal($1, $2, $3, $4)`, [projectId, "Trying to bid after the project was already awarded.", 1000, 10]),
    /PROJECT_NOT_OPEN/,
  );
  await denied(
    "an outsider cannot read the workspace",
    async () => {
      const rows = await secondDev.q(`select id from public.workspaces where id = $1`, [workspaceId]);
      if (rows.length) throw new Error("outsider read the workspace");
      throw new Error("EXPECTED_EMPTY");
    },
    /EXPECTED_EMPTY/,
  );

  // ------------------------------------------------------- 7. the workspace --
  section("7. Workspace — tasks, milestones and the status machine");
  await allowed("developer creates a task", () =>
    dev.q(
      `insert into public.tasks (workspace_id, title, description, status, assignee_id, created_by, position)
       values ($1, 'Aggregation queries per city', 'Materialised view refreshed every 15 minutes.', 'todo', $2, $2, 1)`,
      [workspaceId, newDevId],
    ),
  );
  await allowed("client creates a task too", () =>
    client.q(
      `insert into public.tasks (workspace_id, title, status, created_by, position)
       values ($1, 'Provide the staging API key', 'todo', $2, 2)`,
      [workspaceId, newClientId],
    ),
  );
  await denied(
    "an outsider cannot add tasks to the workspace",
    () =>
      secondDev.q(`insert into public.tasks (workspace_id, title, created_by) values ($1, 'Injected task', $2)`, [workspaceId, secondDevId]),
    /row-level security|violates/i,
  );

  await denied(
    "an invalid status transition is rejected (pending → completed)",
    () => client.q(`select public.update_workspace_status($1, 'completed')`, [workspaceId]),
    /INVALID_TRANSITION/,
  );
  await allowed("developer starts the work (pending → in_progress)", () =>
    dev.q(`select public.update_workspace_status($1, 'in_progress')`, [workspaceId]),
  );
  await denied(
    "the client cannot submit the work on the developer's behalf",
    () => client.q(`select public.update_workspace_status($1, 'submitted')`, [workspaceId]),
    /INVALID_TRANSITION/,
  );

  const firstMilestone = (await db.query(`select id from public.milestones where workspace_id = $1 order by position limit 1`, [workspaceId])).rows[0];
  await denied(
    "the developer cannot approve their own milestone",
    () => dev.q(`select public.set_milestone_status($1, 'approved')`, [firstMilestone.id]),
    /CLIENT_ONLY/,
  );
  await denied(
    "a milestone status cannot be changed with a direct update",
    () => dev.q(`update public.milestones set status = 'approved' where id = $1`, [firstMilestone.id]),
    /permission denied|row-level security/i,
  );
  await allowed("developer submits a milestone", () => dev.q(`select public.set_milestone_status($1, 'submitted')`, [firstMilestone.id]));
  await allowed("client approves the milestone", () => client.q(`select public.set_milestone_status($1, 'approved')`, [firstMilestone.id]));

  await allowed("developer submits the work (in_progress → submitted)", () =>
    dev.q(`select public.update_workspace_status($1, 'submitted')`, [workspaceId]),
  );
  await allowed("client requests a revision (submitted → revision)", () =>
    client.q(`select public.update_workspace_status($1, 'revision')`, [workspaceId]),
  );
  await allowed("developer resubmits (revision → submitted)", () =>
    dev.q(`select public.update_workspace_status($1, 'submitted')`, [workspaceId]),
  );

  await denied(
    "a review cannot be left before the project is completed",
    () => client.q(`select public.leave_review($1, 5, 'Too early')`, [workspaceId]),
    /PROJECT_NOT_COMPLETED/,
  );
  await denied(
    "the developer cannot mark the project completed",
    () => dev.q(`select public.update_workspace_status($1, 'completed')`, [workspaceId]),
    /INVALID_TRANSITION/,
  );
  await allowed("client completes the project (submitted → completed)", () =>
    client.q(`select public.update_workspace_status($1, 'completed')`, [workspaceId]),
  );

  const finished = (await db.query(`select w.status, w.payment_status, w.completed_at, p.status as project_status
                                      from public.workspaces w join public.projects p on p.id = w.project_id
                                     where w.id = $1`, [workspaceId])).rows[0];
  check("workspace is completed", finished.status === "completed");
  check("the project mirrors the workspace status", finished.project_status === "completed", `got ${finished.project_status}`);
  check("completed_at is stamped", Boolean(finished.completed_at));
  check("payment_status moves to 'pending' (no real payment in the MVP)", finished.payment_status === "pending", `got ${finished.payment_status}`);

  const devProfile = (await db.query(`select completed_projects, total_earned from public.profiles where id = $1`, [newDevId])).rows[0];
  check("developer's completed project counter increased", devProfile.completed_projects === 1, `got ${devProfile.completed_projects}`);
  check("developer's earnings use the net amount (bid minus commission)", Number(devProfile.total_earned) === 2880, `got ${devProfile.total_earned}`);

  // ----------------------------------------------------------- 8. reviews ---
  section("8. Reviews");
  await allowed("client reviews the developer", () =>
    client.q(`select public.leave_review($1, 5, 'Delivered on time and explained every trade-off.')`, [workspaceId]),
  );
  await allowed("developer reviews the client", () =>
    dev.q(`select public.leave_review($1, 4, 'Clear requirements, quick answers.')`, [workspaceId]),
  );
  const rated = (await db.query(`select rating, reviews_count from public.profiles where id = $1`, [newDevId])).rows[0];
  check("the developer's rating is recomputed", Number(rated.rating) === 5 && rated.reviews_count === 1, JSON.stringify(rated));

  await denied(
    "an outsider cannot review a project they were not part of",
    () => secondDev.q(`select public.leave_review($1, 1, 'Not my project')`, [workspaceId]),
    /FORBIDDEN/,
  );

  // ------------------------------------------------------------- 9. admin ---
  section("9. Admin");
  const stats = (await admin.one(`select public.admin_stats() as s`)).s;
  check("admin_stats returns the platform figures", typeof stats?.users_total === "number" && stats.users_total > 10, JSON.stringify(stats));
  await denied("a normal user cannot read admin stats", () => client.q(`select public.admin_stats()`), /ADMIN_ONLY/);

  const reportRow = (await admin.q(`select id from public.reports where status = 'open' limit 1`))[0];
  check("admin can list open reports", Boolean(reportRow));
  await denied("a normal user cannot list other people's reports", async () => {
    const rows = await dev.q(`select id from public.reports`);
    if (rows.length) throw new Error("developer saw reports");
    throw new Error("EXPECTED_EMPTY");
  }, /EXPECTED_EMPTY/);

  await allowed("admin resolves a report", () =>
    admin.q(`select public.admin_resolve_report($1, 'resolved', 'Warned the user, first offence.')`, [reportRow.id]),
  );
  await allowed("admin blocks a user", () => admin.q(`select public.admin_block_user($1, 'Repeated commission bypass attempts.')`, [secondDevId]));
  const blockedUser = (await db.query(`select is_blocked, blocked_reason from public.profiles where id = $1`, [secondDevId])).rows[0];
  check("the user is blocked", blockedUser.is_blocked === true);

  await denied(
    "a blocked developer cannot submit proposals",
    () => secondDev.q(`select public.submit_proposal($1, $2, $3, $4)`, [
      "40000000-0000-4000-8000-000000000001",
      "Trying to bid while the account is blocked by an administrator.",
      1000, 10,
    ]),
    /USER_BLOCKED/,
  );
  await allowed("admin unblocks the user and clears the violations", () =>
    admin.q(`select public.admin_unblock_user($1, true)`, [secondDevId]),
  );
  const restored = (await db.query(`select is_blocked, violation_count from public.profiles where id = $1`, [secondDevId])).rows[0];
  check("the user is restored", restored.is_blocked === false && restored.violation_count === 0, JSON.stringify(restored));
  await denied("an ordinary user cannot block anybody", () => dev.q(`select public.admin_block_user($1, 'nope')`, [newClientId]), /ADMIN_ONLY/);

  // -------------------------------------------------------- 10. public read --
  section("10. Public (anonymous) surface");
  const anon = new pg.Client({ connectionString: `${API_URL_BASE}/${TEST_DB}` });
  await anon.connect();
  await anon.query("set role anon");
  const publicStats = (await anon.query(`select public.platform_stats() as s`)).rows[0].s;
  check("anonymous visitors can read platform statistics", typeof publicStats.projects_open === "number", JSON.stringify(publicStats));
  const publicProjects = (await anon.query(`select * from public.featured_projects(6)`)).rows;
  check("anonymous visitors can read featured projects", publicProjects.length > 0, `got ${publicProjects.length}`);
  const publicDevs = (await anon.query(`select * from public.featured_developers(4)`)).rows;
  check("anonymous visitors can read featured developers", publicDevs.length > 0, `got ${publicDevs.length}`);
  let leaked = true;
  try {
    const rows = await anon.query(`select email from public.profiles limit 1`);
    leaked = rows.rows.length > 0;
  } catch {
    leaked = false;
  }
  check("anonymous visitors cannot read the profiles table directly", leaked === false);
  await anon.end();

  // ------------------------------------------------------------------ done ---
  for (const actor of [client, dev, outsider, admin, guardActor, secondDev]) await actor.end();
  await db.query(`drop function if exists public.test_signup(text, text, text)`);
  await db.end();

  console.log(`\n\x1b[1mResult:\x1b[0m ${passed} passed, ${failed} failed`);
  if (failed) {
    console.log("\nFailures:");
    for (const f of failures) console.log(`  - ${f}`);
    process.exit(1);
  }
}

main().catch((error) => {
  console.error("\nFATAL:", error);
  process.exit(1);
});
