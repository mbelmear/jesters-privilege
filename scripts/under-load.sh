#!/usr/bin/env bash
# Runs a command with every core busy, to reproduce a failure that shows only
# on a loaded machine (docs/testing.md, Browser tests (Playwright)). A second
# Playwright run can't add the load: it wants the worktree's port, which the
# first already holds.
#
# Starts one busy loop per core, waits for the load average to climb, prints
# it before and after the command, and stops the loops however the command
# ends, an interrupt included. Exits with the command's status.
#
# Usage: npm run under-load -- <command> [arg...]
# UNDER_LOAD_CORES (default: every core) and UNDER_LOAD_WARMUP (seconds,
# default 15) let the tests run it small and fast.
set -euo pipefail

if (($# == 0)); then
  echo "Usage: npm run under-load -- <command> [arg...]" >&2
  exit 64
fi

cores=${UNDER_LOAD_CORES:-$(getconf _NPROCESSORS_ONLN)}
loops=()
command_pid=""

stop() {
  if [[ -n $command_pid ]]; then
    kill "$command_pid" 2>/dev/null || true
  fi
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

# In the background, so an interrupt reaches the traps at once rather than
# after the command ends.
"$@" &
command_pid=$!
status=0
wait "$command_pid" || status=$?
command_pid=""
load=$(uptime)
echo "After: $load" >&2
exit "$status"
