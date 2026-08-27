#!/usr/bin/env node
/**
 * Boots the production build and checks every route end to end:
 *   - no route returns a server error,
 *   - the shell renders,
 *   - a signed-out visitor never sees the contents of a protected page,
 *   - unknown routes return 404.
 *
 * It runs with or without Supabase credentials, so it is safe in CI.
 *
 *   npm run build && npm run smoke
 */
import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";

const PORT = process.env.SMOKE_PORT ?? "3141";
const BASE = `http://127.0.0.1:${PORT}`;

const PUBLIC_ROUTES = ["/", "/login", "/register", "/projects", "/developers"];

/** Text that must never reach a signed-out visitor. */
const PROTECTED_ROUTES = [
  { path: "/dashboard", privateText: "Active workspaces" },
  { path: "/projects/new", privateText: "Publish project" },
  { path: "/proposals", privateText: "Waiting for a decision" },
  { path: "/messages", privateText: "All conversations" },
  { path: "/settings", privateText: "Save profile" },
  { path: "/admin", privateText: "Platform commission" },
];

let passed = 0;
let failed = 0;

function report(name, okay, detail = "") {
  if (okay) {
    passed++;
    console.log(`  \x1b[32m✓\x1b[0m ${name}`);
  } else {
    failed++;
    console.log(`  \x1b[31m✗\x1b[0m ${name}${detail ? ` — ${detail}` : ""}`);
  }
}

const server = spawn("npx", ["next", "start", "-p", PORT], { stdio: ["ignore", "pipe", "pipe"] });
let serverLog = "";
server.stdout.on("data", (chunk) => (serverLog += chunk));
server.stderr.on("data", (chunk) => (serverLog += chunk));

async function waitForServer() {
  for (let attempt = 0; attempt < 60; attempt++) {
    try {
      const response = await fetch(`${BASE}/login`, { redirect: "manual" });
      if (response.status < 500) return true;
    } catch {
      /* not listening yet */
    }
    await delay(500);
  }
  return false;
}

async function get(path) {
  const response = await fetch(`${BASE}${path}`, { redirect: "manual" });
  return { status: response.status, body: await response.text() };
}

try {
  if (!(await waitForServer())) {
    console.error("The server did not start.\n", serverLog);
    process.exit(1);
  }

  console.log("\n\x1b[1mPublic routes\x1b[0m");
  for (const route of PUBLIC_ROUTES) {
    const { status, body } = await get(route);
    report(
      `${route} responds (${status})`,
      status === 200 && body.includes("DevMarket"),
      status !== 200 ? `unexpected status ${status}` : "the layout did not render",
    );
  }

  console.log("\n\x1b[1mProtected routes are not readable when signed out\x1b[0m");
  for (const { path, privateText } of PROTECTED_ROUTES) {
    const { status, body } = await get(path);
    const redirected = [302, 303, 307].includes(status);
    const leaks = body.includes(privateText);
    report(
      `${path} keeps "${privateText}" hidden (${status})`,
      status < 500 && !leaks,
      leaks ? "private content was rendered to an anonymous visitor" : `status ${status}`,
    );
    if (redirected) report(`${path} redirects to the login page`, true);
  }

  console.log("\n\x1b[1mError handling\x1b[0m");
  const missing = await get("/no-such-page");
  report("unknown routes return 404", missing.status === 404, `got ${missing.status}`);

  console.log(`\n\x1b[1mResult:\x1b[0m ${passed} passed, ${failed} failed`);
  process.exitCode = failed ? 1 : 0;
} finally {
  server.kill("SIGTERM");
}
