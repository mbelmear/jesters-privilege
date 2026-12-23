/**
 * @jest-environment node
 */
import type { BuildRecord } from "@/lib/build-manifest";
import type { Fetch } from "@/lib/download";
import { runFeedCheck, type FeedCheckEnv } from "@/lib/feed-check";
import { EPISODE_1, EPISODE_2, record } from "../../build-records";
import { fakeFetch, madeUpResponse, type FetchAnswer } from "../../fake-fetch";
import { expectReadsPastCache } from "../../reads-past-cache";

const SITE = "https://jestersprivilegepodcast.com";

afterEach(() => jest.restoreAllMocks());

// A live site whose build manifest, at any query, gives `answer`, or fails to
// be reached with it; the spy's calls hold each address asked for.
function liveSite(answer: FetchAnswer | Error) {
  const spy = fakeFetch((url) => {
    if (url.split("?")[0] !== `${SITE}/build-manifest.json`) {
      throw new Error(`Unexpected fetch of ${url}`);
    }
    if (answer instanceof Error) throw answer;
    return answer;
  });
  const fetch: Fetch = (url, init) => globalThis.fetch(url, init);
  return { fetch, spy };
}

// Made up: a manifest as the build writes it, feeding the comparison.
const deployed = (live: BuildRecord) =>
  madeUpResponse({ ...live, commit: "7c625bc", version: "1.1.0" });
const deployedWith = (live: BuildRecord): Fetch =>
  liveSite(deployed(live)).fetch;

// Made up: any status but 2xx fails the read alike.
const NOT_FOUND = madeUpResponse("<!doctype html><h1>Not found</h1>", {
  status: 404,
  statusText: "Not Found",
});

// The workflow's side of a run, its step outputs and its log, against a live
// site and the record a fresh build would make now.
function workflow(fetch: Fetch, fresh: () => Promise<BuildRecord>) {
  const outputs: string[] = [];
  const log: string[] = [];
  const freshRecord = jest.fn(fresh);
  const env: FeedCheckEnv = {
    fetch,
    freshRecord,
    setOutput: (name, value) => outputs.push(`${name}=${value}`),
    log: (line) => log.push(line),
  };
  return { env, outputs, log, freshRecord };
}

describe("runFeedCheck", () => {
  it("tells the workflow not to deploy when nothing changed", async () => {
    const { env, outputs, log } = workflow(
      deployedWith(record(EPISODE_1)),
      async () => record(EPISODE_1)
    );
    expect(await runFeedCheck(SITE, env)).toBe(0);
    expect(outputs).toEqual(["rebuild=false", "new-episode=false"]);
    expect(log).toEqual([
      `::notice::No rebuild: The live site already has the newest Episode (${EPISODE_1}) and every Episode Listen link, Transcript and AI-written piece`,
    ]);
  });

  it("tells the workflow to deploy when the feed has a new Episode", async () => {
    const { env, outputs, log } = workflow(
      deployedWith(record(EPISODE_1)),
      async () => record(EPISODE_2)
    );
    expect(await runFeedCheck(SITE, env)).toBe(0);
    expect(outputs).toEqual(["rebuild=true", "new-episode=true"]);
    expect(log).toEqual([
      `::notice::Rebuilding: The feed's newest Episode (${EPISODE_2}) isn't on the live site, which has ${EPISODE_1}`,
    ]);
  });

  it("tells the workflow to deploy when an Episode has gained a Listen link", async () => {
    const { env, outputs, log } = workflow(
      deployedWith(record(EPISODE_1)),
      async () =>
        record(EPISODE_1, { episodeListenLinks: { spotify: [EPISODE_1] } })
    );
    expect(await runFeedCheck(SITE, env)).toBe(0);
    expect(outputs).toEqual(["rebuild=true", "new-episode=false"]);
    expect(log).toEqual([
      `::notice::Rebuilding: Episodes have gained Episode Listen links since the live site was built: ${EPISODE_1} in Spotify`,
    ]);
  });

  it("tells the workflow not to deploy when a failed lookup lists none of an app's Episodes", async () => {
    const { env, outputs, log } = workflow(
      deployedWith(
        record(EPISODE_1, { episodeListenLinks: { spotify: [EPISODE_1] } })
      ),
      async () => record(EPISODE_1)
    );
    expect(await runFeedCheck(SITE, env)).toBe(0);
    expect(outputs).toEqual(["rebuild=false", "new-episode=false"]);
    expect(log).toEqual([
      `::notice::No rebuild: The live site already has the newest Episode (${EPISODE_1}) and every Episode Listen link, Transcript and AI-written piece`,
    ]);
  });

  it("tells the workflow to deploy when an Episode has gained a Transcript", async () => {
    const { env, outputs, log } = workflow(
      deployedWith(record(EPISODE_1)),
      async () => record(EPISODE_1, { transcripts: [EPISODE_1] })
    );
    expect(await runFeedCheck(SITE, env)).toBe(0);
    expect(outputs).toEqual(["rebuild=true", "new-episode=false"]);
    expect(log).toEqual([
      `::notice::Rebuilding: Episodes have gained Transcripts since the live site was built: ${EPISODE_1}`,
    ]);
  });

  it("tells the workflow to deploy when an Episode's saved pieces have changed", async () => {
    const { env, outputs, log } = workflow(
      deployedWith(record(EPISODE_1, { pieces: { [EPISODE_1]: "a1" } })),
      async () => record(EPISODE_1, { pieces: { [EPISODE_1]: "b2" } })
    );
    expect(await runFeedCheck(SITE, env)).toBe(0);
    expect(outputs).toEqual(["rebuild=true", "new-episode=false"]);
    expect(log).toEqual([
      `::notice::Rebuilding: Episodes' AI-written pieces have changed since the live site was built: ${EPISODE_1}`,
    ]);
  });

  it("tells the workflow not to deploy when an Episode's saved pieces are unchanged", async () => {
    const same = record(EPISODE_1, { pieces: { [EPISODE_1]: "a1" } });
    const { env, outputs } = workflow(deployedWith(same), async () => same);
    expect(await runFeedCheck(SITE, env)).toBe(0);
    expect(outputs).toEqual(["rebuild=false", "new-episode=false"]);
  });

  it("builds the fresh record once per run", async () => {
    const { env, freshRecord } = workflow(
      deployedWith(record(EPISODE_1)),
      async () => record(EPISODE_1)
    );
    await runFeedCheck(SITE, env);
    expect(freshRecord).toHaveBeenCalledTimes(1);
  });

  it("fails the run, deploying nothing, when the feed can't be read", async () => {
    const { env, outputs, log } = workflow(
      deployedWith(record(EPISODE_1)),
      async () => {
        throw new Error(
          "Feed https://www.spreaker.com/show/6900001/episodes/feed answered 503 Service Unavailable"
        );
      }
    );
    expect(await runFeedCheck(SITE, env)).toBe(1);
    expect(outputs).toEqual([]);
    expect(log).toEqual([
      "::error::Feed check failed, so the live site stays as it is: Feed https://www.spreaker.com/show/6900001/episodes/feed answered 503 Service Unavailable",
    ]);
  });

  it("names the feed, not the manifest, when neither can be read", async () => {
    const { env, log } = workflow(liveSite(NOT_FOUND).fetch, async () => {
      throw new Error("Feed answered 503 Service Unavailable");
    });
    expect(await runFeedCheck(SITE, env)).toBe(1);
    expect(log).toEqual([
      "::error::Feed check failed, so the live site stays as it is: Feed answered 503 Service Unavailable",
    ]);
  });

  // A cache can hold the plain address's previous deploy for minutes (#346).
  it("reads the live manifest past any cache, at a new address each run", async () => {
    const live = liveSite(deployed(record(EPISODE_1)));
    for (let run = 0; run < 2; run++) {
      const { env } = workflow(live.fetch, async () => record(EPISODE_1));
      expect(await runFeedCheck(SITE, env)).toBe(0);
    }
    const calls = live.spy.mock.calls;
    expectReadsPastCache(
      calls.map(([url]) => String(url)),
      2
    );
    // Asks every cache between it and the site for a fresh copy (#346).
    expect(calls.map(([, init]) => init?.cache)).toEqual([
      "no-store",
      "no-store",
    ]);
  });

  it.each<[string, FetchAnswer | Error, string]>([
    [
      "isn't there",
      NOT_FOUND,
      `Build manifest ${SITE}/build-manifest.json answered 404 Not Found`,
    ],
    [
      "isn't JSON",
      // Made up: an HTML page where the manifest should be.
      madeUpResponse("<!doctype html><h1>Hello</h1>"),
      `Build manifest ${SITE}/build-manifest.json isn't JSON`,
    ],
    [
      "isn't a manifest",
      // Made up: JSON missing the manifest's fields.
      madeUpResponse({ commit: "7c625bc" }),
      "Build manifest is missing newestEpisodeGuid",
    ],
    [
      "can't be reached",
      // Made up: the text of a DNS failure, passed through as it comes.
      new Error("getaddrinfo ENOTFOUND"),
      `Build manifest ${SITE}/build-manifest.json couldn't be reached: getaddrinfo ENOTFOUND`,
    ],
  ])(
    "fails the run, deploying nothing, naming why, when the live manifest %s",
    async (_, answer, problem) => {
      const { env, outputs, log } = workflow(liveSite(answer).fetch, async () =>
        record(EPISODE_1)
      );
      expect(await runFeedCheck(SITE, env)).toBe(1);
      expect(outputs).toEqual([]);
      expect(log).toEqual([
        `::error::Feed check failed, so the live site stays as it is: ${problem}`,
      ]);
    }
  );
});
