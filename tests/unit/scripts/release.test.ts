import { execFileSync } from "node:child_process";
import { release } from "@/lib/release";
import { ghReleases } from "../../../scripts/release-github";
import { fakeGh, madeUp, recorded, type GhAnswer } from "../../fake-gh";
import { ghFailed } from "../../gh-failed";

// No test here can reach GitHub (tests/fake-gh.ts). Recorded answers are from
// gh 2.103.3.
jest.mock("node:child_process", () => ({ execFileSync: jest.fn() }));

const MERGED = "dd963b641fa9ce27d4aed1b6206b9604b1e9f5c9";
const EARLIER = "549ff83607b19c30dd01737e78a902df1472c1cc";

/** matching-refs/tags/<tag>'s answer, as gh printed v1.0.0's on 2026-12-14. */
const tagRef = (tag: string, sha: string, type = "commit") =>
  `[{"ref":"refs/tags/${tag}","node_id":"REF_kwDOVZ_PPbByZWZzL3RhZ3MvdjEuMC4w","url":"https://api.github.com/repos/mbelmear/jesters-privilege/git/refs/tags/${tag}","object":{"sha":"${sha}","type":"${type}","url":"https://api.github.com/repos/mbelmear/jesters-privilege/git/commits/${sha}"}}]`;

let tags: Record<string, GhAnswer>;
let prs: Record<string, GhAnswer>;
let created: Error | undefined;

function answer(args: readonly string[]): GhAnswer {
  const call = args.join(" ");
  const ref = /git\/matching-refs\/tags\/(\S+)/.exec(call);
  // Recorded 2026-12-14: an unknown tag matches none.
  if (ref) return tags[ref[1] ?? ""] ?? recorded("2026-12-14", "[]");
  const pulls = /commits\/([0-9a-f]+)\/pulls/.exec(call);
  if (pulls) return prs[pulls[1] ?? ""] ?? recorded("2026-12-14", "[]");
  const tagObject = /git\/tags\/([0-9a-f]+)/.exec(call);
  // Made up, in the shape of GitHub's tag object, which points at a commit.
  if (tagObject)
    return madeUp(`{"object":{"sha":"${EARLIER}","type":"commit"}}`);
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
  // Recorded 2026-12-14: #341 merged as dd963b6.
  prs = {
    [MERGED]: recorded(
      "2026-12-14",
      `[{"merge_commit_sha":"${MERGED}","merged_at":"2026-12-14T00:21:48Z","number":341}]`
    ),
    [EARLIER]: madeUp(`[{"number":284}]`),
  };
  created = undefined;
  out = [];
  calls = fakeGh(execFileSync, answer);
});

const run = () =>
  release("1.1.0", MERGED, ghReleases, (line) => out.push(line));

describe("release", () => {
  it("tags the merge commit with the version and releases it, with generated notes", () => {
    expect(run()).toBe(0);
    expect(calls.map((c) => c.command).at(-1)).toBe(
      `release create v1.1.0 --target ${MERGED} --title v1.1.0 --generate-notes`
    );
    expect(out).toEqual([`Released v1.1.0 at ${MERGED} (#341).`]);
  });

  it("passes a rerun that finds its own tag, creating nothing", () => {
    tags["v1.1.0"] = recorded("2026-12-14", tagRef("v1.1.0", MERGED));

    expect(run()).toBe(0);
    expect(calls.some((c) => c.command.startsWith("release create"))).toBe(
      false
    );
    expect(out).toEqual([`v1.1.0 is already released at ${MERGED} (#341).`]);
  });

  it("fails naming both PRs when another merge took the version", () => {
    tags["v1.1.0"] = recorded("2026-12-14", tagRef("v1.1.0", EARLIER));

    expect(run()).toBe(1);
    expect(calls.some((c) => c.command.startsWith("release create"))).toBe(
      false
    );
    expect(out).toEqual([
      `::error::v1.1.0 is already the tag of ${EARLIER} (#284), so #341 (${MERGED}) shares its version and goes untagged. Bump the version in a new PR (docs/deploy.md, Versions).`,
    ]);
  });

  it("reads an annotated tag as the commit it points at", () => {
    tags["v1.1.0"] = madeUp(tagRef("v1.1.0", "abc123", "tag"));

    expect(run()).toBe(1);
    expect(out[0]).toContain(`already the tag of ${EARLIER} (#284)`);
  });

  it("says when GitHub links no PR to a commit", () => {
    prs = {};

    expect(run()).toBe(0);
    expect(out).toEqual([`Released v1.1.0 at ${MERGED} (no PR).`]);
  });

  it("fails loudly when the release can't be made", () => {
    created = ghFailed({
      command: "gh release create v1.1.0",
      status: 1,
      // Made up, in the shape gh prints a refused API call.
      stderr: "HTTP 403: Resource not accessible by integration",
    });

    expect(run()).toBe(1);
    expect(out).toEqual([
      "::error::Couldn't release v1.1.0 at dd963b6: Command failed: gh release create v1.1.0",
    ]);
  });
});
