#!/usr/bin/env bash
# Build origin/main's site in a worktree of its own, ../jp-main beside the
# main checkout, for the "before" side of a visual PR's screenshots or a
# site:compare, whenever the ticket's branch has already changed. Run it from
# the ticket's worktree, whose public/images/ it copies in so the build doesn't
# remake every image (docs/testing.md, Images). FEED passes through, so
# `FEED=live npm run build-main` builds main from the live feed.
# Usage: npm run build-main
set -euo pipefail

scripts=$(cd "$(dirname "$0")" && pwd)
here=$(pwd)
# The main checkout is the first worktree; this one sits beside it.
main=$(git worktree list --porcelain | sed -n '1s/^worktree //p')
dir="$(dirname "$main")/jp-main"

if [[ -e "$dir" ]]; then
  echo "Refusing: $dir is there already. Remove it first: git worktree remove --force $dir" >&2
  exit 1
fi

"$scripts/fetch.sh" --quiet origin
git worktree add --quiet --detach "$dir" origin/main
if [[ -d "$here/public/images" ]]; then
  mkdir -p "$dir/public/images"
  cp -R "$here/public/images/." "$dir/public/images/"
fi
# Its own node_modules: Turbopack refuses a symlink to another checkout's (#248).
(cd "$dir" && npm ci --no-audit --no-fund && npm run build)

cat <<MSG
Built origin/main in $dir/out.
Shoot it: (cd $dir && npm run screenshots -- <path> <folder>)
Remove it after: git worktree remove --force $dir
MSG
