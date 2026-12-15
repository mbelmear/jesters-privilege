/**
 * @jest-environment node
 */
import { BUILD_MANIFEST_PATH } from "@/lib/build-manifest";
import worker from "@/worker/index";
import { fakeFetch, madeUpResponse, recordedResponse } from "../../fake-fetch";

const assets = {
  fetch: async (request: Request) => new Response(`asset ${request.url}`),
};

type Env = Parameters<typeof worker.fetch>[1];

function fakeEnv() {
  const sent: unknown[] = [];
  const env = {
    ASSETS: assets,
    TURNSTILE_SECRET_KEY: "turnstile-secret",
    DEPLOY_DISPATCH_TOKEN: "dispatch-token",
    ESV_API_KEY: "esv-key",
    SUBMISSION_EMAIL: {
      send: async (message: unknown) => {
        sent.push(message);
        return { messageId: "m-1" };
      },
    },
  };
  return { env, sent };
}

function submitRequest(): Request {
  return new Request("https://jestersprivilegepodcast.com/api/submit", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "CF-Connecting-IP": "203.0.113.7",
    },
    body: JSON.stringify({
      type: "confession",
      message: "I laughed at a sermon on purpose.",
      name: "",
      email: "",
      consent: true,
      website: "",
      turnstileToken: "token-from-widget",
    }),
  });
}

describe("Worker", () => {
  it("redirects www to the apex domain, keeping the path and query", async () => {
    const response = await worker.fetch(
      new Request("https://www.jestersprivilegepodcast.com/episodes/1?t=90"),
      fakeEnv().env
    );

    expect(response.status).toBe(301);
    expect(response.headers.get("Location")).toBe(
      "https://jestersprivilegepodcast.com/episodes/1?t=90"
    );
  });

  it("serves the site's files for the apex domain", async () => {
    const response = await worker.fetch(
      new Request("https://jestersprivilegepodcast.com/about"),
      fakeEnv().env
    );

    expect(response.status).toBe(200);
    expect(await response.text()).toBe(
      "asset https://jestersprivilegepodcast.com/about"
    );
  });

  // A cache can hold the previous deploy's manifest for minutes after one, and
  // _headers rules don't reach a Worker that runs first (#346).
  it("serves the build manifest for no cache to keep, at any query", async () => {
    const env = fakeEnv().env;
    // Made up: any header the asset comes with, to see it kept or replaced.
    env.ASSETS = {
      fetch: async (request: Request) =>
        new Response(`asset ${request.url}`, {
          headers: { "Cache-Control": "public, max-age=0, must-revalidate" },
        }),
    };
    for (const address of [BUILD_MANIFEST_PATH, `${BUILD_MANIFEST_PATH}?x1`]) {
      const response = await worker.fetch(
        new Request(`https://jestersprivilegepodcast.com${address}`),
        env
      );
      expect(response.status).toBe(200);
      expect(response.headers.get("Cache-Control")).toBe("no-store");
      expect(await response.text()).toBe(
        `asset https://jestersprivilegepodcast.com${address}`
      );
    }
    const page = await worker.fetch(
      new Request("https://jestersprivilegepodcast.com/about"),
      env
    );
    expect(page.headers.get("Cache-Control")).toBe(
      "public, max-age=0, must-revalidate"
    );
  });

  it("serves the site's files on a preview URL", async () => {
    const response = await worker.fetch(
      new Request("https://pr-8-jesters-privilege.example.workers.dev/"),
      fakeEnv().env
    );

    expect(await response.text()).toBe(
      "asset https://pr-8-jesters-privilege.example.workers.dev/"
    );
  });

  describe("POST /api/submit", () => {
    afterEach(() => jest.restoreAllMocks());

    it("checks the token with Turnstile, then emails the show", async () => {
      // Made up in the format Cloudflare's Siteverify docs give.
      const siteverify = fakeFetch(() => madeUpResponse({ success: true }));
      const { env, sent } = fakeEnv();

      const response = await worker.fetch(submitRequest(), env);

      expect(await response.json()).toEqual({ ok: true });
      const [url, init] = siteverify.mock.calls[0];
      expect(url).toBe(
        "https://challenges.cloudflare.com/turnstile/v0/siteverify"
      );
      expect(init?.method).toBe("POST");
      expect(
        Object.fromEntries(new URLSearchParams(String(init?.body)))
      ).toEqual({
        secret: "turnstile-secret",
        response: "token-from-widget",
        remoteip: "203.0.113.7",
      });
      expect(sent).toEqual([
        {
          from: {
            email: "submit@jestersprivilegepodcast.com",
            name: "Jester's Privilege site",
          },
          to: "thejestersprivilegepodcast@gmail.com",
          subject: "Confession from Anonymous",
          text: [
            "Type: Confession",
            "Name: Anonymous",
            "Email: None given",
            "Consent: Yes, this may be mentioned on the show",
            "",
            "I laughed at a sermon on purpose.",
          ].join("\n"),
        },
      ]);
    });

    it("sends nothing when Turnstile says the token is bad", async () => {
      // Made up in the format Cloudflare's Siteverify docs give.
      fakeFetch(() =>
        madeUpResponse({
          success: false,
          "error-codes": ["invalid-input-response"],
        })
      );
      const { env, sent } = fakeEnv();

      const response = await worker.fetch(submitRequest(), env);

      expect(response.status).toBe(403);
      expect(sent).toEqual([]);
    });

    it.each([
      // Made up: only the Worker's handling of a failure reads it.
      ["answers with an error", madeUpResponse("down", { status: 500 })],
      [
        "refuses the site's secret",
        // Recorded 2026-11-27 (UTC): Siteverify's answer to a POST with a
        // secret and a token that aren't ones.
        recordedResponse("2026-11-27", {
          "error-codes": ["invalid-input-secret"],
          success: false,
          messages: [],
        }),
      ],
      // Made up: only the Worker's handling of a failure reads it.
      ["answers with something other than a verdict", madeUpResponse({})],
    ])("sends nothing when Turnstile %s", async (_case, answer) => {
      fakeFetch(() => answer);
      jest.spyOn(console, "error").mockImplementation(() => {});
      const { env, sent } = fakeEnv();

      const response = await worker.fetch(submitRequest(), env);

      expect(response.status).toBe(502);
      expect(sent).toEqual([]);
    });

    it("turns away other methods", async () => {
      const response = await worker.fetch(
        new Request("https://jestersprivilegepodcast.com/api/submit"),
        fakeEnv().env
      );

      expect(response.status).toBe(405);
      expect(response.headers.get("Allow")).toBe("POST");
    });
  });

  describe("GET /api/passage", () => {
    // Stands in for the edge cache, which Node lacks: what is put under an
    // address is matched there until the test ends.
    let cached: Map<string, Response>;
    beforeEach(() => {
      cached = new Map();
      const fakeCache = {
        match: async (url: string) => cached.get(url)?.clone(),
        put: async (url: string, response: Response) => {
          cached.set(url, response);
        },
      };
      Object.defineProperty(globalThis, "caches", {
        configurable: true,
        value: { default: fakeCache },
      });
    });
    afterEach(() => {
      Reflect.deleteProperty(globalThis, "caches");
      jest.restoreAllMocks();
    });

    const ask = (reference: string, env: Env = fakeEnv().env) =>
      worker.fetch(
        new Request(
          `https://jestersprivilegepodcast.com/api/passage?${new URLSearchParams({ reference })}`
        ),
        env
      );

    // The ESV API's answer to the reference each test asks for ("Eph 2:8-9" for
    // `ephesians`), its canonical reference and verse numbers recorded on
    // 2026-12-15 (#363). It counts as made up for its passage: no ESV text is
    // stored in the repo (ADR 0006).
    const passageAnswer = (canonical: string, first: number, last: number) =>
      madeUpResponse({
        canonical,
        parsed: [[first, last]],
        passages: ["<p>Words of the passage.</p>"],
      });
    const ephesians = passageAnswer("Ephesians 2:8–9", 49002008, 49002009);
    // Recorded 2026-12-15 for "Hezekiah 1:1", a book there isn't, less its
    // `query` and `passage_meta`.
    const nothing = recordedResponse("2026-12-15", {
      canonical: "",
      parsed: [],
      passages: [],
    });

    it("answers with the passage, its canonical reference and its link", async () => {
      fakeFetch(() => ephesians);

      const response = await ask("ephesians 2:8-9");

      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({
        ok: true,
        reference: "Ephesians 2:8–9",
        html: "<p>Words of the passage.</p>",
        url: "https://www.esv.org/Ephesians+2:8-9/",
      });
    });

    it("sends the ESV API the key, asking for no headings or footnotes", async () => {
      const esv = fakeFetch(() => ephesians);

      const response = await ask("Ephesians 2:8–9");

      const [address, init] = esv.mock.calls[0];
      const url = new URL(String(address));
      expect(url.origin + url.pathname).toBe(
        "https://api.esv.org/v3/passage/html/"
      );
      expect(url.searchParams.get("q")).toBe("Ephesians 2:8-9");
      expect(url.searchParams.get("include-headings")).toBe("false");
      expect(url.searchParams.get("include-footnotes")).toBe("false");
      expect(new Headers(init?.headers).get("Authorization")).toBe(
        "Token esv-key"
      );
      expect(url.href).not.toContain("esv-key");
      expect(
        (await response.text()) + JSON.stringify([...response.headers])
      ).not.toContain("esv-key");
    });

    it("says not found for a reference the ESV API can't resolve", async () => {
      fakeFetch(() => nothing);

      const response = await ask("Hezekiah 1:1");

      expect(response.status).toBe(404);
      expect(await response.json()).toEqual({ ok: false, error: "not-found" });
    });

    // The ESV API answers each with another passage, as a plain success.
    it.each([
      ["Ephesians 9:1", passageAnswer("Ephesians 6:1", 49006001, 49006001)],
      ["John 3:99", passageAnswer("John 3:36", 43003036, 43003036)],
      ["John 3:30-99", passageAnswer("John 3:30–36", 43003030, 43003036)],
      ["John 3:9-4", passageAnswer("John 3:4–9", 43003004, 43003009)],
      ["Ephesians 9", passageAnswer("Ephesians 6", 49006001, 49006024)],
      ["Psalm 1-150", passageAnswer("Psalms 1–36:1", 19001001, 19036001)],
      // Cut inside the last chapter asked for.
      ["Psalm 1-36", passageAnswer("Psalms 1–36:1", 19001001, 19036001)],
      ["Genesis 1-20", passageAnswer("Genesis 1–20:4", 1001001, 1020004)],
    ])(
      "says not found for %s, rather than give another passage",
      async (asked, answer) => {
        fakeFetch(() => answer);

        const response = await ask(asked);

        expect(response.status).toBe(404);
        expect(await response.json()).toEqual({
          ok: false,
          error: "not-found",
        });
      }
    );

    it.each([
      ["Jude 3", passageAnswer("Jude 3", 65001003, 65001003)],
      [
        "First Corinthians 13:4",
        passageAnswer("1 Corinthians 13:4", 46013004, 46013004),
      ],
      ["Jude 3-5", passageAnswer("Jude 3–5", 65001003, 65001005)],
      ["3 John 1-4", passageAnswer("3 John 1–4", 64001001, 64001004)],
      ["Eph. 2:8", passageAnswer("Ephesians 2:8", 49002008, 49002008)],
      ["John 3-4:2", passageAnswer("John 3–4:2", 43003001, 43004002)],
      ["Psalm 1-35", passageAnswer("Psalms 1–35", 19001001, 19035028)],
      ["Psalm 23", passageAnswer("Psalm 23", 19023001, 19023006)],
      ["Matthew 5-7", passageAnswer("Matthew 5–7", 40005001, 40007029)],
      ["1 John 4:7-5:2", passageAnswer("1 John 4:7–5:2", 62004007, 62005002)],
      [
        "Song of Solomon 2:1",
        passageAnswer("Song of Solomon 2:1", 22002001, 22002001),
      ],
    ])("finds %s", async (asked, answer) => {
      fakeFetch(() => answer);

      expect((await ask(asked)).status).toBe(200);
    });

    it.each([
      "",
      "Ephesians",
      "49002008",
      "2:8",
      "Ephesians 2:8; John 3:16",
      "Ephesians 2:8&include-headings=true",
      "<script>alert(1)</script>",
      "what does the Bible say about jesters",
      // The ESV API reads words like these as a reference to Daniel 1.
      "Dan is quoting Ephesians 1",
      `${"a".repeat(60)} 2`,
    ])("turns away %p without asking the ESV API", async (reference) => {
      const esv = fakeFetch(() => ephesians);

      const response = await ask(reference);

      expect(response.status).toBe(400);
      expect(await response.json()).toEqual({ ok: false, error: "invalid" });
      expect(esv).not.toHaveBeenCalled();
    });

    it("turns away a request with no reference", async () => {
      const esv = fakeFetch(() => ephesians);

      const response = await worker.fetch(
        new Request("https://jestersprivilegepodcast.com/api/passage"),
        fakeEnv().env
      );

      expect(response.status).toBe(400);
      expect(esv).not.toHaveBeenCalled();
    });

    it("answers a repeat request from the cache, however it is written", async () => {
      const esv = fakeFetch(() => ephesians);

      const first = await ask("Ephesians 2:8-9");
      const again = await ask(" ephesians  2:8–9 ");

      expect(again.status).toBe(200);
      expect(await again.json()).toEqual(await first.json());
      expect(esv).toHaveBeenCalledTimes(1);
      // How long the edge keeps it.
      expect(first.headers.get("Cache-Control")).toBe("public, max-age=3600");
    });

    it("remembers that a passage wasn't found", async () => {
      const esv = fakeFetch(() => nothing);

      await ask("Hezekiah 1:1");

      expect((await ask("Hezekiah 1:1")).status).toBe(404);
      expect(esv).toHaveBeenCalledTimes(1);
    });

    it.each([
      [
        "refuses the key",
        // Recorded 2026-12-15 with curl: its answer to a key that isn't one.
        recordedResponse(
          "2026-12-15",
          { detail: "Invalid application key in Authorization header." },
          { status: 403 }
        ),
      ],
      // Made up: only the Worker's handling of a failure reads these.
      ["is down", madeUpResponse("down", { status: 500 })],
      ["answers with no list of passages", madeUpResponse({})],
      [
        "doesn't place its passage",
        madeUpResponse({ canonical: "John 3", parsed: [], passages: ["<p>"] }),
      ],
      [
        "places its passage with no verse numbers",
        madeUpResponse({
          canonical: "John 3",
          parsed: [["a", "b"]],
          passages: ["<p>"],
        }),
      ],
    ])(
      "says unavailable, and asks afresh next time, when the ESV API %s",
      async (_case, answer) => {
        const logged = jest
          .spyOn(console, "error")
          .mockImplementation(() => {});
        fakeFetch(() => answer);

        const response = await ask("Ephesians 2:8-9");

        expect(response.status).toBe(502);
        expect(await response.json()).toEqual({
          ok: false,
          error: "unavailable",
        });
        expect(logged).toHaveBeenCalledTimes(1);
        expect(logged.mock.calls[0].map(String).join(" ")).not.toContain(
          "esv-key"
        );

        fakeFetch(() => ephesians);
        expect((await ask("Ephesians 2:8-9")).status).toBe(200);
      }
    );

    it.each([undefined, ""])("says no key when the key is %p", async (key) => {
      const esv = fakeFetch(() => ephesians);

      const response = await ask("Ephesians 2:8-9", {
        ...fakeEnv().env,
        ESV_API_KEY: key,
      });

      expect(response.status).toBe(503);
      expect(await response.json()).toEqual({ ok: false, error: "no-key" });
      expect(esv).not.toHaveBeenCalled();
    });

    it("turns away other methods", async () => {
      const response = await worker.fetch(
        new Request(
          "https://jestersprivilegepodcast.com/api/passage?reference=John+3",
          { method: "POST" }
        ),
        fakeEnv().env
      );

      expect(response.status).toBe(405);
      expect(response.headers.get("Allow")).toBe("GET");
    });
  });

  describe("the hourly Cron Trigger", () => {
    afterEach(() => jest.restoreAllMocks());

    const DISPATCHES =
      "https://api.github.com/repos/mbelmear/jesters-privilege/actions/workflows/deploy.yml/dispatches";

    it("starts Deploy on main with the feed check turned on", async () => {
      // Made up in the format GitHub's REST docs give for a dispatch that
      // returns the run's details (read 2026-11-26); only the log line reads
      // it. Its 200 isn't pinned: the Worker takes any 2xx as started.
      const github = fakeFetch(() =>
        madeUpResponse({
          workflow_run_id: 101,
          run_url:
            "https://api.github.com/repos/mbelmear/jesters-privilege/actions/runs/101",
          html_url:
            "https://github.com/mbelmear/jesters-privilege/actions/runs/101",
        })
      );
      const logged = jest.spyOn(console, "log").mockImplementation(() => {});

      await worker.scheduled({}, fakeEnv().env);

      const [url, init] = github.mock.calls[0];
      expect(url).toBe(DISPATCHES);
      expect(init?.method).toBe("POST");
      const headers = new Headers(init?.headers);
      expect(headers.get("Authorization")).toBe("Bearer dispatch-token");
      // GitHub's REST API refuses a request without one.
      expect(headers.get("User-Agent")).toBeTruthy();
      expect(JSON.parse(String(init?.body))).toEqual({
        ref: "main",
        inputs: { "feed-check": "true" },
        return_run_details: true,
      });
      expect(logged).toHaveBeenCalledWith(
        "Started a feed check: https://github.com/mbelmear/jesters-privilege/actions/runs/101"
      );
    });

    it("fails, naming GitHub's answer, when GitHub refuses the token", async () => {
      // Recorded 2026-11-26: GitHub's answer to a POST to DISPATCHES with a
      // token that isn't one.
      fakeFetch(() =>
        recordedResponse(
          "2026-11-26",
          {
            message: "Bad credentials",
            documentation_url: "https://docs.github.com/rest",
            status: "401",
          },
          { status: 401 }
        )
      );

      const error = await worker.scheduled({}, fakeEnv().env).then(
        () => null,
        (thrown: unknown) => thrown
      );

      expect(error).toEqual(
        new Error(
          "GitHub refused to start the feed check (401): Bad credentials"
        )
      );
    });

    it("fails without asking GitHub when the Worker has no token", async () => {
      const github = fakeFetch(() => {
        throw new Error("The Worker asked GitHub without a token");
      });
      const { env } = fakeEnv();

      await expect(
        worker.scheduled({}, { ...env, DEPLOY_DISPATCH_TOKEN: undefined })
      ).rejects.toThrow(
        "DEPLOY_DISPATCH_TOKEN isn't set, so no feed check was started (docs/deploy.md, Credentials)"
      );
      expect(github).not.toHaveBeenCalled();
    });
  });
});
