import { updatedPackages, vulnerableCopies } from "@/lib/vulnerable-copies";

const lockfile = (copies: Record<string, object>) =>
  JSON.stringify({
    lockfileVersion: 3,
    packages: { "": { name: "jesters-privilege" }, ...copies },
  });

// Recorded: package-lock.json's minimatch copies and top-level ws before and
// after #313 (b4b5df3), cut to their versions.
const TS_MORPH = "node_modules/@ts-morph/common/node_modules/minimatch";
const ESTREE =
  "node_modules/@typescript-eslint/typescript-estree/node_modules/minimatch";
const GLOB = "node_modules/glob/node_modules/minimatch";
const TEST_EXCLUDE = "node_modules/test-exclude/node_modules/minimatch";
const before313 = lockfile({
  [TS_MORPH]: { version: "11.0.9" },
  [ESTREE]: { version: "11.0.9" },
  [GLOB]: { version: "11.0.9" },
  "node_modules/minimatch": { version: "3.1.5" },
  [TEST_EXCLUDE]: { version: "11.0.9" },
  "node_modules/ws": { version: "8.22.0" },
});
const after313 = lockfile({
  [TS_MORPH]: { version: "11.0.10" },
  [ESTREE]: { version: "11.0.10" },
  [GLOB]: { version: "11.0.9" },
  "node_modules/minimatch": { version: "3.1.5" },
  [TEST_EXCLUDE]: { version: "11.0.10" },
  "node_modules/ws": { version: "8.22.0" },
});

// Recorded: npm 11.20.0, npm audit --json --package-lock-only on #313's
// lockfile (b4b5df3) on 2026-12-08, cut to the packages and fields read;
// ws's nodes cut to one.
const audit313 = JSON.stringify({
  vulnerabilities: {
    minimatch: {
      via: [
        {
          url: "https://github.com/advisories/GHSA-3924-r96c-gp9w",
          range: ">=11.0.6 <=11.0.9",
        },
      ],
      nodes: [GLOB],
    },
    ws: {
      via: [
        {
          url: "https://github.com/advisories/GHSA-37g9-w4hg-h9qr",
          range: ">=8.0.0 <8.23.0",
        },
      ],
      nodes: ["node_modules/ws"],
    },
  },
});

describe("updatedPackages", () => {
  it("names a package the head has a new version of", () => {
    expect(updatedPackages(before313, after313)).toEqual(["minimatch"]);
  });

  // Comparing only which versions each side has passed this unaudited (#320's
  // review).
  it("counts a copy moved to a version the base already has elsewhere", () => {
    const copies = (second: string) =>
      lockfile({
        [TS_MORPH]: { version: "11.0.10" },
        [ESTREE]: { version: second },
        [GLOB]: { version: "11.0.9" },
      });
    expect(updatedPackages(copies("11.0.9"), copies("11.0.10"))).toEqual([
      "minimatch",
    ]);
  });

  it("counts a package the pull request adds", () => {
    expect(
      updatedPackages(
        lockfile({}),
        lockfile({ "node_modules/@scope/new": { version: "1.0.0" } })
      )
    ).toEqual(["@scope/new"]);
  });

  it("doesn't count a copy that only moved, or went", () => {
    expect(
      updatedPackages(
        lockfile({
          "node_modules/a/node_modules/ws": { version: "8.21.0" },
          "node_modules/glob": { version: "7.2.3" },
        }),
        lockfile({ "node_modules/ws": { version: "8.21.0" } })
      )
    ).toEqual([]);
  });

  it("knows an aliased package by its own name", () => {
    expect(
      updatedPackages(
        lockfile({}),
        lockfile({
          "node_modules/old-ws": { name: "ws", version: "7.0.0" },
        })
      )
    ).toEqual(["ws"]);
  });

  it.each([
    ["no packages", "{}"],
    ["a package that isn't an object", '{"packages":{"node_modules/a":1}}'],
  ])("refuses a lockfile with %s, naming the side", (_, text) => {
    expect(() => updatedPackages(text, after313)).toThrow(/base's lockfile/);
    expect(() => updatedPackages(before313, text)).toThrow(/head's lockfile/);
  });
});

describe("vulnerableCopies", () => {
  // #313 passed CI with the copy under glob still on 11.0.9.
  it("names the copy #313 left behind, and not ws, which it didn't touch", () => {
    expect(vulnerableCopies(["minimatch"], after313, audit313)).toEqual([
      {
        path: GLOB,
        name: "minimatch",
        version: "11.0.9",
        advisories: [
          "https://github.com/advisories/GHSA-3924-r96c-gp9w (affects >=11.0.6 <=11.0.9)",
        ],
      },
    ]);
  });

  it("leaves out a package vulnerable only through one it depends on", () => {
    // Made up, in npm audit's format: `via` names the dependency.
    const audit = JSON.stringify({
      vulnerabilities: {
        miniflare: { via: ["ws"], nodes: ["node_modules/miniflare"] },
      },
    });
    const head = lockfile({ "node_modules/miniflare": { version: "4.1.0" } });
    expect(vulnerableCopies(["miniflare"], head, audit)).toEqual([]);
  });

  it("passes a clean audit", () => {
    // Made up, in npm audit's format.
    expect(
      vulnerableCopies(["minimatch"], after313, '{"vulnerabilities":{}}')
    ).toEqual([]);
  });

  it("refuses an audit that failed, quoting it", () => {
    // Recorded: npm 11.20.0 on 2026-12-08, with a registry that refuses
    // connections. It exits 1, as it does when it finds a vulnerability.
    const failed = JSON.stringify({
      message:
        "request to http://127.0.0.1:9/-/npm/v1/security/advisories/bulk failed, reason: connect ECONNREFUSED 127.0.0.1:9",
      error: { summary: "", detail: "" },
    });
    expect(() => vulnerableCopies(["minimatch"], after313, failed)).toThrow(
      /npm audit gave no vulnerabilities list:\n.*ECONNREFUSED/
    );
  });

  it.each([
    ["no nodes", { via: [] }, /entry for minimatch/],
    [
      "a path that isn't text",
      { via: [{ url: "u", range: "*" }], nodes: [1] },
      /minimatch a path/,
    ],
    [
      "an advisory with no url",
      { via: [{ range: "*" }], nodes: [GLOB] },
      /minimatch no url or range/,
    ],
    [
      "an advisory with no range",
      { via: [{ url: "u" }], nodes: [GLOB] },
      /minimatch no url or range/,
    ],
    [
      "a copy the lockfile lacks",
      { via: [{ url: "u", range: "*" }], nodes: ["node_modules/gone"] },
      /node_modules\/gone, which the lockfile lacks/,
    ],
  ])("refuses an audit entry with %s", (_, entry, message) => {
    // Made up: shapes npm audit doesn't give.
    const audit = JSON.stringify({ vulnerabilities: { minimatch: entry } });
    expect(() => vulnerableCopies(["minimatch"], after313, audit)).toThrow(
      message
    );
  });
});
