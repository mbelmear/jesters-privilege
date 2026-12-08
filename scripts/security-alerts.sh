#!/usr/bin/env bash
# SessionStart hook for Claude Code (.claude/settings.json) and Codex
# (.codex/hooks.json): names the repo's open Dependabot alerts, if any, and
# those Dependabot dismissed by itself. A minimatch alert sat open from
# 2026-11-05 to 2026-11-22 because nothing showed it (#278's retro), and a high
# one on ws was dismissed as it was created, so #316 said ws had none.
# Prints to stdout, which the hook adds to the session's context.
set -euo pipefail

# name_alerts <state> <what to call it> <what to do>
# One state a call: GitHub answers state=auto_dismissed,open with an empty list.
name_alerts() {
  local alerts_api="repos/{owner}/{repo}/dependabot/alerts?state=$1"
  local called=$2 advice=$3
  local alerts severity package count=0 named="" noun=alerts
  if ! alerts=$(gh api "$alerts_api&per_page=100" \
    --jq '.[] | "\(.security_advisory.severity) \(.dependency.package.name)"' 2>/dev/null); then
    echo "Couldn't read the $called Dependabot alerts (gh api '$alerts_api'), so whether there are any is unknown."
    return 0
  fi

  while read -r severity package; do
    [[ -n "$package" ]] || continue
    count=$((count + 1))
    named+="${named:+, }$package ($severity)"
  done <<<"$alerts"
  ((count > 0)) || return 0

  ((count == 1)) && noun=alert
  echo "$count $called Dependabot $noun: $named. $advice; gh api '$alerts_api' has the advisories, and docs/testing.md (Dependency advisories) says how to fix one."
}

name_alerts open open "Tell the user"
name_alerts auto_dismissed "automatically dismissed" \
  "A Dependabot rule dismissed it, not a person. Tell the user, unless an open issue covers it"
