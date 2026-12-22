# Merging

How a pull request gets from its last commit to main: its review, the record of that review, the `PR gate` status that reads the record, and the merge itself, which differs for logic and infra PRs and for visual ones. Every PR needs this file before its review (`AGENTS.md`, Merging). How each test layer runs, and what CI runs, is in `docs/testing.md`.

## Waiting for CI

`mark-ready` and `pr-status` wait about 15 minutes for CI (11 to 16 in the 52 runs after #162 cached the images; #158 measured them). Nearly all of it is Playwright on Chromium and WebKit, so run them in the background, unpiped, so the exit code is theirs.

A slow apt mirror once held Playwright's system-package install (`install-deps`) for up to an hour. Each job now stops at its `timeout-minutes` (`tests/unit/scripts/workflows.test.ts` holds every job to one), and a job that times out fails like any other.

A docs-only PR (`docs/testing.md`, In CI) merges after about 2 minutes.

## Review

Every PR is reviewed before it merges, on committed work only.

### Who reviews

By default, `/code-review` reviews it. These are reviewed inline instead, without subagents, against the same standards and its ticket, each figure checked against its source:

- a docs-only PR under 20 changed lines, and any fix round on one;
- a fix round on any PR that changes only docs, under 20 lines;
- a fix round on any PR that only adds lines to files in `tests/`, at most 20 and none removed (`git diff --numstat <reviewed> <head>`; an edited line counts as removed).

A round that removes test lines keeps its subagents. #323's second round dropped the only unit test that the Episodes page shows no Finished mark before the player loads, and its review caught it; its third restored it in 7 added lines, which still took two subagents.

### Which commits, from which fixed point

Take the row that fits the commits since the last review, passed or with its serious findings fixed. A fix round is reviewed from the review it answers, not from `origin/main` again: #270's fix rounds of 23, 31 and 1 lines each had a full review of the whole PR, because every row below read "after a passed review" and none had passed.

| Commits to review                                                                                                                                                                                           | Fixed point                                                                          | What it checks                                                                                                                                                                    |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The PR's first                                                                                                                                                                                              | `origin/main`                                                                        | Standards against `CODING_STANDARDS.md`, Spec against the ticket                                                                                                                  |
| After a review, a small fix round: one commit of the PR's own and nothing else (no merge, no rebase), under 50 changed lines, however many files (#255's `5bf0b7b`, 10 lines in 3 files, had a full review) | The last reviewed SHA                                                                | Lighter: Standards reads only the `CODING_STANDARDS.md` sections the diff touches; Spec rechecks the ticket's acceptance criteria (or "Done when") and any figure the fix changed |
| After a review, a merge of main that changes the PR's files, with no commit of the PR's own                                                                                                                 | None: review main's change to them, `git diff <reviewed> <head> -- <the PR's files>` | Lighter, as a small fix round: does the PR's change still hold beside main's?                                                                                                     |
| After a review, any other commits of the PR's own, review fixes included                                                                                                                                    | The last reviewed SHA (`origin/main` after a rebase)                                 | As the first review                                                                                                                                                               |

A merge of main that changes the PR's files gets its own row because #198's pin of `runs-on` reached the job #114's new step runs in. That was harmless there, but a merge like it can just as easily change what the PR relies on.

A merge of main that leaves the PR's changes as they were needs no review, nor does a commit that changes only the version (`sinceReview` in `scripts/pr-gate-git.ts`; Pushes after a review, below).

### Fixing findings

Fix every serious finding from a round, plus anything noticed while verifying them, before reviewing again.

A wording judgement call is not serious, so it never starts a round of its own: fold it into the fix for a serious finding, reviewed with it, or leave it.

Any other finding that is cheap to fix (a loose type, a gap in a test, repeated setup) is fixed before the PR opens, all in one round. Hand over the `review-passed` command once no fix is left to make, since each push makes the SHA in it stale: #323 opened with four such findings unfixed, and fixing them afterwards took two more rounds and a command that refused.

A fix round that puts a file back as main has it leaves that file out of the follow-up review: `scripts/restored-to-main.sh <reviewed> <head> origin/main` lists them. Standards skips them. Spec gets the list and rechecks the ticket's acceptance criteria (or "Done when") without them, since restoring a file can silently drop part of the ticket. They don't count toward a small fix round. #223's fix `70d0f80` restored `src/lib/nightly-report.ts` and its test, 45 of its 56 changed lines.

### Figures and retired claims

A figure in a PR body (a test count, a suite total, a timing) is copied from its command's output on the PR's head: #264's body gave its new test file 25 cases from memory, and it had 23.

Before the first review of a change to how the system behaves, add the claims it retires to `tests/unit/retired-claims.test.ts` (CODING_STANDARDS.md, A doc that says how the system behaves). Search the open issues for them too, which no test reads: `gh issue list --state open --search "<phrase> in:body"`. #302's reviews found its stale wording in #301 and #304.

To move or rename a doc section, add a retired claim for the old pointer first, as #319 did when Merging left `docs/testing.md`: its failure lists every pointer to fix, which beat a round of greps. It can't see a pointer that names only the file, as README's "full rules are in `docs/testing.md`" did, so also search the old file's bare name for claims about the moved topic.

### Before review: a short timing test's CI

A browser test that times an animation under about 400 ms waits for its PR's CI before review: `npm run under-load` doesn't reproduce CI WebKit's frame gaps, and #351 passed 80 of 80 under load, then failed its first CI run (docs/testing.md, Browser tests (Playwright)).

### Before review: a guard on AI writing

A new piece has a checklist: `docs/architecture.md`, Adding an AI-written piece.

Try a new or changed guard, or a change to what it reads (the Feed notes, the Transcript), on the live Episodes before review, and put the output in the PR body: `npm run try-recap -- <file>` for the Recap's, `npm run try-show-notes -- <file>` for the Show notes', `npm run try-chapters -- <transcript.vtt> <file>` for the Chapters', `npm run try-margin-notes -- <transcript.vtt> <file>` for the Margin notes' (with the ESV key, through the "Try the Margin notes guard" workflow: `docs/deploy.md`, Episode writer), `npm run try-book-cards -- <transcript.vtt> <file>` for the Book cards', `npm run try-cleanup -- <raw.vtt> <cleaned.vtt>` for the cleaned Transcript's (CODING_STANDARDS.md, TypeScript, says what to try).

### Before review: a sample of AI writing

A PR that changes what the AI is asked to write (a new piece, its length, its tone) shows a Jester a sample before its first review, while a change is still cheap. Write it by hand, following the PR's own prompt, from a live Episode's real Feed notes and Transcript (`git ls-tree --name-only origin/transcripts` lists the Transcripts; `git show "origin/transcripts:<file>"` prints one), and pass it through the piece's guard. Post it as a PR comment of its own, with a link to it in your reply to Michael, labelled as a hand-written sample that won't publish, and ask whether its length and tone are what they want.

A fixture's made-up text shows the layout, not what the AI will write: #380's preview held such text while its prompt asked for as little as one paragraph, and Michael, who wanted three full ones, found out only after `mark-ready`.

### Before review: screenshots of a visual PR

A visual PR (Visual PRs, below) checks its built page before its first review, so what the screenshots show is fixed in the reviewed code: #386's book link ran its underline under its "BOOK" label, seen only after review, and the fix cost a third review and a second `review-passed`.

Check it with `npm run screenshots -- <path>`: phone and desktop, light and dark, kept local. The PR names each command and what it showed, as #244 did.

- For a state reached by interaction, use `--click "<button>"` and the other steps in `scripts/screenshots.ts`'s header; `--storage <key>=<json>` for one from this device's history; `--element <selector>` for just one part, such as the footer. With steps, the whole page and each `--element` are shot again once they've run (`-clicked-page`, `-clicked-<selector>`), for what a step opens past the screen.
- For a change that should leave the rest of the page as it was, shoot the same commands at `origin/main`: `npm run build-main`, run from the ticket's worktree with the `FEED` the "after" build uses, builds it beside the ticket's whenever the branch has already changed, and prints the commands to shoot it and remove it. `npm run screenshots:compare -- <before> <after>` names each shot that changed and the rectangle that did, in the screen's pixels: the phone's shot holds two of its own to each, and #386's comment said its page grew 312 px on the phone, which was 156.

### Before review: first-screen cost

The gate refuses a PR that changes the header, the footer or the root layout unless its body carries `npm run lighthouse:compare` output (CODING_STANDARDS.md, Performance; `src/lib/pr-gate/first-screen-cost.ts`). So run it before review and add its figures to the body: #233 reached review without it. The pre-commit hook says so when a commit touches one of those files (`scripts/first-screen-reminder.sh`; `scripts/first-screen-files.sh` lists them).

## Recording a passed review

When a review finds nothing serious (no documented standard broken, nothing missing or wrong against the spec, a wrong figure included), record it on the reviewed head with `npm run review-passed -- <n> <reviewed full SHA>`.

An agent doesn't run that itself: auto mode refuses it as self-approval (#218, #219), and refused the project allow rule that would have let it through (#226). Instead the agent hands Michael, in its reply, the commands to run next in a terminal outside the session:

1. `npm run review-passed -- <n> <full SHA>`, copied from what `npm run review-command -- <n>` prints in the PR's worktree once the reviewed head is pushed;
2. then, for a visual PR, `npm run mark-ready -- <n>`.

`review-command` (`src/lib/pr-gate/review-command.ts`) reads the SHA from the checkout and waits for GitHub to show the same head, refusing outside the PR's branch. #319's handoff carried a full SHA written from memory, which named no commit; `review-passed` now refuses one like it, pointing at `review-command`.

Write them bare, with no leading `!`: on #314 the pasted `! npm run review-passed …` arrived as a chat message. A `review-passed` command that arrives in chat is still Michael's to run, so the agent answers with the bare command again.

`review-passed` (`scripts/review-passed.ts`, its logic in `src/lib/pr-gate/review-passed.ts`) accepts a reviewed commit that only clean merges of main and version bumps follow, merges that leave the PR's changes as they were, as when the pre-push hook makes a branch merge main before its first push (#193).

## What the gate refuses

The `PR gate` status (below) and `mark-ready` refuse:

- **A head without a passed review.** They count the comment only from an account with write access (author association `OWNER`, `MEMBER` or `COLLABORATOR`), since anyone can comment on a public repo whenever its interaction limit lapses (until 2027-05-23 only collaborators can, #282).
- **A PR that would close an issue its title doesn't name and its body's first line doesn't close** ("Closes #181, closes #200."). GitHub closes any issue that follows "fix", "close" or "resolve" anywhere in the body or in a commit message, which the squash merge carries. #211's "Fix #209 before #145." closed #209, and #213's commit quoting it closed #209 again (`src/lib/pr-gate/closing-issues.ts`).
- **A first-screen change without its cost** (Before review: first-screen cost, above).

The `PR gate` status alone also refuses:

- **A version that isn't one step above main's**, or a `package-lock.json` whose version differs from `package.json`'s. Every PR bumps it (`docs/deploy.md`, Versions; ADR 0005). The refusal names what it found (no step, a step down, more than one step) and the command that sets a right one, `npm version <x.y.z+1|x.y+1.0|x+1.0.0> --no-git-tag-version`, or for the lockfile `npm install --package-lock-only` (`src/lib/pr-gate/version-step.ts`).

## The PR gate status

The `PR gate` status holds those rules on every PR's head, and the `Protect main` ruleset requires it beside CI's checks, so GitHub's merge button stays shut until it is green.

The PR gate workflow (`.github/workflows/pr-gate.yml`) sets it whenever the PR changes (a push, an edit to its title or body, a label) or a comment is added, edited or deleted. It runs main's code, never the PR's: `scripts/pr-gate-check.ts`, its logic in `src/lib/pr-gate/check.ts`.

The status says the first refusal line, cut to 140 characters, and links the run, whose log has the whole refusal. A new PR's status is red ("the last passed review is at no commit") until `review-passed` posts, and that comment sets it again.

A read that failed sets it to `failure` naming the read, and fails the run too. The step tries once more after 20 seconds (#276's gate went red on one dropped `gh pr view`); if that read fails as well, rerun the run once GitHub is back.

Its job is named "Set the PR gate status", never "PR gate", since a check run of that name would count for the required status, and the job passes when it refuses.

GitHub already blocks a PR that conflicts with main, and CI's own checks are required, so the gate repeats neither. Nor does it refuse, as `npm run merge` did until #262, a PR whose files main has meanwhile changed: CI runs on the merged code, and the review covers the PR's own files.

It runs on `pull_request_target`, not `pull_request`, so main's copy of `pr-gate.yml` runs: on `pull_request` GitHub runs the PR's own copy, and a PR could rewrite its gate to pass. So a change to the gate takes effect only once it merges.

## The gate's Actions policy

Since 2026-12-02 GitHub blocks `pull_request_target` on a public repo unless an Actions event policy allows it ([GitHub docs](https://docs.github.com/en/actions/reference/security/securely-using-pull_request_target#default-policy-for-pull_request_target), read 2026-12-07). So the gate depends on one: "PR gate may use pull_request_target" (Settings → Actions → Policies, #310). It covers only `.github/workflows/pr-gate.yml` and allows only that file's two events, `pull_request_target` and `issue_comment`.

A policy is an allowlist: a workflow it covers starts on no other event. So an event added to `pr-gate.yml` needs adding to the policy too, and a policy over every workflow would stop CI, Deploy and Nightly on any event it left out.

It is a repo security setting, so Michael changes it, not an agent. To read it, take its `id` from the list, which leaves out the files and events:

```bash
gh api 'repos/{owner}/{repo}/actions/policies'        # each policy's id, name and enforcement
gh api 'repos/{owner}/{repo}/actions/policies/<id>'   # the files it covers and the events it allows
```

Without it, opening, pushing to, editing or labelling a PR leaves a PR gate run that ended in `startup_failure`, with no jobs, and a new head has no `PR gate` status, so it can't merge. A comment still starts the gate, as `review-passed` did on #309, but a PR that is already green stays green through an edit that should turn it red.

## Logic and infra PRs

They merge with GitHub's merge button once reviewed and every required check, `PR gate` included, is green:

```bash
npm run review-passed -- <pr-number> <reviewed full SHA>   # after review finds nothing serious
npm run pr-status -- <pr-number>                           # optional: wait for CI from the terminal
```

### What `pr-status` reports

`pr-status` waits for checks to appear after a push and for pending ones to finish, reading them through a dropped connection for up to half an hour.

- **A failed job:** it prints the job's log from its first error, and whether main's head fails the same check, which points at CI rather than the PR. For a failed `PR gate` it prints the gate's own reason instead, since main is never a PR (`src/lib/pr-gate/failed-checks.ts`).
- **Only the review missing:** it says so and exits 0, as long as another check passed, since every head is red between its push and its review (`onlyUnreviewed` in `src/lib/pr-gate/failed-checks.ts`). #380's background waits failed on three heads whose CI had passed. `mark-ready` still refuses such a head.
- **A flaky test:** it names each browser test that passed only on a retry, without failing for it (`src/lib/pr-gate/flaky-checks.ts`).
- **A push during the wait** stops it (`refuseMoved` in `src/lib/pr-gate/snapshot.ts`), so run it again for the new head: `gh` reads the checks of whatever head the PR has now, and #323's report once gave a commit the next one's.
- **No `PR gate` status:** it fails the head two minutes after the other checks finish, linking the gate's run (`src/lib/pr-gate/gate-status.ts`). GitHub refused to start #309's gate, and `pr-status`, reading only the checks there were, passed it.
- **A stale failed `PR gate` status:** one set before the latest passed review is waited out the same way, for the status that review's gate run sets (`gateAge`). #327's `pr-status`, run straight after `review-passed`, read the status from when the PR opened and failed while that run was still queued.
- **A cancelled check:** `gh` alone counts one as passing, so rerun it from the link printed. The exception is the gate's own job, "Set the PR gate status", once the `PR gate` status passed or says the head has no passed review: its workflow cancels a run when a newer one starts for the PR, as a `review-passed` comment soon after the PR opens does (#330), or a comment edited soon after a push (#380), and the newer run set the status (`superseded` in `src/lib/pr-gate/failed-checks.ts`).

### Pushes after a review

Each push after a review needs its own review first, except clean merges of main that leave the PR's changes as they were, and commits that change only the version in `package.json` and `package-lock.json`, as when another PR's merge takes this one's version and it bumps again (`sinceReview` in `scripts/pr-gate-git.ts`; the review rule is `src/lib/pr-gate/review.ts`). The `PR gate` check and `mark-ready` record those as a passed review of the new head, once.

## Visual PRs

A visual PR is anything a visitor sees that the diff changes. Content that arrives later through the Feed or a workflow, such as a Transcript, doesn't count. A font file counts as visual when it renders differently at any weight the site sets, even by a sub-pixel, as #94's did at 600 and 700. The evidence that a refactor isn't visual is a passing `npm run site:compare` (docs/testing.md, Comparing two builds).

Its screenshots come before review (Before review: screenshots of a visual PR, above). Once it is reviewed:

1. **Shoot again what a fix round changed** for visitors, with the same commands, so the PR's screenshots are of the reviewed head. A round that changed nothing a visitor sees needs none.
2. **Comment on the PR**, for a Jester who hasn't read the ticket, in this order:
   - **What visitors will see** once it merges.
   - **What's added but switched off**, and what turns it on. Say so when nothing is.
   - **The sample of any AI writing** the PR changes the request for, linked from its own comment (Before review: a sample of AI writing, above).
   - **What they aren't approving yet**: draft wording, a piece a later ticket builds. Say so when nothing is.
   - **Where to look**, as full links that open the page itself. CI posts two previews: `https://pr-<n>-jesters-privilege-preview.jestersprivilege.workers.dev` reads the live feed, and `https://pr-<n>-fixture-jesters-privilege-preview.jestersprivilege.workers.dev` the fixture's made-up Episodes, for what no live Episode has yet. #377's comment gave only `/episodes/4`, and Michael had to ask for the link. #371's comment opened with pages to look at, and Michael asked "what all did we change? im confused what im approving".
3. **Apply the `ready-for-human` label** with `npm run mark-ready -- <n>` (`scripts/mark-ready.ts`, its logic in `src/lib/pr-gate/mark-ready.ts`; it reads the first-screen files through `scripts/pr-gate-first-screen.ts`). It refuses an unreviewed head, waits for the head's checks and preview, and refuses unless all pass and it merges cleanly.
4. **Wait for a Jester to approve.** Do not merge them yourself.

`npm run pr-status -- <n>` runs the same wait without labelling. Both run on the PR gate in `src/lib/pr-gate/` (#250), as `review-passed` and the `PR gate` status do. The PR gate decides "merges cleanly" with `git merge-tree` against a fresh fetch of main, and says `unknown (couldn't fetch)` and fails when that fetch fails.

A "Conflicts with main" comment means merge `origin/main` in before the Jester looks.

## After the merge

Merge audit checks on main that the merged PR had a passed review or the `ready-for-human` label, and Conflict watch flags waiting visual PRs that no longer merge cleanly (`docs/testing.md`, In CI). Remove the ticket's worktree and branch with `npm run worktree-done -- <pr>` (`AGENTS.md`, Working rules).
