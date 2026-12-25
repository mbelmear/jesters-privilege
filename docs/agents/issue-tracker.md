# Issue tracker: GitHub

Issues and specs for this repo live as GitHub issues. Use the `gh` CLI for all operations.

## Conventions

- **Create an issue**: `gh issue create --title "..." --body "..."`. Use a heredoc for multi-line bodies.
- **Search before filing**: `gh issue list --state open --search "<subject words>"` first. When an open ticket covers the same ground, extend it, or link the two with a blocking edge (**Blocking** below). #159 asked for #114's verified-destination check two days after it was filed, and two sessions built it at once until a merge caught the overlap.
- **Measure before fixing a measured ticket**: a ticket that quotes a time or a size names the run, commit, or command it came from, and whoever picks it up measures again first (`npm run ci-times` for CI). #158's 20-minute build was gone by the time it was picked up, removed by #162, and measuring again against its cited run (42149827539) showed that at once.
- **Push workflow changes**: pushing anything under `.github/workflows/` needs the `workflow` OAuth scope. If GitHub rejects the push for it, ask the human to run `! gh auth refresh -h github.com -s workflow`, then push again.
- **Read an issue**: `gh issue view <number> --json number,title,body,labels,comments`.
- **List issues**: `gh issue list --state open --json number,title,body,labels,comments --jq '[.[] | {number, title, body, labels: [.labels[].name], comments: [.comments[].body]}]'` with appropriate `--label` and `--state` filters.
- **Make an issue a sub-issue of a parent**: `gh issue create --parent <parent> ...`, or `gh issue edit <parent> --add-sub-issue <child>` afterwards (`gh` 2.94+). Older `gh`: `gh api --method POST repos/<owner>/<repo>/issues/<parent>/sub_issues -F sub_issue_id=<child-db-id>` (database id, as in **Blocking** below). Without sub-issues, put `Part of #<parent>` at the top of the child body.
- **Blocking**: GitHub's **native issue dependencies**, the canonical, UI-visible representation. Add an edge with `gh issue create --blocked-by <n>,<n> ...` or `gh issue edit <child> --add-blocked-by <blocker>` (`gh` 2.94+). Older `gh`: `gh api --method POST repos/<owner>/<repo>/issues/<child>/dependencies/blocked_by -F issue_id=<blocker-db-id>`, where `<blocker-db-id>` is the blocker's numeric **database id** (`gh api repos/<owner>/<repo>/issues/<n> --jq .id`, _not_ the `#number` or `node_id`). Where dependencies aren't available, fall back to a `Blocked by: #<n>, #<n>` line at the top of the child body. A ticket is unblocked when every blocker is closed.
- **Optional flags under zsh**: the agent's shell is zsh, which keeps an unquoted `$var` as one word, so `${b:+--blocked-by $b}` reaches `gh` as a single unknown flag. Build optional flags as an array: `args=(); [[ -n $b ]] && args+=(--blocked-by "$b"); gh issue create ... "${args[@]}"`.
- **Count open blockers**: `gh api repos/<owner>/<repo>/issues/<n> --jq .issue_dependencies_summary.blocked_by` (open blockers only; 0 means startable). `gh issue view <n> --json blockedBy` also lists closed blockers, so filter it: `--jq '[.blockedBy.nodes[] | select(.state == "OPEN")] | length'`.
- **List every ticket ready to start**: `npm run ready` (skips the parent spec issue and shows who has claimed each ticket). Prefer it over counting blockers issue by issue. One marked `(merged: #<pr>)` is at least partly built, so read that PR before saying what is left. The mark comes from titles ending `(#<ticket>)`, so an unmarked ticket can still be partly built by a PR titled another way.
- **When a PR merges and only a human's step is left**, swap the ticket's `ready-for-agent` for `ready-for-human`, and say at the top of its body which PR built it and what the human still does. The body describes the problem as it was before the PR, so without that the ticket reads as unbuilt.
- **Comment on an issue**: `gh issue comment <number> --body "..."`
- **Change a ticket's criteria**: edit its body (`gh issue edit <number> --body-file -`), and comment why. The body is what the implementer and the reviewer work from; #45's two extra criteria sat in a comment asking for them to be added, until Michael named them when starting it.
- **Settle a ticket before `ready-for-agent`**: work through **Settling a ticket** (below). An agent asked to build an unsettled ticket states what it decided in its PR's first lines.
- **Apply / remove labels**: `gh issue edit <number> --add-label "..."` / `--remove-label "..."`
- **Close**: post the explanation with `gh issue comment <number> --body "..."`, then `gh issue close <number>`. Then search open issues on the same subject (`gh issue list --state open --search "<subject words>"`) and comment on any the closure answers. #45 wrote the prerequisites doc that #46 offered as its option 3, and #46 waited ten more days as `needs-info`. On an already-closed issue, `gh issue close --comment` drops the comment and still exits 0.

### Settling a ticket

A ticket is ready for an agent once each of these holds:

- **Decisions** are answered in the body, not left under "To decide", and each action names who does it ("the workflow closes it").
- **Acceptance criteria** still agree with those decisions, each one reread against them.
- **Out-of-scope lines** don't rule out what the `CODING_STANDARDS.md` sections the work touches require.
- **A platform mechanism** it picks (a Cloudflare header rule, a GitHub Actions trigger) works with the repo's config for that platform, from reading the mechanism's whole doc page. A caution lower down the page is easy to miss in a search: Cloudflare ignores `_headers` for a Worker that runs first (`run_worker_first`, `wrangler.jsonc`). A permission is asked for at a level the platform has: GitHub grants a workflow's token permissions per job, so limiting one to a step takes a job of its own.
- **An outside service** it takes data or images from allows the use: its terms and branding pages say whether the site may store what it gets, what credit or logo it must show, and whether it needs a key; and one real request returns what the ticket needs. The body links the terms and gives the date they were read.
- **A step that changes the agent's permissions** (`.claude/settings*`) or approves its own work (`review-passed`) names Michael: auto mode refuses the agent both, even with his go-ahead in the session.

Infer the repo from `git remote -v`; `gh` does this automatically when run inside a clone.

File issues only into the user's own repo. Never file into `mattpocock/skills` (the repo these skills come from) unless the user owns it. In a fork, `gh` can default to the upstream parent, so before the first `gh issue create` of a session, check the target with `gh repo view --json nameWithOwner` and confirm it with the user if it is not their repo.

## Pull requests as a triage surface

**PRs as a request surface: no.** _(Set to `yes` if this repo treats external PRs as feature requests; `/triage` reads this flag.)_

When set to `yes`, PRs run through the same labels and states as issues, using the `gh pr` equivalents:

- **Read a PR**: `gh pr view <number>`, then `gh pr view <number> --comments` (off a TTY, `--comments` prints only the comments, not the body), and `gh pr diff <number>` for the diff.
- **List external PRs for triage**: `gh api --paginate 'repos/{owner}/{repo}/pulls?state=open' --jq '.[] | select(.author_association | IN("OWNER","MEMBER","COLLABORATOR") | not) | {number, title, author: .user.login, author_association, labels: [.labels[].name]}'`.
- **Comment / label / close**: `gh pr comment`, `gh pr edit --add-label`/`--remove-label`, `gh pr close`.

GitHub shares one number space across issues and PRs, so a bare `#42` may be either: resolve with `gh pr view 42` and fall back to `gh issue view 42`.

## When a skill says "publish to the issue tracker"

Create a GitHub issue.

## When a skill says "fetch the relevant ticket"

Read it as in **Read an issue** above.

## Wayfinding operations

Used by `/wayfinder`. The **map** is a single issue with **child** issues as tickets.

- **Map**: a single issue labelled `wayfinder:map`, holding the Notes / Decisions-so-far / Fog body. `gh issue create --label wayfinder:map`.
- **Child ticket**: an issue linked to the map as a GitHub sub-issue (see **Make an issue a sub-issue of a parent**). Where sub-issues aren't enabled, add the child to a task list in the map body and put `Part of #<map>` at the top of the child body. Labels: `wayfinder:<type>` (`research`/`prototype`/`grilling`/`task`). Once claimed, the ticket is assigned to the driving dev.
- **Blocking**: see **Blocking** under Conventions.
- **Frontier query**: list the map's open children (`gh issue list --state open`, scoped to the map's sub-issues / task list), drop any with an open blocker (see **Count open blockers**, or an open issue in the `Blocked by` line) or an assignee; first in map order wins.
- **Claim**: `gh issue edit <n> --add-assignee @me`, the session's first write.
- **Resolve**: `gh issue comment <n> --body "<answer>"`, then `gh issue close <n>`, then append a context pointer (gist + link) to the map's Decisions-so-far.
