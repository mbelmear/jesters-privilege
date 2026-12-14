# Every PR bumps the version

#284 made `package.json`'s `version` the site's version but kept it out of ticket PRs: several sessions build tickets at once, and each bumping the same line would conflict. A release was its own small PR, made when Michael thought the work since the last one worth naming, and tagged by hand afterwards. That left most deploys sharing a version with the ones before them, and nothing kept `package.json` and the tags in step: a tag typed by hand could name a commit or a version the file didn't.

So every PR now bumps the version one step (major, minor or patch, by what it changes), retros, docs-only and Dependabot PRs included. The `PR gate` refuses a version that isn't exactly one step above main's, or a lockfile that disagrees with it. After the merge, Deploy tags the merge commit `v<version>` from `package.json` and publishes the release with generated notes, so the file is the only source of the version, every merge to `main` has its own, and every deploy names the merge it was built from. The conflict #284 avoided is paid for with a re-bump: the gate counts a commit that changes only the version as keeping the review, as it does a clean merge of main, and the `Protect main` ruleset requires a branch to be up to date before it merges, so the second of two PRs at the same version must merge main and bump again. A tag already on another commit fails Deploy loudly, naming both PRs.

## Considered Options

- **Keep release PRs (#284)**: no re-bumps, but versions name only the points Michael chose, and tags are typed by hand.
- **A bot bumps the version after each merge**: no conflicts, but every merge makes a second commit on `main`, which the ruleset requires to go through a PR of its own.
- **Compute the version from the PRs' labels at release**: `package.json` would no longer say what is deployed.
- **A changelog file**: the generated release notes already list each PR.
