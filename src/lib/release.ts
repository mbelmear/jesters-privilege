// After a merge to main, Deploy tags the merge commit v<version> from
// package.json and publishes its GitHub Release, whose notes GitHub writes
// from the PRs merged since the last one (#338; ADR 0005; docs/deploy.md,
// Versions). Every PR bumps the version (the PR gate refuses one that
// doesn't), so a tag already on another commit means two merges shared a
// version: that fails loudly, naming both PRs. GitHub is injected
// (scripts/release-github.ts wires in gh).
import { errorMessage } from "./download";
import { oneLine } from "./one-line";

export interface Releases {
  /** The commit `tag` points at, or undefined when there's no such tag. */
  taggedCommit(tag: string): string | undefined;
  /** The PRs GitHub links to `commit`, as for a PR merged as it. */
  prsOf(commit: string): number[];
  /** Tags `commit` as `tag` and publishes its release, notes generated. */
  create(tag: string, commit: string): void;
}

/** "#341", or "no PR" when GitHub links none. */
const named = (prs: readonly number[]) =>
  prs.length ? prs.map((pr) => `#${pr}`).join(", ") : "no PR";

/** Returns the exit code, having said what it did on `out`. */
export function release(
  version: string,
  commit: string,
  releases: Releases,
  out: (line: string) => void
): number {
  const tag = `v${version}`;
  try {
    const tagged = releases.taggedCommit(tag);
    const ours = named(releases.prsOf(commit));
    if (tagged === commit) {
      // A rerun of the job: the release is already made.
      out(`${tag} is already released at ${commit} (${ours}).`);
      return 0;
    }
    if (tagged !== undefined) {
      out(
        `::error::${tag} is already the tag of ${tagged} (${named(releases.prsOf(tagged))}), so ${ours} (${commit}) shares its version and goes untagged. Bump the version in a new PR (docs/deploy.md, Versions).`
      );
      return 1;
    }
    releases.create(tag, commit);
    out(`Released ${tag} at ${commit} (${ours}).`);
    return 0;
  } catch (error: unknown) {
    // Whole, since the first line is only gh's command, and what GitHub said
    // comes after it; on one line, as an `::error::` ends at the first break.
    const said = oneLine(errorMessage(error));
    out(`::error::Couldn't release ${tag} at ${commit.slice(0, 7)}: ${said}`);
    return 1;
  }
}
