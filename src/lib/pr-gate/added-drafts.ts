// The draft copy a PR would put on main. Shipping some is allowed, so this
// refuses nothing: mark-ready names it, since marks left on wording a Jester
// then approves take a PR of their own to remove (#430).
import type { Git } from "./git";

export type AddedDrafts = { file: string; count: number };

/**
 * Each content file the PR leaves with more draft marks than it had where the
 * PR left main, so what main gained or lost since doesn't count.
 */
export function addedDrafts(
  git: Pick<Git, "fileAt" | "leftMainAt">,
  head: string,
  files: readonly string[]
): AddedDrafts[] {
  const before = git.leftMainAt(head);
  const marks = (commit: string, file: string) =>
    (git.fileAt(commit, file) ?? "")
      .split("\n")
      .filter((line) => !/^\s*(?:\/\/|\/?\*)/.test(line))
      .join("\n")
      .match(/\bdraft: true\b/g)?.length ?? 0;
  return files
    .filter((file) => file.startsWith("src/content/"))
    .map((file) => ({
      file,
      count: marks(head, file) - marks(before, file),
    }))
    .filter(({ count }) => count > 0);
}

/** The line mark-ready says of them. */
export function draftsLine(added: readonly AddedDrafts[]): string {
  const total = added.reduce((sum, { count }) => sum + count, 0);
  const where = added.map(({ file, count }) => `${count} in ${file}`);
  return `Merging adds ${total} ${total === 1 ? "piece" : "pieces"} of draft copy (${where.join(", ")}). Once a Jester approves them, take their marks off before the merge.`;
}
