// Wait for a pull request's current head to finish CI and get its previews,
// then report: every check, each browser test that passed only on a retry, the
// preview URLs built from that head, and whether the PR merges cleanly with
// main. Exits 1 if a check fails, the `PR gate` status is missing, the head
// moves during the wait, it conflicts, or it can't tell. A `PR gate` that only
// waits for a passed review doesn't count as failed. Read-only. The logic is
// src/lib/pr-gate/pr-status.ts.
// Usage: npm run pr-status -- <pr-number>
import { join } from "node:path";
import { prStatus } from "@/lib/pr-gate/pr-status";
import { realClock } from "@/lib/pr-gate/waits";
import { localGit } from "./pr-gate-git";
import { ghGitHub } from "./pr-gate-github";

const args = process.argv.slice(2);
if (args.length !== 1 || !/^[0-9]+$/.test(args[0] ?? "")) {
  console.error("Usage: npm run pr-status -- <pr-number>");
  process.exit(2);
}

prStatus(Number(args[0]), {
  github: ghGitHub,
  git: localGit(process.cwd(), join(__dirname, "fetch.sh")),
  clock: realClock,
  out: (line) => console.log(line),
  err: (line) => console.error(line),
}).then(
  (code) => process.exit(code),
  (error: unknown) => {
    // gh printed its own error, and this adds which command it was; a quiet
    // read (pr-gate-github.ts) puts gh's error on this first line instead.
    const message = error instanceof Error ? error.message : String(error);
    console.error(message.split("\n")[0]);
    process.exit(1);
  }
);
