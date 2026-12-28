import { execFileSync } from "node:child_process";
import { release } from "@/lib/release";
import { ghReleases } from "../../../scripts/release-github";
import { fakeGh, madeUp, recorded, type GhAnswer } from "../../fake-gh";
import { ghFailed } from "../../gh-failed";

// No test here can reach GitHub (tests/fake-gh.ts). Recorded answers are from
// gh 2.103.3 on 2026-12-14, through the same --jq the code passes.
jest.mock("node:child_process", () => ({ execFileSync: jest.fn() }));

// #341's merge commit, and v1.0.0's (#285).
const MERGED = "dd963b641fa9ce27d4aed1b6206b9604b1e9f5c9";
const EARLIER = "549ff83607b19c30dd01737e78a902df1472c1cc";
// The repo's first commit, which no PR merged.
const ROOT = "896f72d8cc0801a7b27e006b62ab7415ce88f714";

let tags: Record<string, GhAnswer>;
let created: Error | undefined;

/** The call prsOf makes for a commit, as gh was asked it. */
const pullsOf = (sha: string) =>
  `api repos/{owner}/{repo}/commits/${sha}/pulls --jq=.[].number`;

const PULLS: Record<string, GhAnswer> = {
  [MERGED]: recorded("2026-12-14", pullsOf(MERGED), "341\n"),
  [EARLIER]: recorded("2026-12-14", pullsOf(EARLIER), "285\n"),
  [ROOT]: recorded("2026-12-14", pullsOf(ROOT), ""),
};

function answer(args: readonly string[]): GhAnswer {
  const call = args.join(" ");
  const ref = /git\/matching-refs\/tags\/(\S+)/.exec(call);
  // Made up: what v9.9.9, a tag the repo hasn't, printed (recorded
  // 2026-12-14), for any tag a test leaves unset.
  if (ref) return tags[ref[1] ?? ""] ?? madeUp("");
  const pulls = /commits\/([0-9a-f]+)\/pulls/.exec(call);
  if (pulls) {
    const found = PULLS[pulls[1] ?? ""];
    if (found) return found;
  }
  // Made up, in the shape --jq=.object.sha gives: the commit a tag object
  // names.
  if (/git\/tags\/[0-9a-f]+ /.test(call)) return madeUp(`${EARLIER}\n`);
  if (call.startsWith("release create")) {
    if (created) throw created;
    // Made up: gh prints the release's URL, which the script doesn't read.
    return madeUp("https://github.com/o/r/releases/tag/v1.1.0\n");
  }
  throw new Error(`unexpected gh ${call}`);
}

let out: string[];
let calls: ReturnType<typeof fakeGh>;
beforeEach(() => {
  tags = {};
  created = undefined;
  out = [];
  calls = fakeGh(execFileSync, answer);
});

const run = (commit = MERGED) =>
  release("1.1.0", commit, ghReleases, (line) => out.push(line));

const createdAny = () =>
  calls.some((c) => c.command.startsWith("release create"));

describe("release", () => {
  it("tags the merge commit with the version and releases it, with generated notes", () => {
    expect(run()).toBe(0);
    expect(calls.map((c) => c.command).at(-1)).toBe(
      `release create v1.1.0 --target ${MERGED} --title v1.1.0 --generate-notes`
    );
    expect(out).toEqual([`Released v1.1.0 at ${MERGED} (#341).`]);
  });

  it("passes a rerun that finds its own tag, creating nothing", () => {
    // Made up, in the shape v1.0.0's recorded answer has: "commit <sha>".
    tags["v1.1.0"] = madeUp(`commit ${MERGED}\n`);

    expect(run()).toBe(0);
    expect(createdAny()).toBe(false);
    expect(out).toEqual([`v1.1.0 is already released at ${MERGED} (#341).`]);
  });

  it("fails naming both PRs when another merge took the version", () => {
    // Made up, as above, naming v1.0.0's commit.
    tags["v1.1.0"] = madeUp(`commit ${EARLIER}\n`);

    expect(run()).toBe(1);
    expect(createdAny()).toBe(false);
    expect(out).toEqual([
      `::error::v1.1.0 is already the tag of ${EARLIER} (#285), so #341 (${MERGED}) shares its version and goes untagged. Bump the version in a new PR (docs/deploy.md, Versions).`,
    ]);
  });

  // Pins the "<type> <sha>" shape the made-up answers above copy.
  it("reads v1.0.0, a lightweight tag, as its commit", () => {
    tags["v1.0.0"] = recorded(
      "2026-12-14",
      'api repos/{owner}/{repo}/git/matching-refs/tags/v1.0.0 --jq=.[] | select(.ref == "refs/tags/v1.0.0") | .object.type + " " + .object.sha',
      `commit ${EARLIER}\n`
    );

    expect(ghReleases.taggedCommit("v1.0.0")).toBe(EARLIER);
  });

  it("reads an annotated tag as the commit it points at", () => {
    // Made up: an annotated tag's ref names a tag object, not a commit.
    tags["v1.1.0"] = madeUp("tag 0123456789abcdef0123456789abcdef01234567\n");

    expect(run()).toBe(1);
    expect(out[0]).toContain(`already the tag of ${EARLIER} (#285)`);
  });

  it("fails loudly on a tag whose ref names no SHA", () => {
    // Made up: a shape --jq never gave, in case GitHub's answer changes.
    tags["v1.1.0"] = madeUp("commit\n");

    expect(run()).toBe(1);
    expect(createdAny()).toBe(false);
    expect(out).toEqual([
      `::error::Couldn't release v1.1.0 at dd963b6: gh named v1.1.0's ref as "commit", with no SHA`,
    ]);
  });

  it("says when GitHub links no PR to a commit", () => {
    expect(run(ROOT)).toBe(0);
    expect(out).toEqual([`Released v1.1.0 at ${ROOT} (no PR).`]);
  });

  it("fails loudly when the release can't be made, saying what GitHub said", () => {
    created = ghFailed({
      command: "gh release create v1.1.0",
      status: 1,
      // Made up, in the shape gh prints a refused API call.
      stderr: "HTTP 403: Resource not accessible by integration",
    });

    expect(run()).toBe(1);
    expect(out).toEqual([
      "::error::Couldn't release v1.1.0 at dd963b6: Command failed: gh release create v1.1.0 HTTP 403: Resource not accessible by integration",
    ]);
  });
});
