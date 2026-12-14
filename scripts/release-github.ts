// The release step's GitHub (src/lib/release.ts), through gh. Each read asks
// gh's --jq for the one value it needs, so nothing here parses JSON.
import type { Releases } from "@/lib/release";
import { ghQuiet } from "./failed-run";

const REPO = "repos/{owner}/{repo}";

/** gh's output as lines, blank ones dropped. */
const lines = (...args: string[]) =>
  ghQuiet(...args)
    .split("\n")
    .filter(Boolean);

export const ghReleases: Releases = {
  taggedCommit(tag) {
    // matching-refs answers [] for no such tag, where git/ref/... is a 404;
    // it matches by prefix, so the ref is checked whole. "<type> <sha>".
    const [found] = lines(
      "api",
      `${REPO}/git/matching-refs/tags/${tag}`,
      `--jq=.[] | select(.ref == "refs/tags/${tag}") | .object.type + " " + .object.sha`
    );
    if (found === undefined) return undefined;
    const [type, sha] = found.split(" ");
    if (!sha)
      throw new Error(`gh named ${tag}'s ref as "${found}", with no SHA`);
    if (type === "commit") return sha;
    // An annotated tag points at a tag object, which points at the commit.
    const [commit] = lines(
      "api",
      `${REPO}/git/tags/${sha}`,
      "--jq=.object.sha"
    );
    if (commit === undefined) {
      throw new Error(`gh api ${REPO}/git/tags/${sha} named no commit`);
    }
    return commit;
  },
  prsOf(commit) {
    return lines(
      "api",
      `${REPO}/commits/${commit}/pulls`,
      "--jq=.[].number"
    ).map(Number);
  },
  create(tag, commit) {
    ghQuiet(
      "release",
      "create",
      tag,
      "--target",
      commit,
      "--title",
      tag,
      "--generate-notes"
    );
  },
};
