# Testing

The site is tested in three layers, each run locally with one command: Jest, Playwright, and Lighthouse CI. In CI, unit tests run on every pull request, and the other two on every one but a docs-only one (In CI, below). Write tests first, using the `tdd` skill; the seams they sit at are listed under "Testing Decisions" in `docs/spec.md`.

## Before you start

```bash
npm install
npx playwright install chromium webkit   # once, and after Playwright upgrades; add firefox for the nightly browser
```

Use the Node major `.nvmrc` pins, which CI runs (`nvm use`): another major can fail a test CI passes. The commit hooks, `npm test`, `test:watch` and `test:coverage` switch to it themselves when nvm has it installed (`scripts/pinned-node.sh`). `npx jest` and the `test:e2e` scripts run under your shell's Node, so run one Jest file with `npm test -- <file>`.

## Unit and component tests (Jest)

Jest uses Next's preset (`next/jest`), React Testing Library, and jest-axe.

```bash
npm test                    # run once
npm run test:watch          # rerun on change
npm run test:coverage       # with coverage, as CI runs it
npm test -- tests/unit/lib  # one folder or file
npm run check               # ESLint, the type check, and the whole Jest suite
```

The pre-commit and pre-merge-commit hooks run `npm run check`, so before a commit run only the test files the change touches; the commit runs the rest. The pre-push hook refuses a branch missing commits from `origin/main`. Each hook in `.husky/` says why.

A suite run that takes many minutes, with tests failing on `Exceeded timeout`, may be the Mac sleeping partway. If `pmset -g log | grep "Entering Sleep"` shows a sleep during the run, commit again with the Mac awake. `caffeinate -i` stops idle sleep only, not a closed lid's.

### Where tests go

- **A unit test mirrors the path of its code** under `tests/unit/` (`src/lib/feed.ts` is tested by `tests/unit/lib/feed.test.ts`), named `*.test.ts` or `*.test.tsx`, and imports the code through `@/`. `tests/unit/test-locations.test.ts` fails on a test left under `src/` or `scripts/`.
- **A test of the whole tree** sits at the top of `tests/unit/`.
- **A test that reads or runs a file by path** builds it from `tests/paths.ts` (`repoRoot`, `srcDir`, `scriptsDir`), never from its own directory.
- **A test that needs a git repository** takes it, or at least its `env` and `git`, from `tests/throwaway-repo.ts`, so a commit hook's `GIT_DIR` can't point it at this one. An older test that strips `GIT_*` itself moves when it next changes.
- **Data only tests read** lives in `tests/fixtures/`. A fixture the build reads, such as `src/content/feed-fixture.xml`, stays with the code.

Two tests of the whole tree ask something of other changes:

- `tests/unit/paths-exist.test.ts` fails on a repo path that a tracked Markdown file, code comment, workflow, commit hook or `package.json` names and the repo doesn't hold, so a move or deletion updates what names it. A glob must match a file; a git-ignored path counts as held.
- `tests/unit/agent-hooks.test.ts` fails when `.claude/settings.json` and `.codex/hooks.json` run different scripts for the same event, or name one that's gone, so add a hook to both. Codex skips a new or changed hook until it is trusted there (`/hooks` in its CLI), so a PR that changes `.codex/hooks.json` lists that as a step for Michael.

### Writing them

- **Logic modules** live in `src/lib/`. Coverage there must stay at or above 90% of lines, or `test:coverage` fails.
- **The player store** is tested, and driven from component tests, with `FakeAudio` (`src/lib/fake-audio.ts`), whose header lists where it differs from the `<audio>` element.
- **Component tests** assert what a user sees and include an accessibility check:

  ```tsx
  const { container } = render(<Home />);
  expect(await axe(container)).toHaveNoViolations();
  ```

- **A test that writes to `console.error` or `console.warn` fails** (`jest.setup.ts`), since React reports bugs that way. A test that expects an error stubs it: `jest.spyOn(console, "error").mockImplementation(() => {})`.
- **A component that loads something after rendering** (Motion's features under `MotionProvider`) needs that to land inside `act()` before the test checks it, as the style guide test does.
- **A component that renders a `<script>` the browser would run** is tested as built HTML, `renderToStaticMarkup` into a container, as `tests/unit/components/web-analytics.test.tsx` does: React warns when the client creates one. A data block (`type="application/ld+json"`) draws no warning.

### Testing scripts

- **A shell script with logic** is tested from a `tests/unit/scripts/*.test.ts` that runs it for real, against a throwaway repo (`merge-holds-branch.test.ts`) or with stubs on the `PATH` (`smoke-check.test.ts`). Hand the child its `PATH` through `env`.
- **Code that writes through `gh`** is tested with `child_process` mocked (`tests/unit/scripts/failed-run.test.ts`). Jest's `process.env` is a copy, so a module that spawns without `env` never sees a `PATH` set in a test, and would run the real `gh`.
- **The PR gate's tests** (`tests/unit/lib/pr-gate/`) ask GitHub through `FakeGitHub` and stub nothing on any `PATH`; `fake-github-only.test.ts` fails on a `PATH` or a `gh` stand-in there.

### Dependencies that ship only as ES modules

Jest loads code as CommonJS and doesn't transform `node_modules`, so a package published only as ES modules fails at import with `SyntaxError: Cannot use import statement outside a module` (or `Unexpected token 'export'`), even though `next build` works. List the package in `transpilePackages` in `next.config.ts`, which `next/jest` also reads, with a comment saying which module needs it. List the ES-module-only packages it imports too: the error names one at a time, so rerun Jest until it passes.

## Browser tests (Playwright)

Playwright drives the **built static site** in `out/`, served the way the host serves it, never the dev server. Build first:

```bash
npm run build
npm run test:e2e            # Chromium and WebKit, phone and desktop
npm run test:e2e:firefox    # Firefox, phone and desktop (nightly in CI)
npx playwright test --ui    # interactive runner
```

Specs live in `tests/e2e/`. Projects are named `<browser>-<size>`, so `--project=webkit-phone` runs one combination. A phone project is one narrower than Tailwind's md breakpoint (`isPhone` in `tests/e2e/breakpoints.ts`, which holds the breakpoints the specs branch on). `--list` includes a test that a `test.skip` will skip for that project; to see which tests a project runs, read the skipped counts from `npm run test-times` (In CI, below).

### The page sweep

`tests/e2e/sweep.spec.ts` checks what must be true everywhere, on the 404 page and each page in `out/` that search engines may list, so a new public page is swept without being listed: axe in both themes, nothing animating without end under reduced motion, and no overflow at 320 px. It also scans the style guide's buttons while hovered (desktop projects only, since the emulated phones report no hover, and Firefox's phone project would only copy its desktop one) and each state of the player (phone projects only, as is the 320 px check).

- **A page the sweep doesn't reach** (a `noindex` one, or the empty-feed build's) gets its own axe scan and phone-width overflow check in its spec.
- **While building something a page shows, scan that page as soon as it builds**, before looking at screenshots: `npx playwright test tests/e2e/sweep.spec.ts --project=chromium-phone -g '/episodes/4 '` takes a few seconds.
- **To show an axe check can still fail**, force poor contrast on an element with text: set `color`, `background` and `transition: none`, each `!important`, on it and its descendants (`[data-hovered], [data-hovered] *`). axe's contrast rule skips an element with no text, and a child's own color or a running transition hides the forced one.
- **To sweep the real content**, run `FEED=live npm run build` first. One check then fails: the one that the fixture's Bonus and Trailer pages exist.

### The fixture feed

Every build but production's and a PR's live-feed preview reads `src/content/feed-fixture.xml` (docs/deploy.md), so tests can count on its Episodes, bonus, trailer, and Transcripts. A build reads it once, in `npm run snapshot`, into `.feed-snapshot.json`. Jest needs no build: `jest.setup.ts` puts `tests/fixture-feed.ts`, which reads the same fixture, in place of `src/content/feed.ts`.

The site with no Episodes has its own build. `FEED=empty` reads `src/content/feed-fixture-empty.xml` and runs only the tests tagged `@empty-feed` (`tests/e2e/coming-soon.spec.ts`), which the normal run leaves out:

```bash
npm run build:empty-feed
npm run test:e2e:empty-feed
npm run build               # before testing the normal site again
```

One spec on its own still needs the variable, or Playwright reports "No tests found": `FEED=empty npx playwright test tests/e2e/coming-soon.spec.ts --project='chromium-*'`.

That build is the only check that every route still exports with no Episodes, since a static export refuses a route with no pages (CODING_STANDARDS.md, React).

### Timing and motion

CI's runners are slower than a laptop, and its WebKit sometimes renders no frames for most of a second, so a test that an animation finishes at once reads every frame, never a number of milliseconds or a fixed count of frames.

**To test that an animation finishes at once**, as "Motion animations finish at once" in `tests/e2e/styleguide.spec.ts` and the mobile menu's reduced-motion test in `tests/e2e/shell.spec.ts` do:

1. Wait for a state that proves the code has loaded, such as the first animation completing; otherwise the test measures the download.
2. In one `evaluate`, set up a `MutationObserver` that reads the element as it mounts, then click.
3. Read the element on every `requestAnimationFrame` until it first moves, and expect that first move to land at the end. Any reading in between means it animates.
4. A move seen across a frame gap of half the animation's length or more proves nothing: replay and read again, up to three tries.
5. If the animation is so short that no try may be quick enough, as the menu's 200 ms slide is, pass with an `unchecked` annotation, which `tests/e2e/unchecked-reporter.ts` names.

`npm run under-load` doesn't reproduce those frame gaps, so a timing test whose animation is under about 400 ms, twice the gap of about 200 ms CI's WebKit shows as the menu opens, waits for its PR's CI before review.

**To show an element moves in**, read its position as it enters the page, before any frame is drawn, with the same `MutationObserver`, then `expect.poll` until it comes to rest, as "slides in with Motion" in `tests/e2e/shell.spec.ts` does. Don't wait for a frame partway through: a busy browser can draw none until the slide ends.

**To test that reduced motion keeps an element from moving**, wait until Motion has taken over (`motionLoaded()`), record the element's offset on every frame as it fades in (`offsetsAsItAppears()`), and expect none between its two positions. The same check with motion on finds them, which is the sibling case `CODING_STANDARDS.md` asks for. Checking only the first visible frame, or the transform once the fade is done, passes either way.

Also:

- **Count only keyframe animations** (`a instanceof CSSAnimation`), as `zooms()` in `tests/e2e/gallery.spec.ts` does. Under reduced motion every style change starts a 0.01 ms transition (`globals.css`) that `getAnimations()` can catch still running.
- **Let an opening animation finish before an axe scan**, since axe samples colors mid-fade.
- **Hold an element that reveals on scroll in view until it shows**, with `reveal()` in `tests/e2e/hero-story.ts`, which repeats the scroll. A quick scroll can pass it before Motion has loaded, and WebKit drops a scroll made while the page is loading.
- **Scroll to an element that animates without end**, such as a painting band's slow zoom, with `locator.evaluate((el) => el.scrollIntoView())`. Playwright's own actions wait for it to hold still until the test times out.

### Loading and hydration

- **Playwright can act before React has hydrated a page.** Forms are disabled until hydration (`CODING_STANDARDS.md`, React) and Playwright waits for an enabled field, so their tests need nothing more. For a Play button, use `startEpisode()` in `tests/e2e/player.ts`, which waits for the player.
- **To test that a form is disabled until hydration**, abort the page's scripts, check one was in fact aborted, and expect the fields disabled, as "stays disabled until its script runs" in `tests/e2e/speak-freely.spec.ts` does.
- **To test a page whose scripts fail to load**, abort only the scripts (`page.route(/\/_next\/static\/chunks\/.*\.js/, …)`): Next serves the stylesheet from the same folder.
- **A test that reads only a page's HTML** (its `<head>`, its JSON-LD, a server-rendered `<script>`) navigates with `waitUntil: "domcontentloaded"`, as `tests/e2e/seo.spec.ts` does, since WebKit sometimes never fires `load`. A test of layout, fonts or anything after hydration keeps the default.

### Finding elements

- **A test about a page's own content** looks inside `page.getByRole("main")`, so the header and footer can change without breaking it.
- **Scope `getByRole("alert")` to its component** (`page.getByRole("form").getByRole("alert")`): Next renders its route announcer as `role="alert"` on every page.
- **A keyboard test `focus()`es the control, then presses keys.** Desktop WebKit's Tab moves only between text fields, as Safari's does by default, skipping buttons and Radix's checkbox and select triggers.

### Audio

- **A test that plays an Episode uses the helpers in `tests/e2e/player.ts`**: their audio route serves byte ranges, without which Chromium ignores a seek.
- **To test a failure, check what the player shows, not `audio.paused`**, which can stay false after one. Chromium fires `error` and then `pause`; Firefox and WebKit fire only `error`. `FakeAudio` copies Chromium's order, the harder for the store.
- **A player test that fails only on Firefox in CI** may have no sound device: CI's runners have no sound card, so `nightly.yml` gives Firefox a silent PulseAudio sink. Without one it breaks off playback with `NS_ERROR_DOM_MEDIA_MEDIASINK_ERR` in the trace's console.

### Failures on this machine

- **The port is taken.** Each worktree serves its build on its own port (`playwright.config.ts`), and a run fails if something already listens there. Stop the stray server (`lsof -nP -iTCP:<port> -sTCP:LISTEN`) and rerun.
- **Tests the change didn't touch time out.** Check `uptime` before suspecting the code: sessions build and test in parallel, and a load average far above the core count slows every browser.
- **A failure shows only under load.** Run the test with `npm run under-load -- npx playwright test …`, which keeps every core busy (`scripts/under-load.sh`). A second Playwright run can't add the load, since it wants the same port.

### Failures in CI

CI retries a failed test twice, so a flaky test leaves its run green. Three reporters name what a green run hides:

| Reporter                             | Names each test that                   | On Nightly |
| ------------------------------------ | -------------------------------------- | ---------- |
| `tests/e2e/near-timeout-reporter.ts` | passed using over 60% of its timeout   | fails      |
| `tests/e2e/flaky-reporter.ts`        | passed only on a retry, with its error | fails      |
| `tests/e2e/unchecked-reporter.ts`    | passed with an `unchecked` annotation  | warns      |

Nightly fails because `nightly.yml` sets `NEAR_TIMEOUT_FAILS` and `FLAKY_FAILS`; on other CI runs all three warn. `npm run dropped-tests` also warns on a pull request, naming any browser test the base has and the head doesn't; a rename shows as a drop too. It needs `out/`.

When a run fails, or a test passes only on a retry, the run keeps its HTML report as `playwright-report` (`playwright-report-empty-feed` from the empty-feed job). A failure that won't reproduce locally is usually timing, so read its trace:

```bash
gh run download <run-id> -n playwright-report -D playwright-report/<run-id>
npm run trace -- playwright-report/<run-id>/data/<hash>.zip   # one zip per failure
```

`npm run trace` names the test, then prints one timeline of steps, actions, console messages, page errors, failed requests and screencast frames. Each frame row gives its image's path: open the frames around the failing step.

For a test that passed on a retry, the report's only trace is of the first retry (`trace: "on-first-retry"` in `playwright.config.ts`), which usually passed. For a trace of the failure, rerun the test locally with `--repeat-each=20 --trace=retain-on-failure`, then `npm run trace -- test-results/<folder>/trace.zip`.

A scheduled Nightly that fails opens an issue titled "Nightly is failing", or comments on the open one. `npm run report-nightly -- --dry-run` prints what it would say for the newest failed run. To preview a change to one job's advice, add `--failed-job "<job name>"` (repeatable), which doesn't ask GitHub.

## Comparing two builds

To show that a refactor leaves the site as main builds it, build main's side before changing anything, keep its `out/`, and compare after:

```bash
npm run build && cp -R out <before>            # on the unchanged branch
npm run build                                  # after the change
npm run site:compare -- <before> out
```

Use the same `FEED` on both sides, and run it for each feed the change could affect. It exits 0 only if both builds hold the same things, and otherwise names each file and the part of the page that changed. What it can't judge:

- **It ignores** the build ID, the version and commit in `build-manifest.json`, and how Next and React order a page's code, head tags and streamed data (`src/lib/site-diff.ts`). So a change that only moves values around in that data, or drops a repeat of a whole object, passes unless the page's HTML shows it.
- **A change to copy** can touch every page's files, since each repeats the site's description. Add `--words` for the words each page lost and gained, and take a PR's list of changed copy from it. It misses words only moved, and those outside the HTML: in a script, such as Speak Freely's error messages, or drawn in a link-preview image.
- **A refactor of client code** always changes `_next/` chunks: use the browser tests and `npm run screenshots:compare` instead.

If the branch has already changed, run `npm run build-main` from the ticket's worktree with the same `FEED`. It builds main's side in a worktree beside it (`../jp-355-main` for `jp-355`), and prints where, the screenshots command to run there, and the command that removes it (`scripts/build-main.sh`).

## Performance (Lighthouse CI)

Lighthouse runs against the built site with its default mobile emulation (a mid-range phone on a throttled connection), three times per page.

```bash
npm run build
npm run lighthouse
npm run lighthouse -- /styleguide/paintings.html   # only the pages named
```

### The budget

The budget lives in `lighthouserc.json`. Each figure is asserted on its median across the three runs (`aggregationMethod: "median"`), so give a new `assertMatrix` entry that too: Lighthouse CI's default asserts on the best run.

| Measure                  | Budget                                    |
| ------------------------ | ----------------------------------------- |
| Performance score        | ≥ 0.90                                    |
| Accessibility score      | ≥ 0.95                                    |
| Largest Contentful Paint | ≤ 3.2 s, or ≤ 3.6 s on four pages (below) |
| Cumulative Layout Shift  | ≤ 0.1                                     |
| Total Blocking Time      | ≤ 200 ms                                  |
| JavaScript               | ≤ 250 KB                                  |
| Images                   | ≤ 300 KB                                  |
| Fonts                    | ≤ 150 KB                                  |
| Everything               | ≤ 800 KB                                  |
| LCP image discovery      | loaded eagerly, at high priority          |

The four pages on 3.6 s are `/`, `/gallery.html`, `/styleguide/paintings.html`, and `/styleguide/home/simple.html`: CI's runs swing them across 3.2 s on unchanged bytes. LCP image discovery (`lcp-discovery-insight`) fails a page whose largest paint is an image that loads lazily or without `fetchpriority="high"`; a text-led page isn't checked.

- **Before changing a budget**, read `docs/lighthouse-history.md`, which has the measurements behind each one.
- **When a page is added**, add its URL to `ci.collect.url`. It takes 3.2 s. If CI's runs of it then swing across 3.2 s on unchanged bytes, add its path to the pattern in both LCP entries of `assertMatrix`, and its budget to `tests/unit/lib/lighthouse.test.ts`, which fails if a page matches both entries or neither.
- **A blocking-time failure on `/` that falls run by run** points to the runner warming up, though nothing has tested it. `scripts/lighthouse.sh` runs `/` once first, unmeasured, for that, so such a failure means the warm-up didn't cover it.

### Comparing a change with main

Before pushing a change that `CODING_STANDARDS.md`, Performance ("A change to the first screen shows its cost") covers, compare it with main; that rule also says which changes are exempt. It measures this checkout as it stands, uncommitted changes included, and builds both sides, so run it in the background.

```bash
npm run lighthouse:compare              # every budgeted page, against origin/main
npm run lighthouse:compare -- /styleguide/home/simple.html   # only the pages named
npm run lighthouse:compare -- <base-ref> [<page>...]
```

It prints, for each page beside the base:

- simulated and observed LCP and FCP, and the LCP element;
- the bytes of each type requested before the observed paint, exact to the byte, and each early font file by name;
- the early files that changed. A bundler renames a file whose contents change, so a stylesheet that grew shows as one name on each side;
- the stylesheet rules that changed, as a diff.

A page the base doesn't have shows "–" on its side.

**Judge by the early bytes, before the simulated times.** Simulated LCP is worked out from everything fetched before the paint, so trim early bytes rather than chase the paint. It varies by up to half a second between runs of the same build as the machine's load changes, while the bytes don't. "runs disagree" marks a page whose runs of one build land more than a step apart. This matters most on `/`, which measures about 3.2 s locally on main's own build.

**Near the budget, a few hundred bytes can fail a page.** A simulated time moves in steps of about one round trip (roughly 150 ms). The summary marks a page "near the LCP budget" when any run lands within one step of it. To find which bytes tipped it, read which early type grew and which files differ, then build once without the suspect component and measure that page alone (`npm run lighthouse -- <page>`).

### Finding where the bytes come from

- **Markup drawn by a Server Component is paid for twice**: in the HTML, and in the data React reads to take the page over. So a large outline in the header or footer, such as the Amazon Music wordmark's, is a symbol in `public/icons/` drawn with `<use>`; `tests/unit/components/mark.test.ts` fails on a Listen or social mark drawn inline past 2,500 characters.
- **To estimate a page's document** before a full comparison, gzip it from the build on each side: `gzip -c out/404.html | wc -c`.
- **To see which modules make up a page's early script**, run `npx next analyze --output`, then `npx next analyze export --route /styleguide/home/simple` for JSON Lines. Each `part` record gives one source file's `compressed_size` in one output file. A `group` of kind `bootstrap` or `render_dependent` lists the outputs loaded up front, `async` those loaded later. Sizes are gzipped per module, so they add up to more than the transfer.
- **Most early script is React and Next.js** (about 131 KB of 164 KB on #94's build), a floor no app change moves. `.out-of-scope/early-bytes-floor.md` lists what else was tried and left alone.

### Reading CI's figures

`npm run lighthouse` ends with each page's medians (`scripts/lighthouse-summary.ts`) and writes its reports to `.lighthouseci/reports/`. CI attaches them to each run as `lighthouse-reports`:

```bash
gh run download <run-id> -n lighthouse-reports -D /tmp/lh
npx tsx scripts/lighthouse-summary.ts "CI=/tmp/lh"
```

To see how far each page moves between CI runs, which is what a budget has to hold:

```bash
npm run lighthouse:spread        # main's last 10 CI runs
npm run lighthouse:spread -- 30  # its last 30, as far back as CI keeps reports (14 days)
```

It prints the range of each page's early bytes beside its times: a page whose bytes moved swung for a reason, not on noise.

**To show that a budget still catches a regression**, measure main's own build with one file made heavier. `gh run download <run-id> -n site -D out` fetches a CI build from the last day. Append incompressible bytes to the image the summary's LCP element line names (`head -c 200000 /dev/urandom >> out/<that file>`, never zeros, which gzip shrinks to nothing) and run `npm run lighthouse -- <page>`.

## Images

Every image the content shows is a file under `public/`. Each has its pixel size in the content record, but for a Person card's picture, which is saved at the one size a card shows (`docs/episode-writer.md`, Person cards and the Lexicon). For those with a size, `npm run images` (run by `build` and `dev`, `scripts/images.ts`) makes a responsive set in `public/images/`: AVIF and WebP at each width next/image asks for, plus a portrait crop around a painting's focal point for phones. The build fails if:

- a file is missing or its size doesn't match the content;
- a painting's AVIF that a phone would fetch passes 180 KB (`src/lib/phone-budget.ts`). "Phone" means one held upright, up to 430 CSS px wide; the larger files one gets turned sideways aren't checked. The encoding settings there aim for about 150 KB at most on a 3× screen.

Making them all takes about 13 minutes on a CI runner, so a job that builds restores them first (`.github/actions/image-cache`). `scripts/images.ts` stamps each folder with what made it and remakes any that differ, so an old cache can't ship a stale image. An edit to that script's code, or to `src/lib/phone-budget.ts`'s, remakes them all; one to a comment there doesn't.

To add a public-domain painting:

1. Run `npm run add-painting -- "<File:… or its Commons page address>" <slug> [--detail l,t,w,h]`. It saves the painting to `public/paintings/`, prints its entry for `src/content/paintings.ts`, estimates what a phone would download, and writes a copy ruled in tenths to read the focal point off.
2. Write the entry's alt text, medium, collection, and focal point; the build fails until they are there.
3. If paper grain or hatching puts a sheet or print over budget, keep just its subject with `--detail left,top,width,height` (fractions of the file).

## Fonts

The three typefaces are self-hosted from `src/fonts/`. Each face is split in two: a subset holding Google's latin subset plus the accented letters the content uses (the ń of Stańczyk), and a rest file holding every other glyph, which a page fetches only when it shows a letter the subset lacks, such as one in an episode title from the feed.

```bash
npm run fonts
```

It downloads the upstream files from a fixed commit of google/fonts and writes `src/fonts/` and `src/app/fonts.ts`, so edit `scripts/fonts.ts`, never that generated file.

- **When the content test "sets every letter in the self-hosted font subsets" fails**, run `npm run fonts` and commit what it changes.
- **The body face, Source Serif 4, carries only weights 400 to 700**, to save early bytes; a weight outside them would quietly set at the nearest one. For another, widen `SOURCE_SERIF_WEIGHT` in `scripts/fonts.ts` and run `npm run fonts`.

`tests/e2e/fonts.spec.ts` fails if a page sets the body face at a weight its files don't carry, or if a page naming Fools fetches a rest file.

## Formatting, linting, and types

```bash
npm run format              # fix formatting
npm run format:check        # what CI runs
npm run lint
npm run typecheck
npm run lint:workflows      # actionlint on .github/workflows, with shellcheck on each run: block
npm run lint:shell          # shellcheck on scripts/*.sh
npm run lint:actions        # shellcheck on each run: block in .github/actions
npm run lint:zizmor         # zizmor on .github: template injection, permissions, credentials left in a checkout
```

`lint` and `typecheck` both run `next typegen` first, since type-aware lint rules need the generated `next-env.d.ts` (gitignored). The workflow, shell and zizmor linters download the release their script pins, once, into `node_modules/.cache`.

- **`lint:shell`** fails on warnings and errors, and on SC2312: a command inside `$(...)` or `<(...)` whose failure `set -e` can't see, so its empty output reads as an answer. Read the command into a variable first, or disable SC2312 on the line with the reason its failure is harmless.
- **`lint:actions`** refuses a `run:` block in any shell but bash or sh. CI runs it from the unit tests (`tests/unit/scripts/shellcheck-actions.test.ts`), since the **Lint workflows** job installs no packages.
- **`lint:zizmor`** runs offline in CI and the commit hook. Nightly's **zizmor (online)** job also checks each action against GitHub's security advisories, and a hash-pinned action's commit against its repository. When it reports a finding, update the action, or judge it safe: an inline `# zizmor: ignore[rule]` with its reason alongside. `.github/zizmor.yml` holds this repo's rules. zizmor doesn't flag a secret in a workflow's or job's `env`; `tests/unit/scripts/workflows.test.ts` does.

The pre-commit hook does this, then runs the tests of comments' and docs' wording (`.husky/pre-commit` lists them), then `npm run check`:

- it refills `//` comment paragraphs past 80 columns anywhere in a staged `.ts`, `.tsx` or `.mjs` file (`scripts/rewrap-comments.ts`), and formats staged files with Prettier;
- it refuses staged conflict markers (`scripts/no-conflict-markers.sh`), a comment too wide in any tracked `.ts`, `.tsx` or `.mjs` file (`tests/unit/comment-width.test.ts`), and a version that isn't `x.y.z`, or is a step down or more than one step up from both where the branch began and `origin/main` (`scripts/version-step.ts`; `docs/deploy.md`, Versions);
- it runs the workflow, shell, actions and zizmor linters on the staged files each covers (`.lintstagedrc`).

## Dependency advisories

A session opens with the repo's open Dependabot alerts, and apart from them those a Dependabot rule dismissed by itself (`scripts/security-alerts.sh`, a SessionStart hook). To fix one, in a worktree:

1. **See what it reaches** with `npm audit --omit=dev`, before saying so: Dependabot can mark an alert `development` while a runtime package brings in another vulnerable copy.
2. **Update the package that pulls the vulnerable one in**, if a release takes the fixed version. Read its release notes from the installed version up for changes to how the repo uses it. A package with no `CHANGELOG.md` in `node_modules`, such as wrangler, keeps one in its source repository; this prints it down to the installed version, here 4.155.0: `gh api -H "Accept: application/vnd.github.raw" repos/cloudflare/workers-sdk/contents/packages/wrangler/CHANGELOG.md | sed '/^## 4.155.0$/q'`.
3. **Where no release does, add an override** to `package.json`'s `overrides`, keyed by the vulnerable majors (`"minimatch@^10": "^11.0.9"`), so other majors stay as they are. Leave `npm audit fix` alone: it offers to move Jest and shadcn back a major. npm applies a new override only to copies the lockfile doesn't already pin, so delete the `package-lock.json` entries it replaces (`node_modules/<parent>/node_modules/<package>` at a vulnerable version), then run `npm install`.
4. **Confirm** with `npm ls <package> --all` (no `invalid`, nothing in the advisory's range) and `npm audit`.
5. **List the lockfile's version changes in the PR body**, read from a diff of the two lockfiles.

`npm run vulnerable-copies` fails when a package the branch updates or adds has a vulnerable copy anywhere in `package-lock.json`, and names its path (`src/lib/vulnerable-copies.ts`). CI runs it on every pull request.

- **When it fails a Dependabot PR**, make the whole fix in a worktree as above and close Dependabot's.
- **One more copy of a package counts as an update**, even at a version main has. A copy that goes doesn't count, so a fix that removes one copy and leaves another vulnerable passes: still confirm with `npm audit`.
- **Where no release is fixed yet**, leave that package as main has it, or leave out the new dependency that brings it in.

## In CI

`.github/workflows/ci.yml` runs on every pull request and every push to `main`:

1. **Lint workflows**: `lint:workflows`, `lint:shell` and `lint:zizmor`
2. **Format, lint, typecheck, unit tests**, with coverage, and on pull requests `npm run vulnerable-copies` (Dependency advisories, above)
3. **Build static site**, shared with the jobs that test it
4. **Playwright** on Chromium and WebKit, and the coming-soon journey against its own build from the empty feed
5. **Lighthouse** with the mobile budget
6. **Dropped browser tests**, on pull requests only, which warns without failing

**Docs-only pull requests.** One changing only `docs/**`, top-level `*.md` or the site's version (`scripts/docs-only.sh`) runs jobs 1 and 2 and skips the rest, along with its preview; main's required checks count a skipped job as passed. The whole PR is judged on each push. A push to `main` always runs every job but the last. If a test or build step starts reading a file under `docs/` or top-level Markdown, change the script's patterns with it; until then, a docs-only PR that breaks it fails only after merging.

**The Actions allowlist.** GitHub refuses a run that uses any action but its own and those matching the patterns in Settings → Actions, copied in `.github/allowed-actions.json`. The run ends in `startup_failure` before any job starts, with no logs; its web page gives the reason, under Annotations.

- A PR that brings in a new third-party action or image adds its pattern to the file, and Michael adds it in Settings → Actions → General before the PR's CI can start. A `docker://` step needs a pattern of its own: `rhysd/actionlint@*` doesn't cover `docker://rhysd/actionlint:…`.
- `tests/unit/scripts/allowed-actions.test.ts` fails, in the commit hook too, on a `uses:` no pattern covers. A session opens with a note when the file and the setting differ (`scripts/allowed-actions-drift.sh`, a SessionStart hook).

**Nightly** (`.github/workflows/nightly.yml`) can also be started by hand from the Actions tab. It runs:

- the Playwright suite on Firefox;
- zizmor online, which also runs on a pull request that changes anything under `.github`, where a finding shows red without blocking the merge, as it isn't a required check;
- the Email Routing check (`npm run email-routing-check`; `docs/deploy.md`, Account prerequisites) and the Passage check (`npm run passage-check`; `docs/deploy.md`, Passage endpoint), which also run on a pull request that changes either's files or `wrangler.jsonc`.

A pull request that changes its failure report previews it against the newest failed run.

**After a push to `main`**, two more run:

- **Merge audit** (`merge-audit.yml`, `scripts/audit-merge.sh`) fails when the commit came from a PR with neither a `Code review: passed at <head>` comment nor the `ready-for-human` label. It is the backstop behind the required `PR gate` status (`docs/merging.md`). Each session opens with the streak (`scripts/merge-audit-streak.sh`, a SessionStart hook).
- **Conflict watch** (`conflict-watch.yml`, `scripts/flag-conflicts.sh`) comments on each open `ready-for-human` PR that no longer merges cleanly with main, and removes the comment once a push to that PR resolves it. GitHub skips pull-request runs while a PR conflicts.

**Where CI's time goes.** Measure before and after a change meant to speed CI up:

- `npm run ci-times` prints recent runs with each job's minutes and every step over 60 s (`--limit`, `--branch`, `--job`, `--slow <seconds>`, `--workflow nightly.yml`). A re-run's total spans the wait before it, so compare first attempts.
- `npm run test-times -- [--slow <seconds>] <spec or Playwright args>` runs browser tests (Chromium and WebKit at CI's 2 workers, unless the args name projects or workers) and prints each project's run and skipped tests and worker-seconds, then every test over 5 s with its time in each project. Size a speed-up from it, not from one project's time.

## Diagrams

`npm run diagrams` (`scripts/diagrams.ts`) runs this repo's Mermaid on every `mermaid` block in the tracked Markdown outside lists and blockquotes, and names the file and line of each one it rejects. `npm test` runs it too, so a broken diagram fails the pre-commit hook and CI.

The check parses; it doesn't draw, and GitHub's Mermaid version isn't this repo's. So before handing over `review-passed` for a PR that adds or changes a diagram, open the PR's rich diff of that file in Chrome (the Files changed tab, then the file's rich-diff button) and confirm each changed diagram draws, with no labels stacked on one another.

## Workflow changes

`tests/unit/scripts/workflows.test.ts` tests a workflow's steps like any script: it runs a step's `run:` block under bash with stubs and checks a step's `if:`.

CODING_STANDARDS.md, Workflows, holds the rest. Two of its rules are steps to take before review: show on a throwaway run any path the PR's own run can't reach (a schedule, the **Run workflow** button, a step skipped on pull requests), and any write made with the workflow's token. Then read the first real run after merge too.

To wait for a throwaway workflow's run, match its name in `gh run list -R <repo> --branch=<branch> --json databaseId,name,status,conclusion`. `--workflow=<file>` finds only workflows on main, and fails with `HTTP 404: workflow … not found on the default branch` for one that is only on the PR.

## Merging

Review, the `PR gate` status, and merging each kind of PR: `docs/merging.md`.
