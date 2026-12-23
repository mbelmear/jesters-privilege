/**
 * @jest-environment node
 */
import { spawnSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { GATE_JOB } from "@/lib/pr-gate/github";

// A job's own `if:` decides whether it runs, but without `!cancelled()` GitHub
// also skips it when any job before it, however far back, was skipped (#171).
// A skipped job passes as a required check, so the failure looks like success:
// a job after the docs-only check would stop running on every push to main.

type Job = {
  name: string;
  needs: string[];
  condition: string;
  timeout?: number;
};

function jobsIn(text: string): Job[] {
  const [, jobs = ""] = text.split(/^jobs:\n/m);
  for (const line of jobs.split("\n")) {
    const unreadable =
      (/^ {2}[^\s#]/.test(line) && !/^ {2}[\w-]+:$/.test(line)) ||
      (/^ {4}needs:/.test(line) &&
        !/^ {4}needs: (?:[\w-]+|\[[\w-]+(?:, *[\w-]+)*\])$/.test(line));
    if (unreadable) throw new Error(`workflows.test.ts can't read: ${line}`);
  }
  return jobs
    .split(/^(?= {2}[\w-]+:\n)/m)
    .map((block) => {
      const name = /^ {2}([\w-]+):\n/.exec(block)?.[1] ?? "";
      const needs = /^ {4}needs: \[?([^\]\n]+)\]?$/m.exec(block)?.[1] ?? "";
      // An `if:` runs on over its indented lines, to the job's next key.
      const condition = /^ {4}if: (.*(?:\n {6,}.*)*)/m.exec(block)?.[1] ?? "";
      const timeout = /^ {4}timeout-minutes: (\d+)$/m.exec(block)?.[1];
      return {
        name,
        needs: needs ? needs.split(/,\s*/) : [],
        condition,
        timeout: timeout ? Number(timeout) : undefined,
      };
    })
    .filter((job) => job.name);
}

function afterDocsOnly(jobs: Job[]): Job[] {
  const after = new Set(["docs-only"]);
  for (let grew = true; grew;) {
    grew = false;
    for (const job of jobs) {
      if (!after.has(job.name) && job.needs.some((n) => after.has(n))) {
        after.add(job.name);
        grew = true;
      }
    }
  }
  return jobs.filter((job) => job.name !== "docs-only" && after.has(job.name));
}

describe.each(["ci.yml", "deploy.yml"])(
  "%s after the docs-only check",
  (file) => {
    const jobs = afterDocsOnly(
      jobsIn(readFileSync(`.github/workflows/${file}`, "utf8"))
    );

    it("finds the jobs it holds to the rule", () => {
      expect(jobs.length).toBeGreaterThan(0);
    });

    it("runs each job despite a skipped ancestor", () => {
      const unguarded = jobs
        .filter((job) => !job.condition.includes("!cancelled()"))
        .map((job) => job.name);
      expect(unguarded).toEqual([]);
    });

    it("stops each job when the job it needs fails", () => {
      const unchecked = jobs
        .filter((job) =>
          job.needs.some(
            (need) =>
              need !== "docs-only" &&
              !job.condition.includes(`needs.${need}.result == 'success'`)
          )
        )
        .map((job) => job.name);
      expect(unchecked).toEqual([]);
    });
  }
);

describe("reading a workflow", () => {
  // Skipping a job it can't read would pass that job without checking it.
  it.each([
    ["a job line with a comment", "  build: # note\n    runs-on: x\n"],
    ["needs with a comment", "  build:\n    needs: docs-only # note\n"],
    ["needs as a block list", "  build:\n    needs:\n      - docs-only\n"],
  ])("refuses %s", (_, jobs) => {
    expect(() => jobsIn(`jobs:\n${jobs}`)).toThrow(/can't read/);
  });

  it("reads one need, several, and an if: over several lines", () => {
    const text = `jobs:
  first:
    runs-on: x
  second:
    needs: first
    if: >-
      !cancelled() &&
      always()
    runs-on: x
  third:
    needs: [first, second]
`;
    expect(jobsIn(text)).toEqual([
      { name: "first", needs: [], condition: "" },
      {
        name: "second",
        needs: ["first"],
        condition: ">-\n      !cancelled() &&\n      always()",
      },
      { name: "third", needs: ["first", "second"], condition: "" },
    ]);
  });

  it("reads a job's time limit", () => {
    expect(
      jobsIn("jobs:\n  first:\n    runs-on: x\n    timeout-minutes: 15\n")
    ).toEqual([{ name: "first", needs: [], condition: "", timeout: 15 }]);
  });
});

// A secret or the GitHub token in a workflow's or a job's `env` reaches every
// step under it, `npm ci` install scripts included (#8), and zizmor doesn't
// flag it, so this does. See CODING_STANDARDS.md, Secrets.
function secretsAboveSteps(text: string): string[] {
  const found: string[] = [];
  let envIndent = -1;
  for (const line of text.split("\n")) {
    const trimmed = line.trimStart();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const indent = line.length - trimmed.length;
    if (envIndent >= 0 && indent <= envIndent) envIndent = -1;
    if (/^(?: {4})?env:/.test(line)) envIndent = indent;
    if (envIndent >= 0 && /\bsecrets\b|\bgithub\.token\b/.test(line))
      found.push(trimmed);
  }
  return found;
}

describe("a workflow's secrets", () => {
  it.each(readdirSync(".github/workflows"))(
    "%s hands them only to steps",
    (file) => {
      expect(
        secretsAboveSteps(readFileSync(`.github/workflows/${file}`, "utf8"))
      ).toEqual([]);
    }
  );

  it("refuses one in the workflow's env", () => {
    const text = [
      "env:",
      "  KEY: ${{ secrets.KEY }}",
      "jobs:",
      "  deploy:",
      "    steps:",
      "      - run: npm ci",
    ].join("\n");

    expect(secretsAboveSteps(text)).toEqual(["KEY: ${{ secrets.KEY }}"]);
  });

  it("refuses one in a job's env", () => {
    const text = [
      "jobs:",
      "  deploy:",
      "    env:",
      "      KEY: ${{ secrets.KEY }}",
      "    steps:",
      "      - run: npm ci",
    ].join("\n");

    expect(secretsAboveSteps(text)).toEqual(["KEY: ${{ secrets.KEY }}"]);
  });

  it("refuses the GitHub token in a job's env", () => {
    const text = [
      "jobs:",
      "  deploy:",
      "    env:",
      "      GH_TOKEN: ${{ github.token }}",
      "    steps:",
      "      - run: npm ci",
    ].join("\n");

    expect(secretsAboveSteps(text)).toEqual(["GH_TOKEN: ${{ github.token }}"]);
  });

  it("passes one in a step's env, and a job's env without one", () => {
    const text = [
      "jobs:",
      "  deploy:",
      "    env:",
      "      FEED: live",
      "    steps:",
      "      - run: wrangler deploy",
      "        env:",
      "          KEY: ${{ secrets.KEY }}",
    ].join("\n");

    expect(secretsAboveSteps(text)).toEqual([]);
  });
});

// A pull_request_target run holds a write token even for a fork's PR, so only
// the one workflow CODING_STANDARDS.md (Secrets) names may use it: pr-gate.yml,
// which runs main's copy of itself and never the PR's code.
describe("pull_request_target", () => {
  it("starts only the PR gate", () => {
    const using = readdirSync(".github/workflows").filter((file) =>
      readFileSync(`.github/workflows/${file}`, "utf8").includes(
        "pull_request_target"
      )
    );

    expect(using).toEqual(["pr-gate.yml"]);
  });
});

// ubuntu-latest moved to ubuntu-26.04 on 2026-11-08 without a commit here, and
// WebKit stopped launching (#196). A runner image changes only in a PR.
describe("a workflow's runners", () => {
  it.each(readdirSync(".github/workflows"))("%s names its image", (file) => {
    const runners = readFileSync(`.github/workflows/${file}`, "utf8").match(
      /^ +runs-on: .*$/gm
    );

    expect(runners?.map((line) => line.trim())).toEqual(
      runners?.map(() => "runs-on: ubuntu-24.04")
    );
  });

  // A job left to GitHub's default runs up to 6 hours. From 4 to 7 November a
  // slow apt mirror held Playwright's system-package install 35-60 minutes
  // (#158); once the repo is private (#145), every one of those minutes is
  // billed.
  it.each(readdirSync(".github/workflows"))(
    "%s gives each job a time limit",
    (file) => {
      const jobs = jobsIn(readFileSync(`.github/workflows/${file}`, "utf8"));

      expect(jobs.length).toBeGreaterThan(0);
      expect(
        jobs.filter((job) => job.timeout === undefined).map((job) => job.name)
      ).toEqual([]);
    }
  );
});

describe("the names scripts read", () => {
  // The PR gate reads this one (src/lib/pr-gate/snapshot.ts); a rename brings
  // back its wait for a preview.
  it("keeps the preview job's name", () => {
    expect(readFileSync(".github/workflows/deploy.yml", "utf8")).toContain(
      "name: Preview URL\n"
    );
  });
});

// A Jester reviews a change on the live feed's Episodes, and on the fixture's
// when the live ones don't have what it shows yet (#371's Recap).
describe("the preview job", () => {
  const job =
    /^ {2}preview:\n(?:(?: {4}.*)?\n)+/m.exec(
      readFileSync(".github/workflows/deploy.yml", "utf8")
    )?.[0] ?? "";
  const steps = job.split(/^(?= {6}- )/m);
  const script = (name: string) =>
    (
      steps
        .find((step) => step.includes(`- name: ${name}\n`))
        ?.split(/^ {8}run: \|\n/m)[1] ?? ""
    ).replace(/^ {10}/gm, "");

  // Runs a step's script with the shell functions in `fakes` in place of the
  // commands it calls, as GitHub runs it (`bash -e`), in a folder holding both
  // builds.
  const run = (
    name: string,
    fakes: string,
    env: { [name: string]: string }
  ) => {
    const dir = mkdtempSync(join(tmpdir(), "preview-"));
    try {
      for (const build of ["live", "fixture"]) {
        mkdirSync(join(dir, `out-${build}`));
        writeFileSync(join(dir, `out-${build}`, "which"), build);
      }
      const output = join(dir, "output");
      writeFileSync(output, "");
      const result = spawnSync(
        "bash",
        ["-e", "-c", `${fakes}\n${script(name)}`],
        {
          cwd: dir,
          encoding: "utf8",
          env: {
            ...process.env,
            ...env,
            GITHUB_OUTPUT: output,
            RUNNER_TEMP: dir,
          },
        }
      );
      return {
        status: result.status,
        stdout: result.stdout,
        output: readFileSync(output, "utf8"),
      };
    } finally {
      rmSync(dir, { recursive: true });
    }
  };

  const upload = (fakes: string, env = {}) =>
    run("Upload the preview versions", fakes, {
      CLOUDFLARE_API_TOKEN: "token",
      CLOUDFLARE_ACCOUNT_ID: "account",
      TURNSTILE_SECRET_KEY: "secret",
      PR: "7",
      HEAD_SHA: "0123456789abcdef",
      ...env,
    });
  // Made up, in the shape of wrangler's own line, as is every other answer the
  // fakes below give.
  const wrangler = `npx() {
  echo "wrangler given $(cat out/which): $*"
  echo "Version Preview Alias URL: https://$7-jesters-privilege-preview.example.workers.dev"
}`;

  it("builds the live feed's Episodes, then the fixture's, keeping each", () => {
    const builds = steps.filter((step) => step.includes("npm run build"));
    expect(
      builds.map((step) => [
        /^ {10}FEED: (\w+)$/m.exec(step)?.[1],
        /mv out (\S+)/.exec(step)?.[1],
      ])
    ).toEqual([
      ["live", "out-live"],
      ["fixture", "out-fixture"],
    ]);
    for (const step of builds) {
      expect(step).toContain("SITE_ENV: preview\n");
      expect(step).not.toContain("CLOUDFLARE_API_TOKEN");
    }
  });

  it("uploads each build at its own address", () => {
    const { status, stdout, output } = upload(wrangler);
    expect(stdout).toMatch(/given live: .*--preview-alias pr-7 /);
    expect(stdout).toMatch(/given fixture: .*--preview-alias pr-7-fixture /);
    expect(output).toBe(
      [
        "live=https://pr-7-jesters-privilege-preview.example.workers.dev",
        "fixture=https://pr-7-fixture-jesters-privilege-preview.example.workers.dev",
        "",
      ].join("\n")
    );
    expect(status).toBe(0);
  });

  it("fails when wrangler fails, prints no address, or has no credentials", () => {
    expect(upload("npx() { return 1; }").status).not.toBe(0);
    const silent = upload("npx() { echo uploaded; }");
    expect(silent.stdout).toContain(
      "::error::wrangler printed no preview URL for pr-7"
    );
    expect(silent.status).toBe(1);
    const keyless = upload(wrangler, { TURNSTILE_SECRET_KEY: "" });
    expect(keyless.stdout).not.toContain("wrangler given");
    expect(keyless.status).toBe(1);
  });

  // The PR gate reads the comment's first address
  // (src/lib/pr-gate/snapshot.ts).
  it("posts both addresses, the live feed's first", () => {
    const { status, stdout } = run(
      "Post the preview URLs on the pull request",
      'gh() { if [ "$1" = pr ]; then printf "%s" "$5"; fi; }',
      {
        LIVE: "https://pr-7-a.workers.dev",
        FIXTURE: "https://pr-7-fixture-a.workers.dev",
        PR: "7",
        HEAD_SHA: "0123456789abcdef",
        GITHUB_REPOSITORY: "o/r",
      }
    );
    expect(status).toBe(0);
    expect(stdout).toMatch(/^<!-- deploy-preview -->\n/);
    expect(stdout.match(/https:\S+/g)).toEqual([
      "https://pr-7-a.workers.dev",
      "https://pr-7-fixture-a.workers.dev",
    ]);
    expect(stdout).toContain("Built from 0123456789abcdef.");
  });
});

// The Worker's secrets go up with each production deploy, and only there: a
// preview without the ESV key answers "no key" (src/lib/passage.ts).
describe("the production deploy's Worker secrets", () => {
  const workflow = readFileSync(".github/workflows/deploy.yml", "utf8");
  const [, step = ""] = workflow.split("      - id: ship\n");
  const script = (
    /^ {8}run: \|\n((?: {10}.*\n)+)/m.exec(step)?.[1] ?? ""
  ).replace(/^ {10}/gm, "");

  // Runs the step as GitHub does (`bash -e`), with an npx that prints the
  // secrets file wrangler would upload.
  const ship = (secrets: { [name: string]: string }) => {
    const dir = mkdtempSync(join(tmpdir(), "ship-"));
    try {
      const { status, stdout } = spawnSync(
        "bash",
        [
          "-e",
          "-c",
          `npx() { echo "uploaded $(jq -c . "$RUNNER_TEMP/secrets.json")"; }\n${script}`,
        ],
        {
          encoding: "utf8",
          env: {
            ...process.env,
            TURNSTILE_SECRET_KEY: "turnstile",
            DEPLOY_DISPATCH_TOKEN: "dispatch",
            ESV_API_KEY: "esv",
            ...secrets,
            GITHUB_SHA: "0123456789abcdef",
            GITHUB_OUTPUT: join(dir, "output"),
            RUNNER_TEMP: dir,
          },
        }
      );
      const uploaded = /^uploaded (.*)$/m.exec(stdout)?.[1];
      return {
        status,
        warnings: stdout.match(/^::warning::\w+/gm) ?? [],
        uploaded:
          uploaded === undefined ? null : (JSON.parse(uploaded) as unknown),
      };
    } finally {
      rmSync(dir, { recursive: true });
    }
  };

  it("uploads each one", () => {
    expect(ship({})).toEqual({
      status: 0,
      warnings: [],
      uploaded: {
        TURNSTILE_SECRET_KEY: "turnstile",
        DEPLOY_DISPATCH_TOKEN: "dispatch",
        ESV_API_KEY: "esv",
      },
    });
    expect(step).toContain("ESV_API_KEY: ${{ secrets.ESV_API_KEY }}\n");
  });

  // wrangler keeps a secret the file leaves out, where an empty one would
  // replace it.
  it("leaves out one that isn't set, with a warning, and still deploys", () => {
    expect(ship({ ESV_API_KEY: "" })).toEqual({
      status: 0,
      warnings: ["::warning::ESV_API_KEY"],
      uploaded: {
        TURNSTILE_SECRET_KEY: "turnstile",
        DEPLOY_DISPATCH_TOKEN: "dispatch",
      },
    });
    expect(ship({ DEPLOY_DISPATCH_TOKEN: "" })).toEqual({
      status: 0,
      warnings: ["::warning::DEPLOY_DISPATCH_TOKEN"],
      uploaded: { TURNSTILE_SECRET_KEY: "turnstile", ESV_API_KEY: "esv" },
    });
  });

  it("stops without Turnstile's", () => {
    expect(ship({ TURNSTILE_SECRET_KEY: "" })).toMatchObject({
      status: 1,
      uploaded: null,
    });
  });

  it("hands the ESV key to no other step", () => {
    expect(workflow.match(/secrets\.ESV_API_KEY/g)).toHaveLength(1);
  });
});

// A saved Transcript or Recap publishes when Transcribe starts Deploy itself,
// not at the next feed check, which GitHub may run hours late (#298). Only a
// run that pushed one starts it.
describe("Transcribe's push", () => {
  const text = readFileSync(".github/workflows/transcribe.yml", "utf8");
  const script = (
    /^ {6}- name: Push to the transcripts branch\n(?: {8}.*\n)*? {8}run: \|\n((?: {10}.*\n|\n)+)/m.exec(
      text
    )?.[1] ?? ""
  ).replace(/^ {10}/gm, "");

  // Runs the step with git answering `diff --cached --quiet` with the given
  // exit code (1: something is staged), and returns what it wrote to
  // $GITHUB_OUTPUT.
  const run = (diffCode: number) => {
    const dir = mkdtempSync(join(tmpdir(), "transcribe-push-"));
    const output = join(dir, "output");
    writeFileSync(output, "");
    const result = spawnSync(
      "bash",
      [
        "-e",
        "-c",
        `git() { echo "git $*"; if [ "$1" = diff ]; then return ${diffCode}; fi; }
${script}`,
      ],
      {
        encoding: "utf8",
        env: {
          ...process.env,
          TRANSCRIPTS_DIR: dir,
          GITHUB_OUTPUT: output,
          GITHUB_RUN_ID: "1",
        },
      }
    );
    const written = readFileSync(output, "utf8");
    rmSync(dir, { recursive: true });
    return { result, output: written };
  };

  it("says it pushed after pushing a Transcript", () => {
    const { result, output } = run(1);
    expect(result.stdout).toContain("git push origin transcripts");
    expect(result.status).toBe(0);
    expect(output).toBe("pushed=true\n");
  });

  it("says nothing when there was nothing to push", () => {
    const { result, output } = run(0);
    expect(result.stdout).not.toContain("git push");
    expect(result.status).toBe(0);
    expect(output).toBe("");
  });

  const steps = text.split(/^(?= {6}- )/m);
  const stepWith = (part: string) =>
    steps.find((step) => step.includes(part)) ?? "";
  const conditionOf = (step: string) =>
    /^ {8}if: (?:>-\n)?((?: {10}.*\n)+|.*\n)/m
      .exec(step)?.[1]
      ?.replace(/\s+/g, " ")
      .trim();

  // Every call the Episode writer makes costs money (#359).
  it("gives the Anthropic key to the Episode writer's step alone, and never on a pull request", () => {
    const writer = stepWith("npm run episode-writer");
    expect(steps.filter((step) => step.includes("secrets.ANTHROPIC"))).toEqual([
      writer,
    ]);
    expect(writer).toContain(
      "ANTHROPIC_API_KEY: ${{ github.event_name != 'pull_request' && secrets.ANTHROPIC_API_KEY || '' }}\n"
    );
    expect(writer).toContain(
      "PULL_REQUEST: ${{ github.event_name == 'pull_request' }}\n"
    );
  });

  // The writer checks each Scripture Margin note with the ESV API (#364), which
  // a pull request's run, asking Claude nothing, has no notes for.
  it("gives the ESV key to the Episode writer's step alone, and never on a pull request", () => {
    const writer = stepWith("npm run episode-writer");
    expect(steps.filter((step) => step.includes("secrets.ESV"))).toEqual([
      writer,
    ]);
    expect(writer).toContain(
      "ESV_API_KEY: ${{ github.event_name != 'pull_request' && secrets.ESV_API_KEY || '' }}\n"
    );
  });

  // It opens the issue for a piece given up after its last try (#367).
  it("lets the Episode writer's step open an issue, but never on a pull request", () => {
    expect(stepWith("npm run episode-writer")).toContain(
      "GH_TOKEN: ${{ github.event_name != 'pull_request' && github.token || '' }}\n"
    );
    const [, permissions = ""] =
      /^ {4}permissions:\n((?: {6}.*\n)+)/m.exec(text) ?? [];
    expect(permissions.match(/^ {6}[a-z].*$/gm)).toEqual([
      "      contents: write",
      "      actions: write",
      "      issues: write",
    ]);
  });

  // With nothing to transcribe, the plan ends the Whisper steps but not these;
  // without the branch's checkout there is nowhere to write.
  it("writes and pushes whether or not there was anything to transcribe, if the branch was checked out", () => {
    expect(conditionOf(stepWith("npm run episode-writer"))).toBe(
      "\"!cancelled() && steps.branch.outcome == 'success'\""
    );
    expect(conditionOf(stepWith("git push origin transcripts"))).toBe(
      "!cancelled() && github.event_name != 'pull_request' && steps.branch.outcome == 'success'"
    );
    expect(stepWith("id: branch")).toContain("git worktree add");
  });

  // The step that starts Deploy, from its `- name:` to the next step.
  const dispatch = stepWith("gh workflow run deploy.yml");

  it("starts a production Deploy", () => {
    expect(dispatch).toMatch(/^ {10}gh workflow run deploy\.yml --ref main$/m);
  });

  it("starts it only after a push, and never from a pull request", () => {
    expect(conditionOf(dispatch)).toBe(
      "github.event_name != 'pull_request' && steps.push.outputs.pushed == 'true'"
    );
  });
});

// The guard's trial asks the ESV API with the repository's key (retro of
// #364): only someone with write access can start it, and only its one step
// that runs the script gets the key, which prints no passage's text
// (tests/unit/lib/try-margin-notes.test.ts).
describe("Try the Margin notes guard", () => {
  const text = readFileSync(".github/workflows/try-margin-notes.yml", "utf8");
  // Each step, the header's comments left out.
  const steps = text.slice(text.indexOf("\njobs:")).split(/^(?= {6}- )/m);

  // Each event the workflow starts on.
  const triggers = (workflow: string) =>
    [
      ...(/^on:\n((?: {2}.*\n|\n)+?)(?=\S)/m
        .exec(workflow)?.[1]
        ?.matchAll(/^ {2}(\w+):/gm) ?? []),
    ].map((found) => found[1]);

  it("reads the events a workflow starts on", () => {
    expect(
      triggers(
        "on:\n  push:\n    branches: [main]\n  workflow_dispatch:\n\njobs:\n"
      )
    ).toEqual(["push", "workflow_dispatch"]);
  });

  // Only on main's code: a run on another ref would give the key to whatever
  // that branch's script does.
  it("starts only from Run workflow, and runs only on main", () => {
    expect(triggers(text)).toEqual(["workflow_dispatch"]);
    expect(text).toContain("    if: github.ref == 'refs/heads/main'\n");
  });

  it("gives the ESV key to the step that runs the script alone", () => {
    const tried = steps.filter((step) =>
      step.includes("npm run try-margin-notes")
    );
    expect(tried).toHaveLength(1);
    expect(steps.filter((step) => step.includes("secrets."))).toEqual(tried);
    expect(tried[0]).toContain("ESV_API_KEY: ${{ secrets.ESV_API_KEY }}\n");
  });
});

// Nightly's report opens an issue only for a job it needs; one left out fails
// in the Actions tab, where nobody looks (#178).
describe("Nightly's failure report", () => {
  it("needs every job that runs on schedule", () => {
    const jobs = jobsIn(readFileSync(".github/workflows/nightly.yml", "utf8"));
    const report = jobs.find((job) => job.name === "report");
    const scheduled = jobs.filter(
      (job) =>
        job.name !== "report" &&
        job.condition !== "github.event_name == 'pull_request'"
    );

    expect([...(report?.needs ?? [])].sort()).toEqual(
      scheduled.map((job) => job.name).sort()
    );
  });
});

// pr-status knows the gate's job by the name GitHub lists, to pass one a newer
// run cancelled (#330), so a rename would fail every such PR again.
describe("GATE_JOB", () => {
  it("is the PR gate workflow's job name", () => {
    const workflow = readFileSync(".github/workflows/pr-gate.yml", "utf8");
    const name = /^ {2}check:\n(?: {4}#.*\n)* {4}name: (.+)$/m.exec(
      workflow
    )?.[1];
    expect(name).toBe(GATE_JOB);
  });
});

// #276's gate went red on one dropped `gh pr view` and needed a manual rerun.
describe("pr-gate.yml's check step", () => {
  const text = readFileSync(".github/workflows/pr-gate.yml", "utf8");
  // The `run: |` block that runs the check, wherever it sits in the job.
  const block =
    [...text.matchAll(/^ {6}- run: \|\n((?: {10}.*\n)+)/gm)]
      .map((match) => match[1] ?? "")
      .find((body) => body.includes("pr-gate-check.ts")) ?? "";
  const script = block.replace(/^ {10}/gm, "");

  // Runs the step with npx answering each call with the next exit code.
  const run = (codes: number[]) =>
    spawnSync(
      "bash",
      [
        "-e",
        "-c",
        `codes=(${codes.join(" ")}); calls=0
npx() { echo "call $calls"; local code=\${codes[$calls]}; calls=$((calls + 1)); return "$code"; }
sleep() { :; }
${script}`,
      ],
      { encoding: "utf8", env: { ...process.env, PR: "1" } }
    );

  it("names the check it runs", () => {
    expect(script).toContain('npx tsx scripts/pr-gate-check.ts "$PR"');
  });

  it("tries once more when a read failed, and passes if that one does", () => {
    const result = run([1, 0]);
    expect(result.stdout).toContain("call 1");
    expect(result.stdout).toContain("::warning::The PR gate check failed");
    expect(result.status).toBe(0);
  });

  it("fails when the second try's read fails too", () => {
    expect(run([1, 1]).status).toBe(1);
  });

  it.each([0, 2])("runs the check once when it exits %i", (code) => {
    const result = run([code]);
    expect(result.stdout).not.toContain("call 1");
    expect(result.status).toBe(code);
  });
});
