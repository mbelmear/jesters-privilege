/**
 * @jest-environment node
 */
import { spawnSync } from "node:child_process";
import {
  chmodSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { scriptsDir } from "../../paths";

const script = join(scriptsDir, "security-alerts.sh");

// A stand-in for gh on the PATH, answering `gh api` with the JSON list of
// alerts in the state asked for and applying the --jq filter it was given, as
// gh does (strings printed raw), and logging each call's arguments.
let root: string;
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "security-alerts-"));
});
afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

// An alert as the Dependabot alerts API gives it, cut to the fields read.
const alert = (severity: string, name: string) => ({
  security_advisory: { severity },
  dependency: { package: { name } },
});

// Recorded: gh 2.103.3, gh api repos/mbelmear/jesters-privilege/dependabot/alerts/11 on
// 2026-11-22 (fixed by #277), cut to the fields read.
const minimatch = {
  dependency: { package: { name: "minimatch" } },
  security_advisory: { severity: "medium" },
};

// Recorded: gh 2.103.3, alert 16 from the same endpoint with
// ?state=auto_dismissed on 2026-12-08, cut to the fields read. Dependabot
// created and dismissed it in the same second.
const ws = {
  dependency: { package: { name: "ws" } },
  security_advisory: { severity: "high" },
};

function runHook(open: object[], autoDismissed: object[] = [], exit = 0) {
  writeFileSync(join(root, "open"), JSON.stringify(open));
  writeFileSync(join(root, "auto_dismissed"), JSON.stringify(autoDismissed));
  writeFileSync(
    join(root, "gh"),
    `#!/bin/sh
echo "$*" >> "${join(root, "args")}"
[ ${exit} -eq 0 ] || exit ${exit}
state=\${2#*state=}
state=\${state%%&*}
while [ $# -gt 0 ] && [ "$1" != --jq ]; do shift; done
[ $# -gt 1 ] || { echo "fake gh: no --jq" >&2; exit 3; }
jq -r "$2" "${root}/$state"
`
  );
  chmodSync(join(root, "gh"), 0o755);
  const result = spawnSync("bash", [script], {
    env: { ...process.env, PATH: `${root}${delimiter}${process.env.PATH}` },
    encoding: "utf8",
  });
  return { ...result, args: readFileSync(join(root, "args"), "utf8").trim() };
}

describe("security-alerts", () => {
  // One call for each state: GitHub answered ?state=auto_dismissed,open with
  // an empty list on 2026-12-08, while alert 16 was auto-dismissed.
  it("asks for the open alerts, then the automatically dismissed ones", () => {
    // Made up.
    const result = runHook([]);

    const jq =
      '--jq .[] | "\\(.security_advisory.severity) \\(.dependency.package.name)"';
    expect(result.args.split("\n")).toEqual([
      `api repos/{owner}/{repo}/dependabot/alerts?state=open&per_page=100 ${jq}`,
      `api repos/{owner}/{repo}/dependabot/alerts?state=auto_dismissed&per_page=100 ${jq}`,
    ]);
  });

  it("says nothing when no alert is open or automatically dismissed", () => {
    // Made up.
    const result = runHook([]);

    expect(result.stdout).toBe("");
    expect(result.status).toBe(0);
  });

  // The minimatch alert sat open from 2026-11-05 to 2026-11-22 unread.
  it("names each open alert's package and severity", () => {
    // minimatch recorded (above); glob made up.
    const result = runHook([minimatch, alert("high", "glob")]);

    expect(result.stdout).toBe(
      "2 open Dependabot alerts: minimatch (medium), glob (high). Tell the user; gh api 'repos/{owner}/{repo}/dependabot/alerts?state=open' has the advisories, and docs/testing.md (Dependency advisories) says how to fix one.\n"
    );
    expect(result.status).toBe(0);
  });

  it("says one alert in the singular", () => {
    // Made up.
    const result = runHook([alert("low", "tar")]);

    expect(result.stdout).toMatch(/^1 open Dependabot alert: tar \(low\)\. /);
  });

  // ws was dismissed as it was created, and #316's body said it had no alert.
  it("names an automatically dismissed alert apart from the open ones", () => {
    // Both recorded (above).
    const result = runHook([minimatch], [ws]);

    expect(result.stdout.split("\n")).toEqual([
      expect.stringMatching(
        /^1 open Dependabot alert: minimatch \(medium\)\. /
      ),
      "1 automatically dismissed Dependabot alert: ws (high). A Dependabot rule dismissed it, not a person. Tell the user, unless an open issue covers it; gh api 'repos/{owner}/{repo}/dependabot/alerts?state=auto_dismissed' has the advisories, and docs/testing.md (Dependency advisories) says how to fix one.",
      "",
    ]);
    expect(result.status).toBe(0);
  });

  it("says it couldn't read the alerts when gh fails, without failing the session", () => {
    // Made up.
    const result = runHook([], [], 1);

    expect(result.stdout).toBe(
      "Couldn't read the open Dependabot alerts (gh api 'repos/{owner}/{repo}/dependabot/alerts?state=open'), so whether there are any is unknown.\n" +
        "Couldn't read the automatically dismissed Dependabot alerts (gh api 'repos/{owner}/{repo}/dependabot/alerts?state=auto_dismissed'), so whether there are any is unknown.\n"
    );
    expect(result.status).toBe(0);
  });
});
