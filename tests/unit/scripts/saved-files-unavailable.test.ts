/**
 * @jest-environment node
 */
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { FeedSnapshot, SnapshotStore } from "@/lib/episode-feed";
import { createEpisodeFeed } from "@/lib/episode-feed";
import { liveSource } from "@/lib/feed-source";
import { transcriptsBranch } from "@/lib/transcripts-branch";
import { madeUpResponse } from "../../fake-fetch";
import { startMaxedOutGitHub } from "../../maxed-out-github";
import { srcDir } from "../../paths";

// Deploy #1561 (2026-12-27, #412): GitHub answered `503 Backend.max_conn
// reached` for saved files, and the site was published without them. The
// build's snapshot and the feed check run here as their scripts do, on the live
// source, against a GitHub that answers so.

let github: Awaited<ReturnType<typeof startMaxedOutGitHub>>;
let folder: string;
const written: FeedSnapshot[] = [];

beforeAll(async () => {
  github = await startMaxedOutGitHub();
  folder = mkdtempSync(join(tmpdir(), "saved-files-unavailable-"));
});
afterAll(async () => {
  rmSync(folder, { recursive: true });
  await github.stop();
});

beforeEach(() => {
  jest.resetModules();
  written.length = 0;
  // Made up: the fixture's feed at the live address, and no app's lookup.
  const feedText = readFileSync(join(srcDir, "content/feed-fixture.xml"));
  const url = "https://www.spreaker.com/show/1/episodes/feed";
  const source = liveSource(
    {
      url,
      savedFile: transcriptsBranch({ repo: github.url, log: () => {} }),
      spotifyKey: () => ({ kind: "incomplete", reason: "no key" }),
      openLibrary: () => Promise.reject(new Error("fetch not expected")),
    },
    async (address) =>
      (address === url
        ? madeUpResponse(feedText.toString())
        : madeUpResponse("", { status: 404, statusText: "Not Found" })
      ).response()
  );
  const store: SnapshotStore = {
    read: () => Promise.reject(new Error("read not expected")),
    write: async (snapshot) => {
      written.push(snapshot);
    },
  };
  jest.doMock("@/content/feed", () => ({
    FEED_SNAPSHOT: ".feed-snapshot.json",
    feedSnapshot: store,
    feed: createEpisodeFeed(source, store, {
      listen: {},
      droppedLinks: [],
      people: [],
      warn: () => {},
    }),
  }));
  jest.doMock("../../../scripts/cover-files", () => ({
    coverFiles: async () => ({}),
  }));
});

// Runs a script, which starts on import, until it calls `done`.
async function run(
  start: () => Promise<unknown>,
  stream: "error" | "log",
  done: (line: string) => boolean
): Promise<string> {
  const exitCode = process.exitCode;
  try {
    const line = await new Promise<string>((resolve, reject) => {
      jest.spyOn(console, "log").mockImplementation(() => {});
      jest.spyOn(console, stream).mockImplementation((...said: unknown[]) => {
        const line = said.map(String).join(" ");
        if (done(line)) resolve(line);
      });
      start().catch(reject);
    });
    // The script sets its exit code as it ends, after its last line.
    await new Promise((resolve) => setImmediate(resolve));
    expect(process.exitCode).toBe(1);
    return line;
  } finally {
    process.exitCode = exitCode;
    jest.restoreAllMocks();
  }
}

const NAMED =
  /Episode ".+" can't use its saved file \S+: The transcripts branch can't be fetched: .*error: 503/;

describe("when GitHub answers 503 for the saved files", () => {
  it("the build's snapshot fails, naming a file, and writes nothing", async () => {
    const line = await run(
      () => import("../../../scripts/snapshot"),
      "error",
      () => true
    );
    expect(line).toMatch(NAMED);
    expect(written).toEqual([]);
  });

  it("the feed check fails, naming a file, and asks for no deploy", async () => {
    const output = join(folder, "output");
    writeFileSync(output, "");
    const before = process.env.GITHUB_OUTPUT;
    process.env.GITHUB_OUTPUT = output;
    try {
      const line = await run(
        () => import("../../../scripts/feed-check"),
        "log",
        (said) => said.startsWith("::error::")
      );
      expect(line).toMatch(/^::error::Feed check failed, so the live site/);
      expect(line).toMatch(NAMED);
      expect(readFileSync(output, "utf8")).toBe("");
    } finally {
      if (before === undefined) delete process.env.GITHUB_OUTPUT;
      else process.env.GITHUB_OUTPUT = before;
    }
  });
});
