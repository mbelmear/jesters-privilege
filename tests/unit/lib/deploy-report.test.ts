import { readFileSync } from "node:fs";
import {
  DEPLOY_JOB,
  FEED_CHECK_JOB,
  RELEASE_JOB,
  REPORTED_JOBS,
  START_TRANSCRIBE_JOB,
  deployFailures,
  deployReport,
  feedCheckPassed,
  feedCheckReport,
  releaseReport,
  startTranscribeReport,
} from "@/lib/deploy-report";

const RUN = "https://github.com/mbelmear/jesters-privilege/actions/runs/1";

describe("deployFailures", () => {
  it("names the smoke check that failed", () => {
    expect(
      deployFailures(
        [
          "2026-11-06T03:00:48.6807186Z Run scripts/smoke-check.sh abc",
          "2026-11-06T03:01:48.6807186Z Smoke check failed: http_redirects_to_https",
          "2026-11-06T03:01:48.6900000Z ##[error]Process completed with exit code 1.",
        ].join("\n")
      )
    ).toEqual(["Smoke check failed: http_redirects_to_https"]);
  });

  it("reads an error through the log's terminal colors, once each", () => {
    const line =
      "2026-11-06T03:00:00.0000000Z ##[error]\u001b[31mThe build needs a Turnstile key\u001b[39m";
    expect(deployFailures(`${line}\n${line}`)).toEqual([
      "The build needs a Turnstile key",
    ]);
  });

  it("finds none in a log that only gives an exit code", () => {
    expect(
      deployFailures(
        "2026-11-06T03:00:00.0000000Z ##[error]Process completed with exit code 1."
      )
    ).toEqual([]);
  });
});

describe("deployReport", () => {
  it("links the run, lists the failures, and says what is live", () => {
    const report = deployReport(RUN, "Z Smoke check failed: home_page_serves");
    expect(report).toContain(`The production deploy failed: ${RUN}`);
    expect(report).toContain("- Smoke check failed: home_page_serves");
    expect(report).toContain("what the site is serving");
    expect(report).toContain("last good deploy stays live");
  });

  it("says so when the logs name no failure", () => {
    expect(deployReport(RUN, "")).toContain("No failure is named");
  });
});

describe("feedCheckReport", () => {
  it("links the run, names the cause, and says what a red feed check means", () => {
    const report = feedCheckReport(
      RUN,
      "2026-11-04T19:45:00.0000000Z ##[error]Feed check failed, so the live site stays as it is: Build manifest is missing episodeListenLinks"
    );
    expect(report).toContain(`The feed check failed: ${RUN}`);
    expect(report).toContain(
      "- Feed check failed, so the live site stays as it is: Build manifest is missing episodeListenLinks"
    );
    expect(report).toContain(
      "no new Episode, Episode Listen link, or Transcript deploys"
    );
    expect(report).toContain("the live site stays as it is.");
    expect(report).toContain("closes itself once a feed check passes");
  });

  it("says a scheduled check that only found the Worker stopped still deploys", () => {
    const report = feedCheckReport(
      RUN,
      "2026-11-26T15:20:00.0000000Z ##[error]No feed check started by the Worker has run in the last 3 hours (the newest was at 2026-11-26T11:00:02Z), so a new Episode waits for GitHub's schedule."
    );
    expect(report).toContain(
      "- No feed check started by the Worker has run in the last 3 hours"
    );
    expect(report).toContain(
      "One that only found the Worker has stopped starting feed checks still deploys what it found"
    );
  });

  it("says so when the logs name no failure", () => {
    expect(feedCheckReport(RUN, "")).toContain("No failure is named");
  });
});

describe("startTranscribeReport", () => {
  it("links the run, names the cause, and says how to get the Transcript", () => {
    // Made up in a job log's format: the error a refused dispatch might print.
    const report = startTranscribeReport(
      RUN,
      "2026-11-27T10:05:00.0000000Z ##[error]HTTP 403: Resource not accessible by integration"
    );
    expect(report).toContain(
      `Deploy shipped a new Episode but couldn't start Transcribe: ${RUN}`
    );
    expect(report).toContain(
      "- HTTP 403: Resource not accessible by integration"
    );
    expect(report).toContain("press Run workflow on Transcribe");
    expect(report).toContain("Close this once Transcribe has run.");
  });
});

describe("releaseReport", () => {
  it("links the run, names the cause, and says how to release the version", () => {
    // The step's error is made up, in the shape src/lib/release.ts prints.
    const report = releaseReport(
      RUN,
      "2026-12-28T23:38:31.0000000Z ##[error]Couldn't release v1.14.5 at 8501932: Command failed: gh release create v1.14.5 HTTP 502: Bad Gateway"
    );
    expect(report).toContain(`A merged version wasn't released: ${RUN}`);
    expect(report).toContain("- Couldn't release v1.14.5 at 8501932");
    expect(report).toContain("HTTP 502: Bad Gateway");
    expect(report).toContain('Rerun the run\'s "Release the version" job');
  });
});

describe("feedCheckPassed", () => {
  it("links the run that passed", () => {
    expect(feedCheckPassed(RUN)).toBe(`A feed check passed: ${RUN}`);
  });
});

describe("REPORTED_JOBS", () => {
  it.each([
    [
      "Deploy to production",
      "Production deploy is failing",
      "The production deploy failed",
    ],
    ["Feed check", "Feed check is failing", "The feed check failed"],
    [
      "Start Transcribe",
      "Transcribe wasn't started for a new Episode",
      "Deploy shipped a new Episode but couldn't start Transcribe",
    ],
    [
      "Release the version",
      "A version wasn't released",
      "A merged version wasn't released",
    ],
  ])("gives %s its own title and report", (job, title, headline) => {
    const reported = REPORTED_JOBS.find((entry) => entry.job === job);
    expect(reported?.title).toBe(title);
    expect(reported?.report(RUN, "")).toContain(headline);
  });
});

// A rename in either file would silently stop every report.
describe("the workflows it reads", () => {
  it("names the reported jobs and workflow as they are written", () => {
    const deploy = readFileSync(".github/workflows/deploy.yml", "utf8");
    expect(deploy).toContain(`name: ${DEPLOY_JOB}\n`);
    expect(deploy).toContain(`name: ${FEED_CHECK_JOB}\n`);
    expect(deploy).toContain(`name: ${START_TRANSCRIBE_JOB}\n`);
    expect(deploy).toContain(`name: ${RELEASE_JOB}\n`);
    expect(deploy).toMatch(/^name: Deploy$/m);
    const report = readFileSync(".github/workflows/deploy-report.yml", "utf8");
    expect(report).toContain("workflows: [Deploy]");
    // A run where the feed check passes and nothing deploys ends in success,
    // and the report job has to run for it, or the feed check's issue never
    // closes. The Worker's runs count too
    // (tests/unit/scripts/feed-check-workflows.test.ts).
    expect(report).toMatch(
      /conclusion == 'success' &&\s+\(?github\.event\.workflow_run\.event == 'schedule'/
    );
  });
});
