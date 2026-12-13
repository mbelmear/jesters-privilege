// Print the `npm run review-passed` command for a pull request, with the head
// checked out here once GitHub shows it, for the agent to hand over instead of
// typing the SHA (docs/merging.md, Recording a passed review). The logic is
// src/lib/pr-gate/review-command.ts.
// Usage: npm run review-command -- <pr-number>
import { join } from "node:path";
import { reviewCommand } from "@/lib/pr-gate/review-command";
import { realClock } from "@/lib/pr-gate/waits";
import { localGit } from "./pr-gate-git";
import { ghGitHub, sayUnlessGh } from "./pr-gate-github";

const args = process.argv.slice(2);
if (args.length !== 1 || !/^[0-9]+$/.test(args[0] ?? "")) {
  console.error("Usage: npm run review-command -- <pr-number>");
  process.exit(2);
}

reviewCommand(Number(args[0]), {
  github: ghGitHub,
  git: localGit(process.cwd(), join(__dirname, "fetch.sh")),
  clock: realClock,
  out: (line) => console.log(line),
  err: (line) => console.error(line),
}).then(
  (code) => process.exit(code),
  (error: unknown) => {
    // A failed read of the PR: gh has said its own error (pullRequest in
    // pr-gate-github.ts reads through gh); any other error is said by its
    // first line.
    sayUnlessGh(error, (line) => console.error(line));
    process.exit(1);
  }
);
