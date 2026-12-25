#!/usr/bin/env bash
# Print "true" if the only files that differ between two commits are under
# docs/ or top-level Markdown, which nothing built or browser-tested reads, or
# are package.json and its lockfile with only the site's version changed, which
# every PR bumps (docs/deploy.md, Versions), and "false" otherwise. The build
# only copies the version into build-manifest.json, and the PR gate checks it.
# CI and the preview skip their build and browser jobs on true
# (docs/testing.md, In CI).
# Usage: scripts/docs-only.sh <base> <head>
set -euo pipefail

if (($# != 2)); then
  echo "Usage: docs-only.sh <base> <head>" >&2
  exit 2
fi

# A version file at a commit, without the site's version, as withoutVersion in
# scripts/pr-gate-git.ts reads it; jq, since the CI job installs no packages.
without_version() {
  git show "$1:$2" | jq 'del(.version, .packages[""]?.version)'
}

# False too when either side is missing or isn't JSON, so it runs every job.
only_version_changed() {
  local before after
  before=$(without_version "$1" "$3" 2>/dev/null) || return 1
  after=$(without_version "$2" "$3" 2>/dev/null) || return 1
  [[ "$before" == "$after" ]]
}

# Both sides of a rename: moving code into docs/ still changes the code. A
# quoted name (an accented path) matches neither pattern, so it runs every job.
files=$(git diff --no-renames --name-only "$1" "$2")

while IFS= read -r file; do
  if [[ "$file" =~ ^docs/ || "$file" =~ ^[^/]+\.md$ ]]; then continue; fi
  if [[ "$file" == package.json || "$file" == package-lock.json ]] &&
    only_version_changed "$1" "$2" "$file"; then
    continue
  fi
  echo false
  exit 0
done <<<"$files"
echo true
