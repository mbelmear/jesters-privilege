// Tags the merge commit with package.json's version and publishes its GitHub
// Release (#338). Deploy's Release job runs it after every push to main; the
// logic is src/lib/release.ts, and scripts/release-github.ts wires in gh.
// Usage: GH_TOKEN=<token> tsx scripts/release.ts <commit-sha>
import { release } from "@/lib/release";
import { version } from "../package.json";
import { ghReleases } from "./release-github";

const commit = process.argv[2] ?? "";
if (!/^[0-9a-f]{40}$/.test(commit)) {
  console.error("Usage: tsx scripts/release.ts <commit-sha>");
  process.exit(2);
}
process.exitCode = release(version, commit, ghReleases, (line) =>
  console.log(line)
);
