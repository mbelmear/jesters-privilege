/**
 * @jest-environment node
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { BROWSER_JOB } from "@/lib/pr-gate/flaky-checks";
import { prStatus } from "@/lib/pr-gate/pr-status";
import { git, passedAt, previewOf, throwawayPr } from "./throwaway-pr";

function setup() {
  const t = throwawayPr("pr-status-");
  return { ...t, run: () => prStatus(7, t.gate) };
}

describe("pr-status", () => {
  it("has nothing to wait for on a closed PR", async () => {
    const t = setup();
    // Made up.
    t.github.pr.state = "CLOSED";

    expect(await t.run()).toBe(1);
    expect(t.out).toEqual(["#7 is CLOSED; nothing to wait for."]);
  });

  it("reports every check, a skipped preview, and a clean merge", async () => {
    const t = setup();

    expect(await t.run()).toBe(0);
    expect(t.out).toEqual([
      `#7 at ${t.head.slice(0, 7)}`,
      "Lint workflows\tpass",
      "PR gate\tpass",
      "Preview URL\tskipping",
      "Preview: none, its job was skipped",
      "Merges cleanly with main: yes",
    ]);
    expect(t.clock.slept).toEqual([]);
  });

  it("waits for checks to appear, then for pending ones to finish", async () => {
    const t = setup();
    const finished = t.github.checkList;
    t.github.checkList = [];
    t.clock.onSleep = () => {
      // Made up: the pending check.
      t.github.checkList =
        t.clock.slept.length === 1
          ? [{ name: "Lint workflows", state: "pending", link: "" }]
          : finished;
    };

    expect(await t.run()).toBe(0);
    expect(t.out).toContain("Lint workflows\tpass");
    expect(t.out.join("\n")).not.toContain("pending");
    expect(t.clock.slept).toEqual([5, 60]);
  });

  it("refuses when no check appears", async () => {
    const t = setup();
    t.github.checkList = [];

    expect(await t.run()).toBe(1);
    expect(t.err).toEqual([
      "No checks reported on #7 yet; wait for CI to start, then run this again.",
    ]);
    expect(t.clock.slept).toEqual(Array(29).fill(5));
  });

  it("reads the checks through a dropped connection", async () => {
    const t = setup();
    t.github.dropped = 2;

    expect(await t.run()).toBe(0);
    expect(t.out).toContain("Lint workflows\tpass");
  });

  it("gives up after half an hour without GitHub", async () => {
    const t = setup();
    t.clock.onSleep = () => {
      if (t.clock.slept.length === 1) t.github.dropped = Infinity;
    };
    // Made up.
    t.github.checkList = [{ name: "Build", state: "pending", link: "" }];

    expect(await t.run()).toBe(1);
    expect(t.err).toEqual([
      "Couldn't reach GitHub to read #7's checks after 30 tries. Run this again once it's back.",
    ]);
    expect(t.clock.slept.filter((s) => s === 60)).toHaveLength(30);
  });

  // CI retries a failed browser test, so a flaky one leaves its check green:
  // #323's last run had one, and was reported as simply passing.
  describe("a browser test that passed on a retry", () => {
    const FLAKY =
      "Passed on a retry: [webkit-desktop] tests/e2e/seo.spec.ts:47:5 › every page: Timed out";
    // Made up: the check.
    const passed = (t: ReturnType<typeof setup>) =>
      t.github.checkList.push({
        name: "Playwright (Chromium, WebKit)",
        state: "pass",
        link: "https://github.com/o/r/actions/runs/4/job/45",
      });

    it("is named, and passes", async () => {
      const t = setup();
      passed(t);
      // Made up, in the form the jobs API serves.
      t.github.logs["45"] = `2026-12-08T21:28:39.6Z ##[warning]${FLAKY}\n`;

      expect(await t.run()).toBe(0);
      expect(t.out).toContain(FLAKY);
      expect(t.err).toEqual([]);
    });

    it("is named when another test fails its job", async () => {
      const t = setup();
      // Made up: the check, its log and main's run of it.
      t.github.checkList.push({
        name: "Playwright (Chromium, WebKit)",
        state: "fail",
        link: "https://github.com/o/r/actions/runs/4/job/45",
      });
      t.github.main["Playwright (Chromium, WebKit)"] = "success";
      t.github.logs["45"] = `##[error]the cause\n##[warning]${FLAKY}\n`;

      expect(await t.run()).toBe(1);
      expect(t.out).toContain(FLAKY);
    });

    it("leaves a failed job's unreadable log to the failure's own report", async () => {
      const t = setup();
      // Made up.
      t.github.checkList.push({
        name: "Playwright (Chromium, WebKit)",
        state: "fail",
        link: "https://github.com/o/r/actions/runs/4/job/45",
      });

      expect(await t.run()).toBe(1);
      expect(t.err).toContain(
        "Couldn't read Playwright (Chromium, WebKit)'s log: https://github.com/o/r/actions/runs/4/job/45"
      );
      expect(t.out.join("\n")).not.toContain("Couldn't read");
    });

    // A renamed job would silently stop being read.
    it("is looked for in each of CI's browser jobs", () => {
      const ci = readFileSync(".github/workflows/ci.yml", "utf8");
      const browserJobs = ci
        .split(/^(?= {2}[\w-]+:$)/m)
        .filter((job) => job.includes("npm run test:e2e"))
        .map((job) => /^ {4}name: (.+)$/m.exec(job)?.[1] ?? "");
      expect(browserJobs).toHaveLength(2);
      for (const name of browserJobs) expect(name).toMatch(BROWSER_JOB);
    });

    it("isn't reported when every test passed first time", async () => {
      const t = setup();
      passed(t);
      // Made up.
      t.github.logs["45"] = "2026-12-08T21:28:39.6Z   827 passed (9.0m)\n";

      expect(await t.run()).toBe(0);
      expect(t.out.join("\n")).not.toContain("retry");
    });

    it("says when the log can't be read, and still passes", async () => {
      const t = setup();
      passed(t);

      expect(await t.run()).toBe(0);
      expect(t.out).toContain(
        "Couldn't read Playwright (Chromium, WebKit)'s log for tests that passed on a retry: https://github.com/o/r/actions/runs/4/job/45"
      );
    });
  });

  // #323's report named 58da93f over the checks of the commit pushed after it,
  // whose Playwright passed; 58da93f's was cancelled.
  describe("a push during the wait", () => {
    const moved = (t: ReturnType<typeof setup>) =>
      `#7 moved from ${t.head.slice(0, 7)} to ccccccc during the wait; run this again.`;
    // Made up: the head pushed, and every check here.
    const push = (t: ReturnType<typeof setup>, then: () => void) => {
      t.github.checkList[0] = {
        name: "Lint workflows",
        state: "pending",
        link: "",
      };
      t.clock.onSleep = () => {
        t.github.pr.head = "c".repeat(40);
        then();
      };
    };

    it("stops, reporting none of the new head's checks", async () => {
      const t = setup();
      push(t, () => {
        t.github.checkList[0] = {
          name: "Lint workflows",
          state: "pass",
          link: "",
        };
      });

      expect(await t.run()).toBe(1);
      expect(t.err).toEqual([moved(t)]);
      expect(t.out).toEqual([`#7 at ${t.head.slice(0, 7)}`]);
      expect(t.clock.slept).toEqual([60]);
    });

    it("says so when the new head has no checks yet", async () => {
      const t = setup();
      push(t, () => {
        t.github.checkList = [];
      });

      expect(await t.run()).toBe(1);
      expect(t.err).toEqual([moved(t)]);
    });

    it("stops while waiting for the PR gate status", async () => {
      const t = setup();
      t.github.gateStatus = undefined;
      // Made up.
      t.clock.onSleep = () => {
        t.github.pr.head = "c".repeat(40);
      };

      expect(await t.run()).toBe(1);
      expect(t.err).toEqual([moved(t)]);
      expect(t.clock.slept).toEqual([10]);
    });

    it("stops while waiting for the preview", async () => {
      const t = setup();
      // Made up.
      t.github.checkList = [{ name: "Preview URL", state: "pass", link: "" }];
      t.clock.onSleep = () => {
        t.github.pr.head = "c".repeat(40);
      };

      expect(await t.run()).toBe(1);
      expect(t.err).toEqual([moved(t)]);
      expect(t.clock.slept).toEqual([10]);
    });

    it("asks for the preview again when the head can't be read", async () => {
      const t = setup();
      // Made up: the check, and GitHub failing once checks are read.
      t.github.checkList = [{ name: "Preview URL", state: "pass", link: "" }];
      t.clock.onSleep = () => {
        t.github.commentBodies = [previewOf(t.head)];
        t.github.headFails =
          t.clock.slept.length < 3 ? new Error("HTTP 502") : undefined;
      };

      expect(await t.run()).toBe(0);
      expect(t.out).toContain(
        "Preview, live feed: https://pr-7.example.workers.dev"
      );
      expect(t.clock.slept).toEqual([10, 10, 10]);
    });

    it("reads the head again through a dropped connection", async () => {
      const t = setup();
      t.github.droppedHeads = 2;

      expect(await t.run()).toBe(0);
      expect(t.out).toContain("Lint workflows\tpass");
    });
  });

  it("waits for GitHub to show the commit checked out here, then refuses", async () => {
    const t = setup();
    writeFileSync(join(t.dir, "ticket.md"), "more\n");
    git(t.dir, "commit", "--quiet", "-am", "Unpushed");
    const local = git(t.dir, "rev-parse", "HEAD");

    expect(await t.run()).toBe(1);
    expect(t.err).toEqual([
      `#7 is at ${t.head.slice(0, 7)} on GitHub, but ticket here is at ${local.slice(0, 7)}; push or pull until they match.`,
    ]);
    expect(t.clock.slept).toEqual(Array(11).fill(5));
  });

  it("reads the commit pushed during the wait", async () => {
    const t = setup();
    writeFileSync(join(t.dir, "ticket.md"), "more\n");
    git(t.dir, "commit", "--quiet", "-am", "Pushed late");
    const local = git(t.dir, "rev-parse", "HEAD");
    t.clock.onSleep = () => {
      git(t.dir, "push", "--quiet", "origin", "ticket");
      t.github.pr.head = local;
    };

    expect(await t.run()).toBe(0);
    expect(t.out[0]).toBe(`#7 at ${local.slice(0, 7)}`);
  });

  it("says it can't tell whether it merges cleanly when the fetch fails", async () => {
    const t = setup();
    git(t.dir, "remote", "set-url", "origin", join(t.dir, "nowhere.git"));

    expect(await t.run()).toBe(1);
    expect(t.out.at(-1)).toBe(
      "Merges cleanly with main: unknown (couldn't fetch)"
    );
  });

  it("says so before the wait when it already conflicts with main", async () => {
    const t = setup();
    git(t.dir, "switch", "--quiet", "main");
    writeFileSync(join(t.dir, "ticket.md"), "main's own\n");
    git(t.dir, "add", "-A");
    git(t.dir, "commit", "--quiet", "-m", "Conflicting");
    git(t.dir, "push", "--quiet", "origin", "main");
    git(t.dir, "switch", "--quiet", "ticket");

    expect(await t.run()).toBe(1);
    expect(t.out).toEqual([
      `#7 at ${t.head.slice(0, 7)}`,
      "Merges cleanly with main: no (CONFLICTING); merge origin/main in and push first.",
    ]);
    expect(t.clock.slept).toEqual([]);
  });

  describe("a preview job that ran", () => {
    const ran = (t: ReturnType<typeof setup>) => {
      // Made up.
      t.github.checkList = [{ name: "Preview URL", state: "pass", link: "" }];
    };

    it("waits for the comment naming the head, and reports its URL", async () => {
      const t = setup();
      ran(t);
      // Made up: the comments.
      t.github.commentBodies = ["Looks good", previewOf("b".repeat(40))];
      t.clock.onSleep = () => {
        t.github.commentBodies.push(previewOf(t.head));
      };

      expect(await t.run()).toBe(0);
      expect(t.out).toContain(
        "Preview, live feed: https://pr-7.example.workers.dev"
      );
      expect(t.clock.slept).toEqual([10]);
    });

    it("gives up on a preview that never arrives, saying so", async () => {
      const t = setup();
      ran(t);

      expect(await t.run()).toBe(0);
      expect(t.out).toContain(
        `Preview: none built from ${t.head.slice(0, 7)} yet`
      );
      expect(t.clock.slept).toEqual(Array(29).fill(10));
    });
  });

  describe("a failed check", () => {
    const JOB = "https://github.com/o/r/actions/runs/4/job/42";
    // Made up: the checks, and main's run of them.
    const failing = (t: ReturnType<typeof setup>) => {
      t.github.checkList = [
        { name: "Lint workflows", state: "fail", link: JOB },
        { name: "Build", state: "pending", link: "" },
        { name: "Preview URL", state: "skipping", link: "" },
      ];
      t.clock.onSleep = () => {
        t.github.checkList[1] = { name: "Build", state: "pass", link: "" };
      };
      t.github.main["Lint workflows"] = "success";
    };

    it("waits for every other check, then prints its log from the first error, and fails", async () => {
      const t = setup();
      failing(t);
      // Made up, in the form the jobs API serves.
      t.github.logs["42"] = [
        "2026-11-20T10:00:00.1234567Z \u001b[36;1mnpm run lint\u001b[0m",
        "2026-11-20T10:00:01.1234567Z ##[error]the cause",
        ...Array.from(
          { length: 25 },
          (_, i) => `2026-11-20T10:00:02.0Z line ${i}`
        ),
      ].join("\n");

      expect(await t.run()).toBe(1);
      expect(t.out).toContain("Build\tpass");
      expect(t.out.join("\n")).not.toContain("pending");
      expect(t.err.join("\n")).toBe(
        [
          "Lint workflows failed:",
          "##[error]the cause",
          ...Array.from({ length: 19 }, (_, i) => `line ${i}`),
          "Lint workflows: main's head passes it.",
        ].join("\n")
      );
      expect(t.clock.slept).toEqual([60]);
    });

    it("says when its log has no error line, or can't be read", async () => {
      const t = setup();
      failing(t);
      // Made up: the check, job 42's log and main's run. Job 43's can't be
      // read.
      t.github.checkList.push({
        name: "Unit tests",
        state: "fail",
        link: "https://github.com/o/r/actions/runs/4/job/43",
      });
      t.github.main["Unit tests"] = "success";
      t.github.logs["42"] = "all fine\n";

      expect(await t.run()).toBe(1);
      expect(t.err).toEqual([
        `Lint workflows failed, with no ##[error] line in its log: ${JOB}`,
        "Couldn't read Unit tests's log: https://github.com/o/r/actions/runs/4/job/43",
        "Lint workflows: main's head passes it.",
        "Unit tests: main's head passes it.",
      ]);
    });

    it.each([
      [
        "failure",
        "main's head fails it too, so the cause is likely CI, not this PR.",
      ],
      ["pending", "main's head is still running it."],
      ["none", "main's head hasn't run it."],
      [undefined, "couldn't read main's run of it."],
      ["", "couldn't read main's run of it."],
      ["timed_out", "main's head ended it as timed_out."],
    ])(
      "says whose failure it likely is when main's run is %s",
      async (main, said) => {
        const t = setup();
        failing(t);
        // Made up: the log, and main's conclusions in the table above.
        t.github.logs["42"] = "##[error]the cause";
        if (main === undefined) delete t.github.main["Lint workflows"];
        else t.github.main["Lint workflows"] = main;

        expect(await t.run()).toBe(1);
        expect(t.err.at(-1)).toBe(`Lint workflows: ${said}`);
      }
    );
  });

  // #327's report compared its failed gate with main, which is never a PR, so
  // it said nothing of why the gate refused.
  describe("a failed PR gate", () => {
    const REFUSAL =
      "Refusing to merge #7: head is abc, but the last passed review is at no commit.";
    // Made up: the gate's status, in the form check.ts sets it.
    const refused = (t: ReturnType<typeof setup>) => {
      t.github.gateStatus = {
        name: "PR gate",
        state: "fail",
        link: "https://github.com/o/r/actions/runs/5",
        description: REFUSAL,
      };
    };

    it("says the gate's own reason, not how main ran it", async () => {
      const t = setup();
      // Made up.
      const reason =
        "Refusing to merge #7: merging it closes #209, which neither its title names nor its body's first line closes.";
      t.github.gateStatus = {
        name: "PR gate",
        state: "fail",
        link: "https://github.com/o/r/actions/runs/5",
        description: reason,
      };

      expect(await t.run()).toBe(1);
      expect(t.err).toEqual([`PR gate: ${reason}`]);
      expect(t.clock.slept).toEqual([]);
    });

    // #380's pr-status failed on three heads whose CI had passed, each only
    // waiting for its review.
    describe("that only waits for a passed review", () => {
      const WAITING =
        "Every check that ran passed. The PR gate waits for a passed review, and checks its other rules once it has one.";

      it("passes, saying so", async () => {
        const t = setup();
        refused(t);

        expect(await t.run()).toBe(0);
        expect(t.err).toEqual([`PR gate: ${REFUSAL}`]);
        expect(t.out.at(-1)).toBe(WAITING);
      });

      it("passes on the reason as GitHub keeps it, cut short", async () => {
        const t = setup();
        refused(t);
        // Recorded: #380's reason (2026-12-18). Made up: the link.
        t.github.gateStatus = {
          name: "PR gate",
          state: "fail",
          link: "https://github.com/o/r/actions/runs/5",
          description:
            "Refusing to merge #380: head is b71863eab2195ed7776a0214a48b8ed5c515d249, but the last passed review is at b63c53583d84f4e7fb41b0fed6ca495a…",
        };

        expect(await t.run()).toBe(0);
        expect(t.out.at(-1)).toBe(WAITING);
      });

      it("passes a gate job a newer gate run cancelled", async () => {
        const t = setup();
        refused(t);
        // Made up: the link; the job as #380's run listed it, cancelled by a
        // comment edited 10 seconds after the push.
        t.github.checkList.push({
          name: "Set the PR gate status",
          state: "cancel",
          link: "https://github.com/o/r/actions/runs/4/job/44",
        });

        expect(await t.run()).toBe(0);
        expect(t.err).toEqual([`PR gate: ${REFUSAL}`]);
      });

      it.each(["fail", "cancel"] as const)(
        "still fails when another check ended as %s",
        async (state) => {
          const t = setup();
          refused(t);
          // Made up: the check, and main's run of it.
          t.github.checkList.push({ name: "Build", state, link: "" });
          t.github.main.Build = "success";

          expect(await t.run()).toBe(1);
          expect(t.out).not.toContain(WAITING);
        }
      );

      it("still fails when no check but the gate's own ran", async () => {
        const t = setup();
        refused(t);
        // Made up: as if GitHub never started CI, as it did #309's gate.
        t.github.checkList = [
          { name: "Set the PR gate status", state: "pass", link: "" },
          { name: "Preview URL", state: "skipping", link: "" },
        ];

        expect(await t.run()).toBe(1);
        expect(t.out).not.toContain(WAITING);
      });

      it("still fails when it conflicts with main", async () => {
        const t = setup();
        refused(t);
        // Made up: clean before the wait, conflicting after it.
        const answers = ["yes", "no"] as const;
        let asked = 0;
        t.gate.git = {
          ...t.gate.git,
          mergesCleanly: () => answers[asked++] ?? "no",
        };

        expect(await t.run()).toBe(1);
        expect(t.out).not.toContain(WAITING);
      });
    });

    it("links its run when it gave no reason", async () => {
      const t = setup();
      // Made up.
      t.github.gateStatus = {
        name: "PR gate",
        state: "fail",
        link: "https://github.com/o/r/actions/runs/5",
      };

      expect(await t.run()).toBe(1);
      expect(t.err).toEqual([
        "PR gate: it set no reason: https://github.com/o/r/actions/runs/5",
      ]);
    });

    // #327's: the status from when it opened, then the review, whose gate run
    // set a new status 29 seconds later.
    const reviewedAfter = (t: ReturnType<typeof setup>) => {
      refused(t);
      // Recorded: #327's status and review times (2026-12-12). Made up: the
      // review's body, naming this head.
      t.github.gateStatusTime = "2026-12-12T23:01:54Z";
      t.github.commentBodies.push(passedAt(t.head));
      t.github.commentTimes[passedAt(t.head)] = "2026-12-12T23:07:57Z";
    };

    it("waits for the status the latest passed review's run sets", async () => {
      const t = setup();
      reviewedAfter(t);
      t.clock.onSleep = () => {
        if (t.clock.slept.length === 3) {
          // Recorded: #327's (2026-12-12).
          t.github.gateStatus = { name: "PR gate", state: "pass", link: "" };
          t.github.gateStatusTime = "2026-12-12T23:08:26Z";
        }
      };

      expect(await t.run()).toBe(0);
      expect(t.err).toEqual([]);
      expect(t.out).toContain("PR gate\tpass");
      expect(t.clock.slept).toEqual([10, 10, 10]);
    });

    // #388's: the review's gate run set its status between the read of the
    // checks and the read of the status's time, so the old failure took the new
    // time and passed for one set after the review.
    it.each([
      ["pending", "2026-12-22T04:28:38Z"],
      ["success", "2026-12-22T04:28:40Z"],
    ] as const)(
      "reads the checks again when the status turned %s since",
      async (state, setAt) => {
        const t = setup();
        reviewedAfter(t);
        // Recorded: #388's times (2026-12-22). Made up: the rest.
        t.github.commentTimes[passedAt(t.head)] = "2026-12-22T04:27:52Z";
        t.github.newerGateStatus = { state, setAt, description: "" };
        t.clock.onSleep = () => {
          t.github.gateStatus = { name: "PR gate", state: "pass", link: "" };
        };

        expect(await t.run()).toBe(0);
        expect(t.err).toEqual([]);
        expect(t.out).toContain("PR gate\tpass");
        expect(t.clock.slept).toEqual([10]);
      }
    );

    // The old refusal, for lacking a review, would read as "awaits review".
    it("reads the checks again when another refusal replaced it since", async () => {
      const t = setup();
      reviewedAfter(t);
      // Made up, in the form check.ts sets it.
      const reason =
        "Refusing to merge #7: its version is 1.0.0, no step above main's.";
      t.github.newerGateStatus = {
        state: "failure",
        setAt: "2026-12-12T23:08:26Z",
        description: reason,
      };
      t.clock.onSleep = () => {
        t.github.gateStatus = {
          name: "PR gate",
          state: "fail",
          link: "https://github.com/o/r/actions/runs/5",
          description: reason,
        };
      };

      expect(await t.run()).toBe(1);
      expect(t.err).toEqual([`PR gate: ${reason}`]);
      expect(t.out.join("\n")).not.toContain("waits for a passed review");
      expect(t.clock.slept).toEqual([10]);
    });

    it("doesn't wait on a pass set before the review, which a review can't take back", async () => {
      const t = setup();
      reviewedAfter(t);
      // Made up.
      t.github.gateStatus = { name: "PR gate", state: "pass", link: "" };

      expect(await t.run()).toBe(0);
      expect(t.clock.slept).toEqual([]);
    });

    it("fails after two minutes when no newer status comes", async () => {
      const t = setup();
      reviewedAfter(t);

      expect(await t.run()).toBe(1);
      expect(t.err).toEqual([
        `PR gate: ${REFUSAL}`,
        "PR gate's status predates the latest passed review, or was replaced as it was read, and none newer came in 2 minutes; once the gate's run ends, run this again.",
      ]);
      expect(t.clock.slept).toEqual(Array(12).fill(10));
    });

    it("says when it can't read the reviews", async () => {
      const t = setup();
      reviewedAfter(t);
      // Made up.
      t.github.commentsFail = new Error("HTTP 502");

      expect(await t.run()).toBe(1);
      expect(t.err).toEqual([
        `PR gate: ${REFUSAL}`,
        "Couldn't read whether PR gate's status predates the latest passed review: HTTP 502",
      ]);
      // A failed read asks again, as a dropped connection does.
      expect(t.clock.slept).toEqual(Array(12).fill(10));
    });

    it("doesn't wait on a review from an account without write access", async () => {
      const t = setup();
      reviewedAfter(t);
      // Made up: anyone can comment on a public repo.
      t.github.associations[passedAt(t.head)] = "NONE";

      expect(await t.run()).toBe(0);
      expect(t.err).toEqual([`PR gate: ${REFUSAL}`]);
      expect(t.clock.slept).toEqual([]);
    });
  });

  // #309's gate never started, so its head had no status. GitHub blocked the
  // merge, and pr-status, reading only the checks there were, passed it.
  describe("no PR gate status", () => {
    const missing = (t: ReturnType<typeof setup>) =>
      `PR gate has set no status on ${t.head.slice(0, 7)}, so GitHub won't merge #7.`;
    const RUN = "https://github.com/o/r/actions/runs/5";

    it("fails after two minutes, linking the run that never started", async () => {
      const t = setup();
      t.github.gateStatus = undefined;
      // Made up, in the shape of #309's (pr-gate-github.test.ts has it
      // recorded).
      t.github.newestGateRun = { state: "startup_failure", link: RUN };

      expect(await t.run()).toBe(1);
      expect(t.err).toEqual([
        `${missing(t)} Its newest run on this head (startup_failure) never started; its page says why, under Annotations: ${RUN}`,
      ]);
      expect(t.out).toContain("Lint workflows\tpass");
      expect(t.clock.slept).toEqual(Array(12).fill(10));
    });

    it("waits for one that is on its way", async () => {
      const t = setup();
      const set = t.github.gateStatus;
      t.github.gateStatus = undefined;
      t.clock.onSleep = () => {
        if (t.clock.slept.length === 3) t.github.gateStatus = set;
      };

      expect(await t.run()).toBe(0);
      expect(t.err).toEqual([]);
      expect(t.out).toContain("PR gate\tpass");
      expect(t.clock.slept).toEqual([10, 10, 10]);
    });

    it("keeps the checks it read when the connection drops during the wait", async () => {
      const t = setup();
      t.github.gateStatus = undefined;
      t.clock.onSleep = () => {
        if (t.clock.slept.length === 12) t.github.dropped = 30;
      };

      expect(await t.run()).toBe(1);
      expect(t.out).toContain("Lint workflows\tpass");
      expect(t.out).toContain("Preview: none, its job was skipped");
      expect(t.err).toEqual([
        `${missing(t)} No change to the PR started a run of it on this head.`,
      ]);
    });

    it("links a run that did start", async () => {
      const t = setup();
      t.github.gateStatus = undefined;
      // Made up.
      t.github.newestGateRun = { state: "in_progress", link: RUN };

      expect(await t.run()).toBe(1);
      expect(t.err).toEqual([
        `${missing(t)} Its newest run on this head (in_progress): ${RUN}`,
      ]);
    });

    it("says when no run started, or the runs can't be read", async () => {
      const none = setup();
      none.github.gateStatus = undefined;
      const unread = setup();
      unread.github.gateStatus = undefined;
      // Made up.
      unread.github.gateRunFails = new Error("HTTP 502");

      expect(await none.run()).toBe(1);
      expect(none.err).toEqual([
        `${missing(none)} No change to the PR started a run of it on this head.`,
      ]);
      expect(await unread.run()).toBe(1);
      expect(unread.err).toEqual([
        `${missing(unread)} Couldn't read its runs.`,
      ]);
    });
  });

  it("fails on a cancelled check, naming where to rerun it", async () => {
    const t = setup();
    // Made up.
    t.github.checkList.push({
      name: "Build",
      state: "cancel",
      link: "https://github.com/o/r/actions/runs/4/job/44",
    });

    expect(await t.run()).toBe(1);
    expect(t.err).toEqual([
      "Build was cancelled. Rerun it from its run: https://github.com/o/r/actions/runs/4/job/44",
    ]);
    expect(t.out).toContain("Build\tcancel");
  });

  // #330: opening the PR started a gate run, the review-passed comment 27
  // seconds later started another, and the workflow's concurrency group
  // cancelled the first. The second set the status.
  it("passes a gate job a newer gate run cancelled, once the PR gate status passed", async () => {
    const t = setup();
    // Made up: the link; the job's name and state as #330's run listed them.
    t.github.checkList.push({
      name: "Set the PR gate status",
      state: "cancel",
      link: "https://github.com/o/r/actions/runs/4/job/44",
    });

    expect(await t.run()).toBe(0);
    expect(t.err).toEqual([]);
    expect(t.out).toContain("Set the PR gate status\tcancel");
  });

  it("still names a cancelled gate job when the PR gate status failed", async () => {
    const t = setup();
    // Made up.
    t.github.gateStatus = {
      name: "PR gate",
      state: "fail",
      link: "https://github.com/o/r/actions/runs/5",
    };
    // Made up.
    t.github.checkList.push({
      name: "Set the PR gate status",
      state: "cancel",
      link: "https://github.com/o/r/actions/runs/4/job/44",
    });

    expect(await t.run()).toBe(1);
    expect(t.err).toContain(
      "Set the PR gate status was cancelled. Rerun it from its run: https://github.com/o/r/actions/runs/4/job/44"
    );
  });

  it("prints the checks failed first, then by state and name, as gh's table sorts them", async () => {
    const t = setup();
    // Made up: the checks, and main's run of the failed one.
    t.github.checkList = [
      { name: "Preview URL", state: "skipping", link: "" },
      { name: "Lint workflows", state: "pass", link: "" },
      { name: "Unit tests", state: "fail", link: "" },
      { name: "Build", state: "pass", link: "" },
      { name: "Feed check", state: "skipping", link: "" },
      { name: "Preview the failure report", state: "pass", link: "" },
      { name: "actionlint", state: "pass", link: "" },
    ];
    t.github.main["Unit tests"] = "success";

    expect(await t.run()).toBe(1);
    // By byte, as gh compares: capitals before lower case, so "actionlint"
    // last.
    expect(t.out.slice(1, 9)).toEqual([
      "Unit tests\tfail",
      "Build\tpass",
      "Lint workflows\tpass",
      "PR gate\tpass",
      "Preview the failure report\tpass",
      "actionlint\tpass",
      "Feed check\tskipping",
      "Preview URL\tskipping",
    ]);
  });

  it("ends a short log's errors at its last line, not a blank one", async () => {
    const t = setup();
    // Made up: the check, its log and main's run of it.
    t.github.checkList.push({
      name: "Unit tests",
      state: "fail",
      link: "https://github.com/o/r/actions/runs/4/job/43",
    });
    t.github.logs["43"] = "##[error]the cause\nthe detail\n";
    t.github.main["Unit tests"] = "success";

    expect(await t.run()).toBe(1);
    expect(t.err).toEqual([
      "Unit tests failed:",
      "##[error]the cause",
      "the detail",
      "Unit tests: main's head passes it.",
    ]);
  });
});
