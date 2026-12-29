/**
 * @jest-environment node
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { markReady } from "@/lib/pr-gate/mark-ready";
import { firstScreenFiles } from "../../../../scripts/pr-gate-first-screen";
import { ghFailed } from "../../../gh-failed";
import { scriptsDir } from "../../../paths";
import {
  git,
  mainGains,
  passedAt,
  previewOf,
  throwawayPr,
} from "./throwaway-pr";

// A PR whose head has a passed review, passing checks, and a preview built
// from it, unless a test says otherwise.
function setup() {
  const t = throwawayPr("mark-ready-");
  // Made up: the checks and the comments.
  t.github.checkList = [
    { name: "Lint workflows", state: "pass", link: "" },
    { name: "Preview URL", state: "pass", link: "" },
  ];
  t.github.commentBodies = [passedAt(t.head), previewOf(t.head)];
  const gate = {
    ...t.gate,
    firstScreen: firstScreenFiles(join(scriptsDir, "first-screen-files.sh")),
  };
  return { ...t, run: () => markReady(7, gate) };
}

describe("mark-ready", () => {
  it("labels a reviewed PR whose checks pass and that merges cleanly", async () => {
    const t = setup();

    expect(await t.run()).toBe(0);
    expect(t.github.labels).toEqual(["ready-for-human"]);
    // pr-status's report, on stderr, as the wait goes.
    expect(t.err).toEqual([
      `#7 at ${t.head.slice(0, 7)}`,
      "Lint workflows\tpass",
      "PR gate\tpass",
      "Preview URL\tpass",
      "Preview, live feed: https://pr-7.example.workers.dev",
      "Preview, test Episodes: https://pr-7-fixture.example.workers.dev",
      "Merges cleanly with main: yes",
    ]);
    expect(t.out).toEqual([]);
  });

  // #429 merged with 38 marks on, and took #430 to remove them.
  it("names the draft copy merging would add, once labelled", async () => {
    const t = setup();
    mkdirSync(join(t.dir, "src/content"), { recursive: true });
    const head = t.commitFiles(
      {
        "src/content/people.ts":
          '// `about` is `draft: true` until approved.\n{ text: "A", draft: true }\n{ text: "B", draft: true }\n',
        "src/content/home.ts": '{ text: "C" }\n',
      },
      "Copy"
    );
    git(t.dir, "push", "--quiet", "origin", "ticket");
    t.github.pr.head = head;
    // Made up.
    t.github.commentBodies = [passedAt(head), previewOf(head)];
    t.github.prContents.files = [
      "src/content/people.ts",
      "src/content/home.ts",
    ];

    expect(await t.run()).toBe(0);
    expect(t.github.labels).toEqual(["ready-for-human"]);
    expect(t.err.at(-1)).toBe(
      "Draft marks gained: 2 in src/content/people.ts. Once a Jester approves that wording, take its marks off before the merge."
    );
  });

  // Main took the marks off after the PR last merged it.
  it("names none for marks main has changed since the PR left it", async () => {
    const t = setup();
    const page = "src/content/people.ts";
    const other = "src/content/home.ts";
    git(t.dir, "switch", "--quiet", "main");
    mkdirSync(join(t.dir, "src/content"), { recursive: true });
    t.commitFiles({ [page]: '{ text: "A", draft: true }\n' }, "On main");
    git(t.dir, "push", "--quiet", "origin", "main");
    git(t.dir, "switch", "--quiet", "ticket");
    git(t.dir, "merge", "--quiet", "--no-edit", "origin/main");
    const head = t.commitFiles({ [other]: '{ text: "B" }\n' }, "Copy");
    git(t.dir, "push", "--quiet", "origin", "ticket");
    mainGains(t, page, '{ text: "A" }\n');
    t.github.pr.head = head;
    // Made up.
    t.github.commentBodies = [passedAt(head), previewOf(head)];
    t.github.prContents.files = [page, other];

    expect(await t.run()).toBe(0);
    expect(t.err.at(-1)).toBe("Merges cleanly with main: yes");
  });

  it("labels nothing when the marks can't be read", async () => {
    const t = setup();
    // Made up: git failing as localGit says it.
    jest.spyOn(t.gate.git, "leftMainAt").mockImplementation(() => {
      throw new Error("git merge-base failed");
    });

    expect(await t.run().catch(() => "threw")).toBe("threw");
    expect(t.github.labels).toEqual([]);
  });

  it("refuses a head GitHub doesn't show yet", async () => {
    const t = setup();
    writeFileSync(join(t.dir, "ticket.md"), "more\n");
    git(t.dir, "commit", "--quiet", "-am", "Unpushed");
    const local = git(t.dir, "rev-parse", "HEAD");

    expect(await t.run()).toBe(1);
    expect(t.err).toEqual([
      `#7 is at ${t.head.slice(0, 7)} on GitHub, but ticket here is at ${local.slice(0, 7)}; push or pull until they match.`,
      "Refusing to label #7: GitHub doesn't show this checkout's commit (see above).",
    ]);
    expect(t.github.labels).toEqual([]);
  });

  // As when wait-pushed-head.sh failed on gh's error, having printed it.
  it("says an error reading the head, then refuses", async () => {
    const t = setup();
    const read =
      "gh pr view 7 --json=state,headRefName,headRefOid --jq=[.state, .headRefName, .headRefOid] | @tsv";
    jest.spyOn(t.github, "pullRequest").mockImplementation(() => {
      // Made up: gh exiting 1 on a 502.
      throw ghFailed({
        command: read,
        status: 1,
        stderr: "HTTP 502: Bad Gateway",
      });
    });

    expect(await t.run()).toBe(1);
    expect(t.err).toEqual([
      `Command failed: ${read}`,
      "Refusing to label #7: GitHub doesn't show this checkout's commit (see above).",
    ]);
  });

  // Each before the wait, so it fails in seconds, not minutes.
  describe("refuses before the wait", () => {
    it("a head without a passed review", async () => {
      const t = setup();
      // Made up.
      t.github.commentBodies = [previewOf(t.head)];

      expect(await t.run()).toBe(1);
      expect(t.err[0]).toBe(
        `Refusing to label #7: head is ${t.head}, but the last passed review is at no commit.`
      );
      expect(t.clock.slept).toEqual([]);
      expect(t.github.labels).toEqual([]);
    });

    it("a PR that would close an issue it doesn't name", async () => {
      const t = setup();
      // Made up, after #211's body.
      t.github.prContents.body = "Closes #158.\n\n- Fix #209 before #145.";
      t.github.prContents.closingIssues = [158, 209];

      expect(await t.run()).toBe(1);
      expect(t.err[0]).toBe(
        "Refusing to label #7: merging it closes #209, which neither its title names nor its body's first line closes."
      );
      expect(t.github.labels).toEqual([]);
    });

    it("a first-screen change without its cost", async () => {
      const t = setup();
      // Made up.
      t.github.prContents.files = ["src/app/layout.tsx"];

      expect(await t.run()).toBe(1);
      expect(t.err[0]).toBe(
        "Refusing to label #7: it changes src/app/layout.tsx, and its body has no `npm run lighthouse:compare` output."
      );
      expect(t.github.labels).toEqual([]);
    });

    it("in that order: the review first", async () => {
      const t = setup();
      // Made up.
      t.github.commentBodies = [];
      t.github.prContents.closingIssues = [209];
      t.github.prContents.files = ["src/app/layout.tsx"];

      expect(await t.run()).toBe(1);
      expect(t.err[0]).toContain("the last passed review is at no commit");
    });

    it("then the issues it closes", async () => {
      const t = setup();
      // Made up.
      t.github.prContents.closingIssues = [209];
      t.github.prContents.files = ["src/app/layout.tsx"];

      expect(await t.run()).toBe(1);
      expect(t.err[0]).toContain("merging it closes #209");
    });
  });

  it("carries a review over a clean merge of main, then labels", async () => {
    const t = setup();
    mainGains(t, "other.md", "other\n");
    git(t.dir, "merge", "--quiet", "--no-edit", "origin/main");
    git(t.dir, "push", "--quiet", "origin", "ticket");
    const head = git(t.dir, "rev-parse", "HEAD");
    t.github.pr.head = head;
    t.github.commentBodies.push(previewOf(head));

    expect(await t.run()).toBe(0);
    expect(t.github.commentBodies).toContain(
      `Code review: passed at ${head} (carried over from ${t.head}: only clean merges of main and version bumps since)`
    );
    expect(t.github.labels).toEqual(["ready-for-human"]);
  });

  it("refuses while the PR gate still waits for a review, as pr-status doesn't", async () => {
    const t = setup();
    // Made up: a status the gate's run for the review hasn't replaced.
    t.github.gateStatus = {
      name: "PR gate",
      state: "fail",
      link: "",
      description:
        "Refusing to merge #7: head is abc, but the last passed review is at no commit.",
    };

    expect(await t.run()).toBe(1);
    expect(t.err.at(-1)).toBe(
      "Refusing to label #7: pr-status didn't pass (see above)."
    );
    expect(t.github.labels).toEqual([]);
  });

  it("refuses when a check fails", async () => {
    const t = setup();
    // Made up: the check, and main's run of it.
    t.github.checkList.push({ name: "Build", state: "fail", link: "" });
    t.github.main.Build = "success";

    expect(await t.run()).toBe(1);
    expect(t.err).toContain("Build\tfail");
    expect(t.err.at(-1)).toBe(
      "Refusing to label #7: pr-status didn't pass (see above)."
    );
    expect(t.github.labels).toEqual([]);
  });

  it("refuses a PR that isn't open", async () => {
    const t = setup();
    // Made up.
    t.github.pr.state = "MERGED";

    expect(await t.run()).toBe(1);
    expect(t.err).toEqual([
      "#7 is MERGED; nothing to wait for.",
      "Refusing to label #7: pr-status didn't pass (see above).",
    ]);
  });

  it("refuses when it conflicts with main", async () => {
    const t = setup();
    mainGains(t, "ticket.md", "main's own\n");

    expect(await t.run()).toBe(1);
    expect(t.err.at(-1)).toBe(
      "Refusing to label #7: pr-status didn't pass (see above)."
    );
  });

  // As pr-status said an error on its way out, before mark-ready refused.
  it("says an error from the wait, then refuses", async () => {
    const t = setup();
    jest.spyOn(t.github, "checks").mockImplementation(() => {
      // Made up.
      throw new Error("gh pr checks 7: HTTP 502: Bad Gateway\nmore detail");
    });

    expect(await t.run()).toBe(1);
    expect(t.err.slice(-2)).toEqual([
      "gh pr checks 7: HTTP 502: Bad Gateway",
      "Refusing to label #7: pr-status didn't pass (see above).",
    ]);
    expect(t.github.labels).toEqual([]);
  });

  it("refuses without a preview built from its head", async () => {
    const t = setup();
    // Made up.
    t.github.commentBodies = [passedAt(t.head), previewOf("b".repeat(40))];

    expect(await t.run()).toBe(1);
    expect(t.err.at(-1)).toBe(
      "Refusing to label #7: no preview built from its head yet."
    );
    expect(t.github.labels).toEqual([]);
  });

  it("refuses when the preview job was skipped", async () => {
    const t = setup();
    // Made up.
    t.github.checkList[1] = {
      name: "Preview URL",
      state: "skipping",
      link: "",
    };

    expect(await t.run()).toBe(1);
    expect(t.err.at(-1)).toBe(
      "Refusing to label #7: no preview built from its head yet."
    );
  });

  it("refuses a head that moved while checks ran", async () => {
    const t = setup();
    // Made up: the checks, and the head pushed during the wait.
    t.github.checkList[0] = {
      name: "Lint workflows",
      state: "pending",
      link: "",
    };
    t.clock.onSleep = () => {
      t.github.checkList[0] = {
        name: "Lint workflows",
        state: "pass",
        link: "",
      };
      t.github.pr.head = "c".repeat(40);
    };

    expect(await t.run()).toBe(1);
    expect(t.err.slice(-2)).toEqual([
      `#7 moved from ${t.head.slice(0, 7)} to ccccccc during the wait; run this again.`,
      "Refusing to label #7: pr-status didn't pass (see above).",
    ]);
    expect(t.github.labels).toEqual([]);
  });

  it("refuses a head that moved after the wait", async () => {
    const t = setup();
    // Made up: the head pushed during the last look at main, after the wait.
    const { mergesCleanly } = t.gate.git;
    let looks = 0;
    t.gate.git.mergesCleanly = (head) => {
      looks += 1;
      if (looks === 2) t.github.pr.head = "c".repeat(40);
      return mergesCleanly(head);
    };

    expect(await t.run()).toBe(1);
    expect(t.err.at(-1)).toBe(
      "Refusing to label #7: its head moved after the wait; run it again."
    );
    expect(t.github.labels).toEqual([]);
  });
});
