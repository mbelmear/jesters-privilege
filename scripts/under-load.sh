#!/usr/bin/env bash
# Runs a command with every core busy, to reproduce a failure that shows only
# on a loaded machine (docs/testing.md, Browser tests (Playwright)). A second
# Playwright run can't add the load: it wants the worktree's port, which the
# first already holds.
#
# Starts one busy loop per core, gives them 15 s, and prints the load average
# before and after the command (the 1-minute figure trails the real load, so
# the first reads low). Stops the loops however the command ends and exits
# with its status. Stop it with Ctrl-C, which reaches the command too: the
# command runs in the foreground, so it shuts down in its own way, and the
# script returns only once it has, with 130 and no "After:" line. A SIGTERM
# sent to the script alone waits, as bash does, for the command to end, then
# exits 143.
#
# Usage: npm run under-load -- <command> [arg...]
# UNDER_LOAD_CORES (default: every core) and UNDER_LOAD_WARMUP (seconds,
# default 15) let the tests run it small and fast.
set -euo pipefail

if (($# == 0)); then
  echo "Usage: npm run under-load -- <command> [arg...]" >&2
  exit 2
fi

cores=${UNDER_LOAD_CORES:-$(getconf _NPROCESSORS_ONLN)}
loops=()

stop() {
  if ((${#loops[@]} > 0)); then
    kill "${loops[@]}" 2>/dev/null || true
    wait "${loops[@]}" 2>/dev/null || true
  fi
}
trap stop EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

for ((i = 0; i < cores; i++)); do
  # No output of its own, so a loop left behind holds no caller's pipe open.
  yes >/dev/null 2>&1 &
  loops+=("$!")
done
sleep "${UNDER_LOAD_WARMUP:-15}"
load=$(uptime)
echo "Under load: $load" >&2

status=0
"$@" || status=$?
load=$(uptime)
echo "After: $load" >&2
exit "$status"
