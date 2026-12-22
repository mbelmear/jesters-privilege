import { execFileSync } from "node:child_process";
import { Disconnected } from "@/lib/pr-gate/github";
import { ghExit, ghGitHub, sayUnlessGh } from "../../../scripts/pr-gate-github";
import {
  fakeGh,
  madeUp,
  recorded,
  type GhAnswer,
  type GhCall,
} from "../../fake-gh";
import { ghFailed } from "../../gh-failed";

// No test here can reach GitHub (tests/fake-gh.ts). Recorded answers are from
// gh 2.103.3; a made-up one is in the shape gh, or the code's --jq, gives.
jest.mock("node:child_process", () => ({ execFileSync: jest.fn() }));

let answer: (args: readonly string[]) => GhAnswer = () => madeUp("");
let fake: GhCall[] = [];
const calls = () => fake.map((call) => call.args);
const stdios = () => fake.map((call) => call.stdio);

beforeEach(() => {
  fake = fakeGh(execFileSync, (args) => answer(args));
});

// gh exiting non-zero, as execFileSync throws it (tests/gh-failed.ts).
const exited = (status: number, stderr: string, stdout = "") =>
  ghFailed({ command: "gh pr checks", status, stderr, stdout });

describe("the gh GitHub", () => {
  it("reads a PR's state, branch and head in one call", () => {
    // Recorded: PR #256 on 2026-11-20, while still open (it merged that day).
    answer = () =>
      recorded(
        "2026-11-20",
        "pr view 256 --json=state,headRefName,headRefOid --jq=[.state, .headRefName, .headRefOid] | @tsv",
        "OPEN\tepisode-visit\t5c8068b2027589f957bc1f5a201e182b30c90038\n"
      );

    expect(ghGitHub.pullRequest(256)).toEqual({
      state: "OPEN",
      branch: "episode-visit",
      head: "5c8068b2027589f957bc1f5a201e182b30c90038",
    });
    expect(calls()).toEqual([
      [
        "pr",
        "view",
        "256",
        "--json=state,headRefName,headRefOid",
        "--jq=[.state, .headRefName, .headRefOid] | @tsv",
      ],
    ]);
  });

  it("reads the head alone, saying a dropped connection apart", () => {
    answer = () =>
      recorded(
        "2026-12-08",
        "pr view 323 --json=headRefOid --jq=.headRefOid",
        "774be7bb4b260fbb48573e80b7ca96d28e945c95\n"
      );
    expect(ghGitHub.head(323)).toBe("774be7bb4b260fbb48573e80b7ca96d28e945c95");
    expect(calls()).toEqual([
      ["pr", "view", "323", "--json=headRefOid", "--jq=.headRefOid"],
    ]);

    // Made up, in gh's wording.
    answer = () => {
      throw exited(1, "error connecting to api.github.com\n");
    };
    expect(() => ghGitHub.head(323)).toThrow(Disconnected);

    // Made up.
    answer = () => {
      throw exited(1, "HTTP 502\n");
    };
    expect(() => ghGitHub.head(323)).toThrow(
      "gh pr view 323 --json=headRefOid: HTTP 502"
    );
  });

  describe("checks", () => {
    // Recorded: PR #256, cut to two rows.
    const SAMPLE =
      "Playwright (Chromium, WebKit)\tpass\thttps://github.com/mbelmear/jesters-privilege/actions/runs/44780476936/job/136442437798\t\nPreview URL\tpass\thttps://github.com/mbelmear/jesters-privilege/actions/runs/44780476877/job/136441635231\t\n";

    it("reads each check's name, bucket and link", () => {
      answer = () =>
        recorded(
          "2026-12-12",
          "pr checks 256 --json=name,bucket,link,description --jq=.[] | [.name, .bucket, .link, .description] | @tsv",
          SAMPLE
        );

      expect(ghGitHub.checks(256)).toEqual([
        {
          name: "Playwright (Chromium, WebKit)",
          state: "pass",
          link: "https://github.com/mbelmear/jesters-privilege/actions/runs/44780476936/job/136442437798",
        },
        {
          name: "Preview URL",
          state: "pass",
          link: "https://github.com/mbelmear/jesters-privilege/actions/runs/44780476877/job/136441635231",
        },
      ]);
      expect(calls()).toEqual([
        [
          "pr",
          "checks",
          "256",
          "--json=name,bucket,link,description",
          "--jq=.[] | [.name, .bucket, .link, .description] | @tsv",
        ],
      ]);
    });

    it("reads a status's description, which a job hasn't", () => {
      // Recorded: PR #327, cut to two rows.
      answer = () =>
        recorded(
          "2026-12-12",
          "pr checks 327 --json=name,bucket,link,description --jq=.[] | [.name, .bucket, .link, .description] | @tsv",
          "Lint workflows\tpass\thttps://github.com/mbelmear/jesters-privilege/actions/runs/49037678472/job/150836318996\t\nPR gate\tpass\thttps://github.com/mbelmear/jesters-privilege/actions/runs/49038327497\tReviewed at b54ffc0; closes only what it names; first-screen cost shown or not needed\n"
        );

      expect(ghGitHub.checks(327)).toEqual([
        {
          name: "Lint workflows",
          state: "pass",
          link: "https://github.com/mbelmear/jesters-privilege/actions/runs/49037678472/job/150836318996",
        },
        {
          name: "PR gate",
          state: "pass",
          link: "https://github.com/mbelmear/jesters-privilege/actions/runs/49038327497",
          description:
            "Reviewed at b54ffc0; closes only what it names; first-screen cost shown or not needed",
        },
      ]);
    });

    it("reads them when gh exits as pending or failed", () => {
      // Made up: the exit code; the rows are SAMPLE's.
      answer = () => {
        throw exited(8, "", SAMPLE);
      };

      expect(ghGitHub.checks(256)).toHaveLength(2);
    });

    it("are none before CI starts", () => {
      // Made up: no PR here has run without checks to record, in gh's wording.
      answer = () => {
        throw exited(1, "no checks reported on the 'ticket' branch\n");
      };

      expect(ghGitHub.checks(256)).toEqual([]);
    });

    // Made up: one error per pattern a dropped connection shows.
    it.each([
      "error connecting to api.github.com",
      'Post "https://api.github.com/graphql": dial tcp: lookup api.github.com: no such host',
      "read: connection reset by peer",
      "net/http: TLS handshake timeout",
      "unexpected EOF",
    ])("say a dropped connection apart: %s", (stderr) => {
      answer = () => {
        throw exited(1, `${stderr}\n`);
      };

      expect(() => ghGitHub.checks(256)).toThrow(Disconnected);
    });

    it("say gh's error, or its own when gh printed none", () => {
      // Made up.
      answer = () => {
        throw exited(1, "");
      };

      expect(() => ghGitHub.checks(256)).toThrow(
        "gh pr checks 256: Command failed: gh pr checks"
      );
    });

    it("pass any other error on", () => {
      // Recorded: gh pr checks 99999 (gh 2.103.3, 2026-11-20).
      answer = () => {
        throw exited(
          1,
          "GraphQL: Could not resolve to a PullRequest with the number of 99999.\n"
        );
      };

      // gh's error is kept from printing, so the error thrown says it.
      expect(() => ghGitHub.checks(99999)).toThrow(
        "gh pr checks 99999: GraphQL: Could not resolve to a PullRequest with the number of 99999."
      );
    });
  });

  it("says gh's error when it can't read the comments", () => {
    // Recorded: gh pr view 99999 --json comments (gh 2.103.3, 2026-11-20).
    answer = () => {
      throw exited(
        1,
        "GraphQL: Could not resolve to a PullRequest with the number of 99999. (repository.pullRequest)\n"
      );
    };

    // Kept from printing, as the comments are polled, so the error thrown says
    // it.
    expect(() => ghGitHub.comments(99999)).toThrow(
      "gh pr view 99999 --json=comments: GraphQL: Could not resolve to a PullRequest with the number of 99999. (repository.pullRequest)"
    );
  });

  it("reads each comment's body, its author's association and when it was posted", () => {
    // Recorded: PR #221 (gh 2.103.3), its first comment cut short.
    answer = () =>
      recorded(
        "2026-12-12",
        "pr view 221 --json=comments --jq=[.comments[] | {body, association: .authorAssociation, createdAt}]",
        '[{"association":"OWNER","body":"For the Jester, on the preview: open `/styleguide`.","createdAt":"2026-11-13T21:35:44Z"},{"association":"NONE","body":"\\u003c!-- deploy-preview --\\u003e\\n**Preview:** https://pr-221-jesters-privilege.jestersprivilege.workers.dev\\n\\nBuilt from fba0575902521d377b4b061cf1af908a600002ae. This comment updates on every push.","createdAt":"2026-11-13T21:37:05Z"},{"association":"OWNER","body":"Code review: passed at fba0575902521d377b4b061cf1af908a600002ae","createdAt":"2026-11-13T21:52:55Z"}]\n'
      );

    expect(ghGitHub.comments(221)).toEqual([
      {
        association: "OWNER",
        body: "For the Jester, on the preview: open `/styleguide`.",
        createdAt: "2026-11-13T21:35:44Z",
      },
      {
        association: "NONE",
        body: "<!-- deploy-preview -->\n**Preview:** https://pr-221-jesters-privilege.jestersprivilege.workers.dev\n\nBuilt from fba0575902521d377b4b061cf1af908a600002ae. This comment updates on every push.",
        createdAt: "2026-11-13T21:37:05Z",
      },
      {
        association: "OWNER",
        body: "Code review: passed at fba0575902521d377b4b061cf1af908a600002ae",
        createdAt: "2026-11-13T21:52:55Z",
      },
    ]);
    expect(calls()).toEqual([
      [
        "pr",
        "view",
        "221",
        "--json=comments",
        "--jq=[.comments[] | {body, association: .authorAssociation, createdAt}]",
      ],
    ]);
  });

  it("refuses a comment shape it doesn't know, rather than read nothing", () => {
    // Made up: a comment without its association.
    answer = () => madeUp('[{"body":"Code review: passed at abc"}]\n');

    expect(() => ghGitHub.comments(7)).toThrow(
      "gh pr view gave association as undefined"
    );
  });

  it("refuses an answer that isn't a list, rather than read no comments", () => {
    // Made up.
    answer = () => madeUp('{"comments":[]}\n');

    expect(() => ghGitHub.comments(7)).toThrow(
      'gh pr view gave comments as {"comments":[]}'
    );
  });

  it("refuses an association it doesn't know, rather than guess who wrote it", () => {
    // Made up.
    answer = () =>
      madeUp(
        '[{"association":"MAINTAINER","body":"Code review: passed at abc"}]\n'
      );

    expect(() => ghGitHub.comments(7)).toThrow(
      'gh pr view gave association as "MAINTAINER"'
    );
  });

  // Its output, the status as JSON, is kept from the run's log; its errors
  // print.
  it("sets the PR gate status on a commit", () => {
    ghGitHub.setStatus("fba0575902521d377b4b061cf1af908a600002ae", {
      state: "failure",
      description: "Refusing to merge #7: head is abc",
      targetUrl: "https://github.com/o/r/actions/runs/1",
    });

    expect(calls()).toEqual([
      [
        "api",
        "--method=POST",
        "repos/{owner}/{repo}/statuses/fba0575902521d377b4b061cf1af908a600002ae",
        "-f",
        "state=failure",
        "-f",
        "context=PR gate",
        "-f",
        "description=Refusing to merge #7: head is abc",
        "-f",
        "target_url=https://github.com/o/r/actions/runs/1",
      ],
    ]);
    expect(stdios()).toEqual([undefined]);
  });

  describe("contents", () => {
    // Recorded: PR #213 (gh 2.103.3, 2026-11-20), cut to its first 120
    // characters of body, two commits and two files. gh cuts a long first
    // line with "…", which then also opens the body ("merge's re…",
    // "…fusal tested").
    const SAMPLE = JSON.stringify({
      body: 'From the retro of #158. #211\'s evidence carried the line "Fix" + "#209 before #145", and GitHub shut #209 when #211 merg',
      closingIssuesReferences: [],
      commits: [
        {
          authoredDate: "2026-11-12T01:00:12Z",
          committedDate: "2026-11-12T01:00:12Z",
          messageBody:
            '#211\'s evidence said "Fix #209 before #145.", and GitHub closed #209 when\n#211 merged.\n\nCo-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>',
          messageHeadline:
            "merge and mark-ready refuse a PR that would close an unnamed issue",
          oid: "fa6a670359ebcfadd936611cfced02ee9a747f8f",
        },
        {
          authoredDate: "2026-11-12T01:03:03Z",
          committedDate: "2026-11-12T01:03:03Z",
          messageBody:
            "…fusal tested\n\n- A PR with no body reads as an empty first line.",
          messageHeadline:
            "Review fixes: GitHub's answer as it is, a PR with no body, merge's re…",
          oid: "1984b9a300c34417cc5960157fad4010c7fffff6",
        },
      ],
      files: [
        {
          path: "docs/testing.md",
          additions: 1,
          deletions: 1,
          changeType: "MODIFIED",
        },
        {
          path: "scripts/closing-issues.sh",
          additions: 32,
          deletions: 0,
          changeType: "ADDED",
        },
      ],
      title:
        "merge and mark-ready refuse a PR that would close an unnamed issue",
    });

    it("reads a PR's text, what it closes, its commit messages and its files in one call", () => {
      answer = () =>
        recorded(
          "2026-11-20",
          "pr view 213 --json=title,body,closingIssuesReferences,commits,files",
          SAMPLE
        );

      expect(ghGitHub.contents(213)).toEqual({
        title:
          "merge and mark-ready refuse a PR that would close an unnamed issue",
        body: 'From the retro of #158. #211\'s evidence carried the line "Fix" + "#209 before #145", and GitHub shut #209 when #211 merg',
        closingIssues: [],
        commitMessages: [
          'merge and mark-ready refuse a PR that would close an unnamed issue\n#211\'s evidence said "Fix #209 before #145.", and GitHub closed #209 when\n#211 merged.\n\nCo-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>',
          "Review fixes: GitHub's answer as it is, a PR with no body, merge's refusal tested\n\n- A PR with no body reads as an empty first line.",
        ],
        files: ["docs/testing.md", "scripts/closing-issues.sh"],
      });
      expect(calls()).toEqual([
        [
          "pr",
          "view",
          "213",
          "--json=title,body,closingIssuesReferences,commits,files",
        ],
      ]);
    });

    it("reads what a PR closes, and a missing body as empty", () => {
      // Made up: #211's closing reference, cut to its number, and no body.
      answer = () =>
        madeUp(
          JSON.stringify({
            title: "A fix (#158)",
            body: null,
            closingIssuesReferences: [{ number: 158 }, { number: 209 }],
            commits: [],
            files: [],
          })
        );

      expect(ghGitHub.contents(211)).toMatchObject({
        body: "",
        closingIssues: [158, 209],
      });
    });
    it("refuses a shape it doesn't know, rather than read nothing", () => {
      // Made up: a closing reference without its number.
      answer = () =>
        madeUp(
          JSON.stringify({
            title: "A fix",
            body: "",
            closingIssuesReferences: [{ id: "I_1" }],
            commits: [],
            files: [],
          })
        );

      expect(() => ghGitHub.contents(211)).toThrow(
        "gh pr view gave number as undefined"
      );
    });
  });

  // gh prints the URL of what it changed, as mark-ready.sh's gh calls did.
  it("posts a comment, printing its URL", () => {
    ghGitHub.comment(256, "Code review: passed at abc");

    expect(calls()).toEqual([
      ["pr", "comment", "256", "--body=Code review: passed at abc"],
    ]);
    expect(stdios()).toEqual([["ignore", "inherit", "inherit"]]);
  });

  // review-passed.sh ended with gh's own exit code when gh pr comment
  // failed, adding nothing to the error gh printed.
  describe("a failed gh", () => {
    // Made up in gh's format: an auth failure's exit code and message.
    const unauthenticated = () =>
      exited(4, "To get started with GitHub CLI, please run:  gh auth login");
    const unknownState = new Error(
      "gh pr view gave #7 an unknown state: DRAFT\nmore"
    );

    it("gives gh's exit code, and none for any other error", () => {
      expect(ghExit(unauthenticated())).toBe(4);
      expect(ghExit(unknownState)).toBeUndefined();
    });

    it("leaves gh's error to gh, and says any other by its first line", () => {
      const said: string[] = [];
      sayUnlessGh(unauthenticated(), (line) => said.push(line));
      sayUnlessGh(unknownState, (line) => said.push(line));

      expect(said).toEqual(["gh pr view gave #7 an unknown state: DRAFT"]);
    });
  });

  it("adds a label, printing the PR's URL", () => {
    ghGitHub.addLabel(256, "ready-for-human");

    expect(calls()).toEqual([
      ["pr", "edit", "256", "--add-label=ready-for-human"],
    ]);
    expect(stdios()).toEqual([["ignore", "inherit", "inherit"]]);
  });

  it("reads a job's log through the jobs API", () => {
    // Made up.
    answer = () => madeUp("##[error]the cause\n");

    expect(ghGitHub.jobLog("o/r", "42")).toBe("##[error]the cause\n");
    expect(calls()).toEqual([
      ["api", "--allow-escape-sequences", "repos/o/r/actions/jobs/42/logs"],
    ]);
  });

  describe("gateRun", () => {
    const HEAD = "d5fdd3efc739b73b857540b88b2455697fd96d25";

    it("reads the gate's newest run on a head", () => {
      // Recorded: PR #309's head, whose gate GitHub refused to start.
      answer = () =>
        recorded(
          "2026-12-07",
          "api -X GET repos/{owner}/{repo}/actions/workflows/pr-gate.yml/runs -f head_sha=d5fdd3efc739b73b857540b88b2455697fd96d25 -f per_page=1 --jq=.workflow_runs[] | [.conclusion // .status, .html_url] | @tsv",
          "startup_failure\thttps://github.com/mbelmear/jesters-privilege/actions/runs/47699374967\n"
        );

      expect(ghGitHub.gateRun(HEAD)).toEqual({
        state: "startup_failure",
        link: "https://github.com/mbelmear/jesters-privilege/actions/runs/47699374967",
      });
      expect(calls()).toEqual([
        [
          "api",
          "-X",
          "GET",
          "repos/{owner}/{repo}/actions/workflows/pr-gate.yml/runs",
          "-f",
          `head_sha=${HEAD}`,
          "-f",
          "per_page=1",
          "--jq=.workflow_runs[] | [.conclusion // .status, .html_url] | @tsv",
        ],
      ]);
    });

    it("is none on a head it never ran on", () => {
      // Recorded: this head, which no PR has.
      answer = () =>
        recorded(
          "2026-12-07",
          "api -X GET repos/{owner}/{repo}/actions/workflows/pr-gate.yml/runs -f head_sha=0000000000000000000000000000000000000001 -f per_page=1 --jq=.workflow_runs[] | [.conclusion // .status, .html_url] | @tsv",
          ""
        );

      expect(
        ghGitHub.gateRun("0000000000000000000000000000000000000001")
      ).toBeUndefined();
    });
  });

  describe("gateStatusNow", () => {
    it("reads when the gate's status on a head was last set, and to what", () => {
      // Recorded: PR #327's head.
      answer = () =>
        recorded(
          "2026-12-22",
          'api repos/{owner}/{repo}/commits/b54ffc0de0ca1823b857f38e1fa018fc40f12fd6/status --jq=.statuses[] | select(.context == "PR gate") | [.state, .updated_at, .description] | @tsv',
          "success\t2026-12-12T23:08:26Z\tReviewed at b54ffc0; closes only what it names; first-screen cost shown or not needed\n"
        );

      expect(
        ghGitHub.gateStatusNow("b54ffc0de0ca1823b857f38e1fa018fc40f12fd6")
      ).toEqual({
        state: "success",
        setAt: "2026-12-12T23:08:26Z",
        description:
          "Reviewed at b54ffc0; closes only what it names; first-screen cost shown or not needed",
      });
      expect(calls()).toEqual([
        [
          "api",
          "repos/{owner}/{repo}/commits/b54ffc0de0ca1823b857f38e1fa018fc40f12fd6/status",
          '--jq=.statuses[] | select(.context == "PR gate") | [.state, .updated_at, .description] | @tsv',
        ],
      ]);
    });

    it("says gh's error when it can't read the status", () => {
      // Recorded with gh 2.103.3 on 2026-12-12:
      // gh api repos/{owner}/{repo}/commits/no-such-ref/status
      answer = () => {
        throw exited(1, "gh: Ref not found (HTTP 404)\n");
      };

      // Kept from printing, as it's polled, so the error thrown says it.
      expect(() => ghGitHub.gateStatusNow("no-such-ref")).toThrow(
        "gh api repos/{owner}/{repo}/commits/no-such-ref/status: gh: Ref not found (HTTP 404)"
      );
    });

    it("refuses a state the gate never sets", () => {
      // Made up: GitHub has "error", which the gate doesn't use.
      answer = () => madeUp("error\t2026-12-12T23:08:26Z\tBroken\n");

      expect(() => ghGitHub.gateStatusNow("abc")).toThrow(
        "gh api gave PR gate's status an unknown state: error"
      );
    });

    it("is none on a head with no gate status", () => {
      // Recorded: main's head 7dc64ea, which has no statuses.
      answer = () =>
        recorded(
          "2026-12-22",
          'api repos/{owner}/{repo}/commits/7dc64ea/status --jq=.statuses[] | select(.context == "PR gate") | [.state, .updated_at, .description] | @tsv',
          ""
        );

      expect(ghGitHub.gateStatusNow("7dc64ea")).toBeUndefined();
    });
  });

  it("reads how main's head last ran a check", () => {
    // Made up.
    answer = () => madeUp("failure\n");

    expect(ghGitHub.mainCheck("Lint workflows")).toBe("failure");
    expect(calls()).toEqual([
      [
        "api",
        "-X",
        "GET",
        "repos/{owner}/{repo}/commits/main/check-runs",
        "-f",
        "check_name=Lint workflows",
        `--jq=if (.check_runs | length) == 0 then "none" else .check_runs | max_by(.started_at) | .conclusion // "pending" end`,
      ],
    ]);
  });

  it("refuses a PR state it doesn't know", () => {
    // Made up: gh has no such state.
    answer = () => madeUp("DRAFTED\tticket\tabc\n");

    expect(() => ghGitHub.pullRequest(256)).toThrow(
      "gh pr view gave #256 an unknown state: DRAFTED"
    );
  });

  // A poll reads again on an error, so gh's own errors would print at each try.
  it("keeps gh's errors to itself on reads that are polled or reported on", () => {
    // Made up: empty answers, read only for how gh was called.
    answer = (args) => madeUp(args.includes("--json=comments") ? "[]" : "");
    ghGitHub.checks(256);
    ghGitHub.comments(256);
    ghGitHub.jobLog("o/r", "42");
    ghGitHub.mainCheck("Build");
    ghGitHub.gateRun("abc");
    ghGitHub.gateStatusNow("abc");

    expect(stdios()).toEqual(Array(6).fill(["ignore", "pipe", "pipe"]));
  });

  // Its errors carry gh's own message, which the command prints on its way out.
  it("lets gh print its errors on the read that ends a command", () => {
    // Made up.
    answer = () => madeUp("OPEN\tticket\tabc\n");
    ghGitHub.pullRequest(256);

    expect(stdios()).toEqual([undefined]);
  });
});
