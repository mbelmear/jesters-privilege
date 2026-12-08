// Fails when a package this branch updates still has a vulnerable copy in
// package-lock.json, naming each one. An advisory on a package the branch
// leaves alone doesn't fail it. The logic is src/lib/vulnerable-copies.ts.
// Usage: npm run vulnerable-copies -- [base-ref] (default: where HEAD left origin/main)
import { execFileSync, spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { updatedPackages, vulnerableCopies } from "@/lib/vulnerable-copies";

const git = (...args: string[]) =>
  execFileSync("git", args, { encoding: "utf8", maxBuffer: 1 << 26 });

// npm audit exits 1 both when it finds a vulnerability and when it fails, so
// its output says which.
function npmAudit(): string {
  const { error, stdout } = spawnSync(
    "npm",
    ["audit", "--json", "--package-lock-only"],
    {
      encoding: "utf8",
      maxBuffer: 1 << 26,
      stdio: ["ignore", "pipe", "inherit"],
    }
  );
  if (error) throw error;
  return stdout;
}

const base = process.argv[2] ?? git("merge-base", "HEAD", "origin/main").trim();
const head = readFileSync("package-lock.json", "utf8");
const updated = updatedPackages(git("show", `${base}:package-lock.json`), head);

if (updated.length === 0) {
  console.log(`No package has a new version since ${base}.`);
} else {
  const left = vulnerableCopies(updated, head, npmAudit());
  for (const { name, version, path, advisories } of left) {
    console.log(
      `::error::This branch updates ${name} but leaves ${name} ${version} at ${path}, which npm audit finds vulnerable: ${advisories.join(", ")}. docs/testing.md (Dependency advisories) says how to fix it.`
    );
  }
  console.log(
    `Packages with a new version since ${base}: ${updated.join(", ")}. Vulnerable copies of them: ${left.length}.`
  );
  if (left.length > 0) process.exitCode = 1;
}
