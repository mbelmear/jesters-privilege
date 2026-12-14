// The release step's GitHub (src/lib/release.ts), through gh.
import type { Releases } from "@/lib/release";
import { ghQuiet } from "./failed-run";

const REPO = "repos/{owner}/{repo}";

/** `value[key]`, or undefined when `value` isn't an object holding it. */
const field = (value: unknown, key: string): unknown =>
  typeof value === "object" && value !== null
    ? Object.entries(value).find(([name]) => name === key)?.[1]
    : undefined;

/** The JSON list gh printed, or a loud error naming the call. */
function listFrom(path: string): unknown[] {
  const value: unknown = JSON.parse(ghQuiet("api", path));
  if (!Array.isArray(value)) throw new Error(`gh api ${path} gave no list`);
  return value;
}

/** The commit SHA a git object names, or a loud error naming the call. */
function shaOf(object: unknown, path: string): string {
  const sha = field(object, "sha");
  if (typeof sha !== "string") throw new Error(`gh api ${path} gave no SHA`);
  return sha;
}

export const ghReleases: Releases = {
  taggedCommit(tag) {
    // matching-refs answers [] for no such tag, where git/ref/... is a 404;
    // a prefix match, so the ref is checked whole.
    const path = `${REPO}/git/matching-refs/tags/${tag}`;
    const found = listFrom(path).find(
      (ref) => field(ref, "ref") === `refs/tags/${tag}`
    );
    if (found === undefined) return undefined;
    const object = field(found, "object");
    if (field(object, "type") === "commit") return shaOf(object, path);
    // An annotated tag points at a tag object, which points at the commit.
    const tagPath = `${REPO}/git/tags/${shaOf(object, path)}`;
    const tagObject: unknown = JSON.parse(ghQuiet("api", tagPath));
    return shaOf(field(tagObject, "object"), tagPath);
  },
  prsOf(commit) {
    return listFrom(`${REPO}/commits/${commit}/pulls`)
      .map((pull) => field(pull, "number"))
      .filter((number) => typeof number === "number");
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
