#!/usr/bin/env bash
# PreToolUse hook for Claude Code (.claude/settings.json) and Codex
# (.codex/hooks.json): refuses an edit inside the main checkout, which belongs
# to the human (AGENTS.md). Work goes in a worktree:
# `npm run worktree -- <issue> <branch>`.
# Claude Code's Edit, Write and NotebookEdit name one file. Codex's apply_patch
# sends a patch that can name several, and one in the main checkout refuses it
# whole.
# Reads the hook's JSON on stdin; exit 2 blocks the tool call.
set -euo pipefail

input=$(cat)
tool=$(jq -r '.tool_name // empty' <<<"$input")
cwd=$(jq -r '.cwd // empty' <<<"$input")
[[ -n "$cwd" ]] || cwd=$PWD

# Every file a patch on stdin adds, updates, deletes or moves to. As in Codex's
# own parser, a header may be indented, except in an update, where a leading
# space marks a line of the file.
patched_files() {
  awk '
    { sub(/[[:space:]]+$/, "") }
    !updating { sub(/^[[:space:]]+/, "") }
    /^\*\*\* (Add|Update|Delete) File: / {
      updating = /^\*\*\* Update/
      sub(/^\*\*\* (Add|Update|Delete) File: /, "")
      print
      next
    }
    updating && sub(/^\*\*\* Move to: /, "") { print }
  '
}

if [[ "$tool" == apply_patch ]]; then
  patch=$(jq -r '.tool_input.command // empty' <<<"$input")
  files=$(patched_files <<<"$patch")
else
  files=$(jq -r '.tool_input.file_path // .tool_input.notebook_path // empty' <<<"$input")
fi

while IFS= read -r file; do
  [[ -n "$file" ]] || continue
  [[ "$file" == /* ]] || file="$cwd/$file"

  dir=$(dirname "$file")
  while [[ ! -d "$dir" ]]; do dir=$(dirname "$dir"); done
  main=$(git -C "$dir" worktree list --porcelain 2>/dev/null | sed -n '1s/^worktree //p') || continue
  [[ -n "$main" ]] || continue

  real_dir=$(cd "$dir" && pwd -P)
  real_main=$(cd "$main" && pwd -P)
  if [[ "$real_dir/" == "$real_main/"* ]]; then
    echo "Refusing to edit $file: the main checkout belongs to the human (AGENTS.md). Make the change in a worktree: npm run worktree -- <issue> <branch>." >&2
    exit 2
  fi
done <<<"$files"
