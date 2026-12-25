#!/usr/bin/env bash
# List open agent tickets whose blockers are all closed: the ones ready to start.
# Parent issues (the spec) are skipped; their sub-issues are the work.
# "(merged: #309)" marks a ticket a merged PR's title ends by naming, as in
# "Codex guards (#308)": some or all of it is built, so read the PR first.
# GitHub's listing lags a label change, so a ticket labelled moments ago can be
# missing for a few seconds.
# Usage: npm run ready
set -euo pipefail

issues=$(gh issue list --state open --label ready-for-agent --limit 200 \
  --json number,title,assignees,blockedBy,subIssuesSummary)
merged=$(gh pr list --state merged --limit 1000 --json number,title)

jq -r --argjson merged "$merged" '
  def named($items): if ($items | length) > 0 then $items | join(", ") else empty end;
  map(select(.subIssuesSummary.total == 0))
  | map(select([.blockedBy.nodes[] | select(.state == "OPEN")] | length == 0))
  | sort_by(.number)
  | .[]
  | .number as $ticket
  | [$merged[] | select(.title | test("\\((#\\d+, )*#\($ticket)(, #\\d+)*\\)$")) | "#\(.number)"] as $prs
  | "#\($ticket)  \(.title)"
    + ((named([.assignees[].login]) | "  (claimed: \(.))") // "")
    + ((named($prs) | "  (merged: \(.))") // "")
' <<<"$issues"
