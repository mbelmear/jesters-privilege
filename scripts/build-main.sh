#!/usr/bin/env bash
# Build origin/main's site in a worktree of its own, beside the main checkout
# and named for the ticket's (../jp-355-main for jp-355, so parallel sessions
# never share one), for the "before" side of a visual PR's screenshots or a
# site:compare, whenever the ticket's branch has already changed. Run it from
# the ticket's worktree, whose public/images/ it copies in so the build doesn't
# remake every image (docs/testing.md, Images). FEED passes through: give the
# one the "after" build uses.
# Usage: npm run build-main
set -euo pipefail

scripts=$(cd "$(dirname "$0")" && pwd)
ticket=$(pwd)
# The main checkout is the first worktree; this one sits beside it.
main=$(git worktree list --porcelain | sed -n '1s/^worktree //p')
built="$(dirname "$main")/$(basename "$ticket")-main"

if [[ -e "$built" ]]; then
  echo "Refusing: $built is there already. Remove it first: git worktree remove --force $built" >&2
  exit 1
fi

"$scripts/fetch.sh" --quiet origin
git worktree add --quiet --detach "$built" origin/main
if [[ -d "$ticket/public/images" ]]; then
  mkdir -p "$built/public/images"
  cp -R "$ticket/public/images/." "$built/public/images/"
fi
# Its own node_modules: Turbopack refuses a symlink to another checkout's (#248).
(cd "$built" && npm ci --no-audit --no-fund && npm run build)

# screenshots reads out/ where it runs, so it runs there, but saves into the
# ticket's worktree: removing the build must not take the shots with it.
cat <<MSG
Built origin/main in $built/out.
Shoot it: (cd $built && npm run screenshots -- <path> $ticket/.screenshots/before/<name>)
Remove it after: git worktree remove --force $built
MSG
