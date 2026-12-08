# Testing

The site is tested in three layers. Each runs locally with one command. In CI, unit tests run on every pull request, and the other two on every one but a docs-only one (In CI, below). Tests are written first, using the `tdd` skill; the seams they sit at are listed under "Testing Decisions" in `docs/spec.md`.

## Before you start

```bash
npm install
npx playwright install chromium webkit   # once, and after Playwright upgrades
```

Add `firefox` to that install if you want to run the nightly browser locally.

Use the Node major `.nvmrc` pins, which CI runs (`nvm use`). The commit hooks, `npm test`, `test:watch` and `test:coverage` switch to it themselves when nvm has it installed (`scripts/pinned-node.sh`), since another major can fail a test CI passes: Node 26 fails one of `tests/unit/lib/player-browser.test.ts` that 24 passes. Run one file by hand with `npm test -- <file>`; `npx jest` and the `test:e2e` scripts run under your shell's Node.

## Unit and component tests (Jest)

Jest uses Next's preset (`next/jest`), React Testing Library, and jest-axe. Tests live in `tests/`, apart from the code, so `src/` and `scripts/` hold only the code itself. A unit test mirrors the path of the code it tests under `tests/unit/` (`src/lib/feed.ts` is tested by `tests/unit/lib/feed.test.ts`, `scripts/pr-gate-git.ts` by `tests/unit/scripts/pr-gate-git.test.ts`), named `*.test.ts` or `*.test.tsx`, and imports the code through `@/`. A test that reads or runs a file by path builds it from `tests/paths.ts` (`repoRoot`, `srcDir`, `scriptsDir`), never from its own directory. One that needs a git repository takes it, or at least its `env` and `git`, from `tests/throwaway-repo.ts`, so a commit hook's `GIT_DIR` can't point it at this one; an older test that strips `GIT_*` itself moves when it next changes. Data only tests read lives in `tests/fixtures/` (the Playwright trace that `tests/unit/lib/trace-summary.test.ts` reads); a fixture the build reads, such as `src/content/feed-fixture.xml`, stays with the code. A test of the whole tree, such as `tests/unit/test-locations.test.ts`, which fails on a test or spec left under `src/` or `scripts/`, sits at the top of `tests/unit/`. So does `tests/unit/paths-exist.test.ts`, which fails on a repo path that a tracked Markdown file, code comment, workflow, commit hook or `package.json` names and the repo doesn't hold (a glob must match a file; a path git ignores, which a build makes, counts), so a move or a deletion updates what names it. `tests/unit/agent-hooks.test.ts` fails when `.claude/settings.json` and `.codex/hooks.json` run different scripts for the same event, or name one that's gone, so a hook added for Claude Code is added for Codex too. Codex skips a new or changed hook until it is trusted there (`/hooks` in its CLI), so a PR that changes `.codex/hooks.json` lists that as a step for Michael.

```bash
npm test                    # run once
npm run test:watch          # rerun on change
npm run test:coverage       # with coverage, as CI runs it
npm test -- tests/unit/lib  # one folder or file
```

- **Logic modules** live in `src/lib/`. Coverage there must stay at or above 90% of lines, or `test:coverage` fails.
- **The player store** is tested, and driven from component tests, with `FakeAudio` (`src/lib/fake-audio.ts`). It copies the `<audio>` element's behaviour that the store depends on; its header lists where it differs.
- **Component tests** assert what a user sees and include an accessibility check:

  ```tsx
  const { container } = render(<Home />);
  expect(await axe(container)).toHaveNoViolations();
  ```

A test that writes to `console.error` or `console.warn` fails (`jest.setup.ts`), since React reports bugs such as an update outside `act()` that way. A test that expects an error stubs it with `jest.spyOn(console, "error").mockImplementation(() => {})`. A component that loads something after rendering (Motion's features under `MotionProvider`) needs that to land inside `act()` before the test checks it, as the style guide test does. A component that renders a `<script>` the browser would run, such as `WebAnalytics`, is tested as built HTML, `renderToStaticMarkup` into a container, as `tests/unit/components/web-analytics.test.tsx` does: React warns when the client creates one. A data block (`type="application/ld+json"`, as `JsonLd` renders) draws no warning.

`npm run check` runs ESLint, the type check, and the whole Jest suite. The pre-commit and pre-merge-commit hooks run it, so a commit or merge with a lint error, type error, or failing test is refused, and the pre-push hook refuses a branch missing commits from `origin/main`. Each hook in `.husky/` says why.

### Dependencies that ship only as ES modules

Jest loads code as CommonJS and doesn't transform `node_modules`, so a package published only as ES modules fails at import with `SyntaxError: Cannot use import statement outside a module` (or `Unexpected token 'export'`), even though `next build` works. The fix is to list the package in `transpilePackages` in `next.config.ts` (add the option if it isn't there yet), which `next/jest` also reads. List the ES-module-only packages it imports too: the error names one package at a time, so rerun Jest until it passes, and leave a comment saying which module needs them.

## Browser tests (Playwright)

Playwright drives the **built static site** in `out/`, served the same way the host serves it, never the dev server. Build first:

```bash
npm run build
npm run test:e2e            # Chromium and WebKit, phone and desktop
npm run test:e2e:firefox    # Firefox, phone and desktop (nightly in CI)
npx playwright test --ui    # interactive runner
```

To show a refactor leaves `out/` as main builds it, build each side and compare what a visitor gets, not the files. Every page differs between two builds: the build ID and chunk hashes change, and React's streamed `<script>` data can arrive in another order, moving a tag within `<head>`. So compare `build-manifest.json` and each output that isn't a page byte for byte, and each page as its `<body>` without scripts, in order, and its `<head>` tags as a set. #247 checked the fixture, the empty feed and `FEED=live` that way. Build main's side in a worktree of its own (`git worktree add --detach <dir> origin/main`, then `npm ci` and the same build command, with the same `BUILD_COMMIT`; `git worktree remove --force <dir>` after). Copy the branch's `public/images/` in before building, or the build remakes every image (Images, below); `npm run images` remakes any whose stamp differs. It needs its own `node_modules`: Turbopack refuses a symlink to another checkout's, which resolves outside the project root (#248).

Specs live in `tests/e2e/`. Every page gets an axe scan (`@axe-core/playwright`) and a no-horizontal-scroll check at phone width. `tests/e2e/sweep.spec.ts` holds what must be true everywhere, on each page in `out/` that search engines may list, and the 404 page, so a new public page or Episode address is swept without being listed: axe in both themes with reduced motion, nothing animating without end under reduced motion, and no overflow at 320 px. It also scans each of the style guide's buttons while hovered, since axe sees only the state a page is in, and the player playing, paused, failed, and offering to resume. The hover scan runs only in the desktop projects, since the emulated phones report no hover and Tailwind's hover styles never apply there (Firefox's phone project does hover, but its desktop project covers the same styles); the 320 px fit and the player's states run only in the phone projects, which a desktop project squeezed to 320 px would only copy (#210). A phone project is one narrower than Tailwind's md breakpoint (`isPhone` in `tests/e2e/breakpoints.ts`, which holds the breakpoints the specs branch on), so Firefox's phone project counts. To show an axe check can still fail, force poor contrast on an element with text: set `color`, `background` and `transition: none`, each `!important`, on it and its descendants (`[data-hovered], [data-hovered] *`). axe's contrast rule skips an element with no text, and a child's own color or a transition still running hides the forced one (#199). To sweep the real content, not the fixture, run `FEED=live npm run build` first; the one check that fails then is the one that the fixture's Bonus and Trailer pages exist. Project names follow `<browser>-<size>`, so `--project=webkit-phone` runs a single combination. A `test.skip` that depends on the project still lists the test under `--list`, since it is decided as the test runs; to see which tests a project runs, read a run's skipped counts (`npm run test-times`, below).

Every build but a deploy reads the fixture feed, `src/content/feed-fixture.xml`, whatever the live feed holds (docs/deploy.md), so tests can count on its Episodes, bonus, trailer, and Transcripts. A build reads it once, in `npm run snapshot`, into `.feed-snapshot.json`, which the pages read. Jest needs no build first: `jest.setup.ts` puts `tests/fixture-feed.ts` in place of `src/content/feed.ts`, which reads the same fixture through the same module (`src/lib/episode-feed.ts`) with the snapshot held in memory. The site before Episode 1 is published has its own build. `FEED=empty` swaps the Feed for `src/content/feed-fixture-empty.xml`, a channel with no Episodes, and runs only the tests tagged `@empty-feed` (`tests/e2e/coming-soon.spec.ts`), which the normal run leaves out:

```bash
npm run build:empty-feed
npm run test:e2e:empty-feed
npm run build               # before testing the normal site again
```

One spec on its own still needs the variable: `FEED=empty npx playwright test tests/e2e/coming-soon.spec.ts --project='chromium-*'`. Without it, Playwright skips the `@empty-feed` tests and reports "No tests found".

That build is the only check that every route still exports with no Episodes, since a static export refuses a route with no pages (CODING_STANDARDS.md, React).

CI runners are slower than a laptop, so a timing assertion ("finishes at once") first waits for a state that proves the code it times has loaded, such as the first animation completing; otherwise it measures the download, passes locally, and fails in CI. Then it counts rendered frames, not milliseconds: it waits for the thing it times to begin, such as the replayed element mounting, awaits two `requestAnimationFrame`s inside `evaluate`, and measures once. CI's WebKit sometimes renders no frames for most of a second, and Motion applies even an instant reduced-motion value on the next frame, so a short `expect.poll` window flakes there (#60). To show an element moves in, read its position as it enters the page, before any frame is drawn: a `MutationObserver` that the same `evaluate` sets up before it clicks, then an `expect.poll` until it comes to rest, as "slides in with Motion" in `tests/e2e/shell.spec.ts` does. Motion writes `initial` into the element's style when it renders. Waiting for a frame partway through the slide failed there on every try under load (#209). Likewise, let an opening animation finish before an axe scan, since axe samples colors mid-fade. A reveal on scroll (`whileInView` with `once`) plays only while its element is on screen, so a test holds each element in view until it shows; a quick scroll can pass it before Motion has loaded, and WebKit drops a scroll made while the page is still loading. `reveal()` in `tests/e2e/hero-story.ts` repeats the scroll until the element shows.

Reduced motion sets every element's `transition-duration` to 0.01ms (`globals.css`), and `transition-property` defaults to `all`, so under it any style change starts a transition that `getAnimations()` can catch still running. A test counting an element's animations counts only keyframe ones (`a instanceof CSSAnimation`), as `zooms()` in `tests/e2e/gallery.spec.ts` does; counting them all failed WebKit about one run in twenty (#25).

To test that reduced motion keeps an element from moving, wait until Motion has taken over (`motionLoaded()`), record the element's offset on every frame as it fades in (`offsetsAsItAppears()`), and expect none between its two positions; the same check with motion on finds them, which is the sibling case `CODING_STANDARDS.md` asks for. Checking the transform once the fade has finished passes either way, and so does checking the first visible frame, since Motion snaps the transform a frame after the fade begins (#20).

Playwright's actions (`click`, `scrollIntoViewIfNeeded`) wait for an element to hold still, so one that animates without end, such as a painting band's slow zoom, stalls them until the test times out; scroll it with `locator.evaluate((el) => el.scrollIntoView())`.

Playwright can act before React has hydrated a page, when a field shows but its handlers aren't attached yet; a loaded machine widens that window. Forms are disabled until hydration (`CODING_STANDARDS.md`, React), and Playwright waits for a field to be enabled before it types, so their tests need nothing more. To test that guard, abort the page's scripts so it never hydrates, check a script was in fact aborted, and expect the fields disabled, as "stays disabled until its script runs" in `tests/e2e/speak-freely.spec.ts` does. A Play button waits for the player instead: `startEpisode()` in `tests/e2e/player.ts`.

A test about a page's own content looks inside `page.getByRole("main")`, so the header and footer can change without breaking it: in #117, the footer's new Explore, Listen and Follow headings broke a Gallery test that counted every level-2 heading on the page.

Next renders its route announcer as `role="alert"` on every page, so `page.getByRole("alert")` finds two elements; scope it to the component (`page.getByRole("form").getByRole("alert")`).

Desktop WebKit's Tab moves only between text fields, as Safari does by default, skipping buttons, Radix's checkbox and select triggers included; a keyboard test `focus()`es the control, then presses keys.

To test a page whose scripts fail to load, abort only the scripts (`page.route(/\/_next\/static\/chunks\/.*\.js/, …)`): Next serves the stylesheet from the same folder, so blocking the whole folder also takes away the CSS.

A test that plays an Episode uses the helpers in `tests/e2e/player.ts`: its audio route serves byte ranges, without which Chromium ignores a seek.

CI's Linux runners have no sound card. Firefox then breaks off playback a moment after it starts (`NS_ERROR_DOM_MEDIA_MEDIASINK_ERR` in the trace's console), so the player shows its failure and any test still looking for Pause fails, though the audio did play. `nightly.yml` gives it a silent PulseAudio sink. A player test that fails only on Firefox in CI and passes locally: check there first.

Browsers report a failed `<audio>` differently: Chromium fires `error` and then `pause`, while Firefox and WebKit fire only `error`, and `audio.paused` can stay false after one. To test a failure, check what the player shows, not `audio.paused`. `FakeAudio` copies Chromium's order, the harder of the two for the store.

Sessions on this machine build and test in parallel. Each worktree serves its build on its own port (derived from its path in `playwright.config.ts`), and a run fails if that port is taken rather than testing whatever already listens there; stop the stray server (`lsof -nP -iTCP:<port> -sTCP:LISTEN`) and rerun. When tests a change didn't touch time out locally, check `uptime` before suspecting the code: a load average far above the core count slows every browser.

A scheduled Nightly that fails opens an issue titled "Nightly is failing", or comments on the one still open, naming each failed test with its first error, each test that passed near its timeout, each that passed only on a retry, each Email Routing problem, a zizmor (online) failure, and the run; when it names nothing else, it names each other failed job. In CI, `tests/e2e/near-timeout-reporter.ts` names a test that passed using over 60% of its timeout: a warning on other CI runs, a failure on Nightly (`NEAR_TIMEOUT_FAILS`), so a test creeping toward its limit is seen before a slower runner times it out (#199). CI also retries a failed test twice, which leaves a flaky one's run green, so `tests/e2e/flaky-reporter.ts` names each test that passed only on a retry, with its first error, in the same two ways (`FLAKY_FAILS`): `seo.spec.ts` timed out in 2 of 16 green runs before anyone saw it (#324). `npm run report-nightly -- --dry-run` prints what it would say for the newest failed run, so it only shows the advice that run's failed jobs earn. A change to one job's advice previews with `--dry-run --failed-job "<job name>"` (repeatable), which prints the report for those jobs without asking GitHub.

On each pull request that builds, `npm run dropped-tests` adds a `::warning::` naming any browser test the base has and the head doesn't. It needs `out/`; a rename shows as a drop too.

When a run fails in CI, the HTML report is attached to the workflow run as `playwright-report`. A failure that won't reproduce locally is usually timing: `gh run download <run-id> -n playwright-report -D playwright-report/<run-id>` (git ignores the folder, and a download refuses to overwrite an earlier one), then run `npm run trace -- playwright-report/<run-id>/data/<hash>.zip` on the failing test's trace (one zip per failure; the first line printed names the test, its browser and its viewport, or says it names no test, as when the test opened no browser) to see what loaded around the failing step. It prints one timeline: each step and page action with its start, end and error, console messages, page errors, failed requests, and screencast frames with the gap since the last one. Each frame row gives the path of its image, unzipped to a temporary folder, so open the frames around the failing step.

## Performance (Lighthouse CI)

Lighthouse runs against the built site with its default mobile emulation (a mid-range phone on a throttled connection), three times per page.

```bash
npm run build
npm run lighthouse
npm run lighthouse -- /styleguide/paintings.html   # only the pages named
```

The budget lives in `lighthouserc.json`. Each figure is asserted on its median across the three runs (`aggregationMethod: "median"`), and the run fails if any of these is exceeded. Lighthouse CI's default asserts on the best run, which let #14's preview pass with two of its three runs over budget.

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

The four pages on 3.6 s are `/`, `/gallery.html`, `/styleguide/paintings.html`, and `/styleguide/home/simple.html`: CI's runs swing them across 3.2 s on unchanged bytes. Text-led pages keep 3.2 s. Lighthouse's LCP discovery check (`lcp-discovery-insight`, asserted for every page) fails a page whose largest paint is an image that loads lazily or without `fetchpriority="high"`; a page whose largest paint is text isn't checked.

`/` is the first page measured, and all three blocking-time failures in the 150 CI runs up to #170 were on it and fell run by run (3168, 214, 19 ms in #170). That points to the runner warming up, though nothing has tested it, so `scripts/lighthouse.sh` runs `/` once first, unmeasured. A later failure on `/` that falls the same way means the warm-up didn't cover it.

Locally, `/` measures about 3.2 s on main's own unchanged build, so judge a change to `/` by the early bytes `lighthouse:compare` prints, not by its simulated time.

Why each budget sits where it does, with the measurements behind every change to it: `docs/lighthouse-history.md`. Read it before changing a budget.

`lighthouserc.json` sets the two budgets in its `assertMatrix`. One entry carries every other assertion for every page. The two LCP entries share one URL pattern, the second negated, so a page added later takes 3.2 s unless it joins the pattern. A unit test (`tests/unit/lib/lighthouse.test.ts`) fails if any page matches both LCP entries or neither, and the summary's "near the LCP budget" mark measures each page against its own budget.

Before pushing a change that `CODING_STANDARDS.md`, Performance ("A change to the first screen shows its cost") covers, compare it with main; that rule also says which changes are exempt. It measures this checkout as it stands, uncommitted changes included. It builds both sides, which takes several minutes, so run it in the background.

```bash
npm run lighthouse:compare              # every budgeted page, against origin/main
npm run lighthouse:compare -- /styleguide/home/simple.html   # only the pages named
npm run lighthouse:compare -- <base-ref> [<page>...]
```

It prints each page's simulated and observed LCP and FCP beside the base, with the bytes of each resource type requested before the observed paint, exact to the byte, and the early files that changed. A file that kept its name, such as the page's own document, shows its bytes on each side. A bundler renames a file whose contents change, so each side also lists the files only it fetched, by name and size, and the stylesheet that grew shows as one name on each side. Those bytes are what the simulated figures track: a page that really paints in 40 ms still scores its LCP from everything it fetched by then, so trim early bytes rather than chase the paint. It also names each font file fetched before the paint, so an unexpected one shows by name rather than hiding in the total, and each page's LCP element: an image paints only after its own request on top of those bytes, so an image-led page sits higher than a text-led one with the same early bytes. A page the base doesn't have yet, such as a new one, shows "–" on the base's side.

After the figures, it prints the stylesheet rules that changed, as a diff of each page's early stylesheets (formatted, since the bundler renames a changed file), each distinct change once under the pages it reached. A utility new to the stylesheet every page loads shows there by name, such as `+ .w-40 { width: calc(var(--spacing) * 40); }` for the About page's first portrait width in #26, which then moved to `w-48`, a width the site already compiled.

Locally, a page's simulated LCP varies by up to half a second between runs of the same build as the machine's load changes, while its early bytes don't: `/` measured 3.06 s and then 2.56 s from identical bytes in #20. Judge a change with `lighthouse:compare`, which measures both checkouts under the same load, and read its early bytes before its simulated times. A page whose runs of one build land more than a step apart (below) prints "runs disagree" with each run, so a median that moved on unchanged bytes shows as noise without a second run: #51's style guide home ran 2,779, 3,353 and 3,353 ms, against main's 2,779 median in the same comparison.

A simulated time moves in steps of about one round trip (roughly 150 ms), not smoothly, so a page just under its budget can cross it on a few hundred extra bytes, and the same bytes then fail on most runs. The summary marks a page "near the LCP budget" when any run lands within one step of it, listing every run: the median alone hides a page that crosses on one run in three. To find which bytes tipped it, read which early type grew and which files differ in `lighthouse:compare`, then build once without the suspect component and measure that page alone (`npm run lighthouse -- <page>`). In #19, the player dock in the root layout was handed the whole Episode-page copy for three labels: 1 KB more document on every page took the simple home mockup from 3.05 s to 3.20 s. In #23, the Transcript's Tailwind mask and transition utilities grew the stylesheet every page loads by 373 bytes; main's own CI runs of that mockup landed at 2.63, 3.30 and 2.64 s, and the PR's two runs in three over 3.2 s failed it.

A Server Component's markup reaches the page twice: in its HTML, and again in the data React reads to take the page over. So whatever the header or footer draws inline is paid twice on every page. In #117, the Amazon Music wordmark's 6.8 KB outline, drawn inline in the footer, added 5 to 6.5 KB to every page's early document, and the simulated LCP of six pages rose about 150 ms. It now lives in `public/icons/` as a symbol, drawn with `<use>`, and `tests/unit/components/mark.test.ts` fails on any outline drawn inline past 2,500 characters. To estimate a page's document before a full comparison, gzip it from the build on each side: `gzip -c out/404.html | wc -c`.

To see which modules make up a page's early script, ask Turbopack rather than reading the minified chunks: `npx next analyze --output` (about 2 s, no build artifacts), then `npx next analyze export --route /styleguide/home/simple` for JSON Lines. Each `part` record gives one source file's `compressed_size` inside one output file; a `group` record of kind `bootstrap` or `render_dependent` lists the outputs a page loads up front, `async` the ones loaded later, such as Motion. Sizes are gzipped per module, so they add up to more than the chunks' transfer. On #94's build, about 131 KB of the 164 KB early script was React and Next.js, a floor no app change moves; `.out-of-scope/early-bytes-floor.md` gives what else #94 found there and left alone.

After the run, `npm run lighthouse` prints each page's median figures: simulated and observed LCP and FCP, the bytes of each type fetched before the paint, each early font file by name, the LCP element (and the file it waited on, when it is an image), and any page near the LCP budget (`scripts/lighthouse-summary.ts`, its logic in `src/lib/lighthouse.ts`). Reports are written to `.lighthouseci/reports/` and attached to each CI run as `lighthouse-reports`. They are not uploaded anywhere public. To read CI's figures, download them and summarise them in the same way:

```bash
gh run download <run-id> -n lighthouse-reports -D /tmp/lh
npx tsx scripts/lighthouse-summary.ts "CI=/tmp/lh"
```

To see how far each page moves between CI runs, which is what a budget has to hold, read the spread across main's recent runs:

```bash
npm run lighthouse:spread        # main's last 10 CI runs
npm run lighthouse:spread -- 30  # its last 30, as far back as CI keeps reports (14 days)
```

It prints each page's range of medians and of single runs, with the range of its early bytes beside them: a page whose bytes moved swung for a reason, not on noise.

To show that a budget still catches a regression, measure main's own build with one file made heavier. `gh run download <run-id> -n site -D out` puts a CI run's build in `out/` without building, for a run of the last day: CI keeps `site` for one day, the reports for 14. The summary's LCP element line names the image the largest paint waited on; append incompressible bytes to it (`head -c 200000 /dev/urandom >> out/<that file>`, never zeros, which the Lighthouse server's gzip shrinks to nothing) and run `npm run lighthouse -- <page>`.

When a page is added, add its URL to `ci.collect.url` in `lighthouserc.json`. If CI's runs of it then swing across 3.2 s on unchanged bytes, as the pages above did, add its path to their pattern in both LCP entries and its budget to the unit test.

## Images

Every image the content shows is a file under `public/` with its pixel size in the content record; `npm run images` (run by `build` and `dev`, `scripts/images.ts`) makes its responsive set in `public/images/`, AVIF and WebP at each width next/image asks for, plus a portrait crop around a painting's focal point for phones. It fails the build if a file is missing or its size doesn't match the content. A phone downloads 30 to 60 KB per painting at Lighthouse's emulated screen and up to about 150 KB on a 3× screen; the encoding settings in `src/lib/phone-budget.ts` are tuned for that, and the build fails if a painting's AVIF a phone would fetch passes 180 KB, naming every painting over it at once. "Phone" there means one held upright, up to 430 CSS px wide; turned sideways it gets the desktop layout and larger files, which aren't checked.

Making them takes about 13 minutes on a CI runner, so every job that builds restores them first (`.github/actions/image-cache`). `scripts/images.ts` stamps each folder with what made it (the source, the plan, sharp's version, and the contents of `scripts/images.ts` and `src/lib/phone-budget.ts`) and remakes and rechecks any that differ, so an old cache can't ship a stale image or slip past the phone budget.

To add a public-domain painting, `npm run add-painting -- "<File:… or its Commons page address>" <slug> [--detail l,t,w,h]` saves it to `public/paintings/` and prints its entry for `src/content/paintings.ts`; the build fails until its alt text, medium, collection, and focal point are written. It also writes a copy ruled in tenths to read the focal point off, and estimates what a phone would download. A sheet or print whose paper grain or hatching puts it over budget can keep just its subject with `--detail left,top,width,height` (fractions of the file), as #25 did for Holbein's Folly; the entry records the cut.

## Fonts

The three typefaces are self-hosted from `src/fonts/`, each face split in two the way Google Fonts splits a family: a subset holding Google's latin subset plus the accented letters the content uses (the ń of Stańczyk), and a rest file holding every other glyph the typeface has. Each declares its unicode-range, so a page fetches a rest file only when it shows a letter the subset lacks, such as one in an episode title from the feed.

```bash
npm run fonts
```

`scripts/fonts.ts` downloads the upstream files from a fixed commit of google/fonts, cuts both halves of each face, and writes `src/fonts/` and `src/app/fonts.ts`: next/font reads only literal options, so the definitions are generated, and the script, not that file, is the one to edit. Its output is the same on every run until the content's letters change. Content with a letter the subsets lack fails the content test ("sets every letter in the self-hosted font subsets"); run `npm run fonts` and commit what it changes. `tests/e2e/fonts.spec.ts` checks that a page naming Fools fetches no rest file, and that their accented letters set in the brand faces.

The body face, Source Serif 4, keeps only weights 400 to 700 of its variable axis, which took the preloaded upright from 46.2 KB to 33.2 KB and the italic from 48.8 KB to 34.6 KB (#94). A body weight outside that range would quietly set at the nearest one kept, so `tests/e2e/fonts.spec.ts` fails if a page sets the body face at a weight its files don't carry. For a lighter or heavier body weight, widen `SOURCE_SERIF_WEIGHT` in `scripts/fonts.ts` and run `npm run fonts`.

## Formatting, linting, and types

```bash
npm run format              # fix formatting
npm run format:check        # what CI runs
npm run lint
npm run typecheck
npm run lint:workflows      # actionlint on .github/workflows, as CI's Lint workflows job runs it
npm run lint:shell          # shellcheck on scripts/*.sh
npm run lint:actions        # shellcheck on each run: block in .github/actions
npm run lint:zizmor         # zizmor on .github: template injection, permissions, credentials left in a checkout
```

`lint` and `typecheck` both run `next typegen` first: type-aware lint rules need the generated `next-env.d.ts` (gitignored), which types imports such as `import logo from "….webp"`.

The pre-commit hook formats staged files with Prettier, so `format:check` only fails for files committed without the hook. It also refuses staged conflict markers (`scripts/no-conflict-markers.sh`), and `.lintstagedrc` runs each linter below on the staged files it covers.

`lint:workflows` (`scripts/actionlint.sh`) downloads the actionlint release CI pins, once, into `node_modules/.cache`, and runs shellcheck on every `run:` block in a workflow through `scripts/shellcheck.sh`. It doesn't read composite actions; `lint:actions` covers theirs.

`lint:shell` (`scripts/lint-shell.sh`) runs shellcheck on `scripts/*.sh`, which actionlint doesn't reach, failing on warnings and errors: its `info` notes here are single-quoted scripts and functions it can't see called. It also fails on SC2312, a command inside `$(...)` or `<(...)` whose failure `set -e` can't see, so its empty output reads as an answer: #226's `restored-to-main.sh` listed every file as restored when git couldn't read a commit, and `merge-holds-branch.sh`, `worktree-done.sh` and two scripts since deleted with `npm run merge` (#262) passed a failed git the same way. Read the command into a variable first, or disable SC2312 on the line with the reason its failure is harmless. It downloads the shellcheck release `scripts/shellcheck.sh` pins, once, into `node_modules/.cache`. CI's **Lint workflows** job runs it.

`lint:actions` (`scripts/shellcheck-actions.ts`) shellchecks each `run:` block in `.github/actions` the same way, as bash or sh by its `shell:`, and refuses a block in any other shell, reading every `${{ }}` expression as a plain word, as actionlint does (#181). The commit hook runs it on a staged action, and CI's unit tests run it on the whole tree (`tests/unit/scripts/shellcheck-actions.test.ts`), since the **Lint workflows** job installs no packages.

`lint:zizmor` (`scripts/zizmor.sh`) downloads the zizmor release that script pins the same way, and CI's **Lint workflows** job runs it too. It runs offline there and in the commit hook. Nightly runs it online (the **zizmor (online)** job, with the run's token), which also checks each action against GitHub's security advisories and a hash-pinned action's commit against its repository (#178). A finding there fails Nightly, not a pull request's required checks, so an advisory published overnight reaches the failure report: update the action, or judge it safe. `.github/zizmor.yml` holds this repo's rules. A finding that's safe in one place gets an inline `# zizmor: ignore[rule]` with its reason alongside. zizmor doesn't flag a secret in a workflow's or job's `env`, so `tests/unit/scripts/workflows.test.ts` does.

A shell script with logic is tested from a `tests/unit/scripts/*.test.ts` that runs it for real: `merge-holds-branch.test.ts` against a throwaway repo, `smoke-check.test.ts` with stubs for `curl` and `sleep` on the `PATH`. Those tests hand the child its `PATH` through `env`. Jest's `process.env` is a copy, so a module that spawns without `env` never sees a `PATH` set in a test: code that writes through `gh` is tested with `child_process` mocked (`tests/unit/scripts/failed-run.test.ts`). #164's first test stubbed `gh` on Jest's `PATH`, and it opened real issues. The PR gate's tests (`tests/unit/lib/pr-gate/`) stub nothing on any `PATH`: they ask GitHub through `FakeGitHub`, and `fake-github-only.test.ts` fails on a `PATH` or a `gh` stand-in there.

## Dependency advisories

A session opens with the repo's open Dependabot alerts, when there are any, and apart from them those a Dependabot rule dismissed by itself, as it did `ws`'s the second it was created (#317) (`scripts/security-alerts.sh`, a SessionStart hook). Fix one in a worktree. First update the package that pulls the vulnerable one in, if a release takes the fixed version. Where none does, as Jest 30.5.2 and shadcn 4.23.0 didn't for minimatch and glob (#277), add an entry to `package.json`'s `overrides` keyed by the vulnerable majors (`"minimatch@^10": "^11.0.9"`), so other majors outside the advisory's range stay as they are. `npm audit fix` offers instead to move Jest back to 29 and shadcn to 1.0; leave that alone.

npm applies a new override only to copies the lockfile doesn't already pin, so #277's first installs left nested copies of minimatch and glob untouched. Delete the `package-lock.json` entries the override replaces (`node_modules/<parent>/node_modules/<package>` at a vulnerable version), run `npm install`, and confirm with `npm ls <package> --all` (no `invalid`, nothing in the advisory's range) and `npm audit`. The PR body lists the lockfile's version changes, read from a diff of the two lockfiles.

`npm run vulnerable-copies` fails when a package the branch updates or adds has a vulnerable copy anywhere in `package-lock.json`, and names its path (`src/lib/vulnerable-copies.ts`). CI runs it on every pull request, Dependabot's included: Dependabot's #313 updated three copies of minimatch, left the one under `glob`, and merged green, and #316 had to finish it. When it fails a Dependabot PR, make the whole fix in a worktree as above and close Dependabot's. An advisory on a package the PR leaves alone doesn't fail it, but one more copy of a package counts as an update, even at a version main has. A copy that goes doesn't count, so a fix that only removes one copy and leaves another vulnerable passes: still confirm with `npm audit`. Where no release is fixed yet, leave that package as main has it, or leave out the new dependency that brings it in.

## In CI

`.github/workflows/ci.yml` runs on every pull request and every push to `main`:

1. **Lint workflows** (actionlint, as `npm run lint:workflows`, shellcheck, as `npm run lint:shell`, and zizmor, as `npm run lint:zizmor`)
2. **Format, lint, typecheck, unit tests**, with coverage, and on pull requests `npm run vulnerable-copies` (Dependency advisories, above)
3. **Build static site**, shared with the jobs that test it
4. **Playwright** on Chromium and WebKit, with browsers cached between runs, and the coming-soon journey against its own build from the empty feed
5. **Lighthouse** with the mobile budget
6. **Dropped browser tests**, on pull requests only: warns, without failing, when one removes or renames a browser test

A pull request changing only `docs/**` or top-level `*.md` is **docs-only** (`scripts/docs-only.sh`): it runs jobs 1 and 2 and skips the rest, along with its preview, because no build step or browser test reads those files. The whole PR is judged on each push, and a PR that also changes anything else runs every job. Main's required checks count a skipped job as passed, so it merges as usual. A push to `main` always builds and runs the browser and Lighthouse jobs. If a test or build step starts reading a file under `docs/` or top-level Markdown, change the script's patterns with it; until then, a docs-only PR that breaks it first fails after merging, on that push's CI run (and its deploy, for a build step).

**The Actions allowlist.** Settings → Actions allows only GitHub-owned actions and the patterns in `.github/allowed-actions.json`, a copy of the setting as `gh api repos/{owner}/{repo}/actions/permissions/selected-actions` gives it. GitHub refuses a run that uses anything else before any job starts (`startup_failure`, with no logs), so a refused action in `ci.yml` stops its unit tests too; the commit hook's unit tests catch it first. `tests/unit/scripts/allowed-actions.test.ts` fails when a `uses:` in `.github/workflows/` or a composite action under `.github/actions/` is neither local (`./`), GitHub-owned, nor matched by a pattern there: a `rhysd/actionlint@*` pattern doesn't cover a `docker://rhysd/actionlint:…` step, which killed #281's first run. A PR that brings in a new third-party action or image adds its pattern to the file, and Michael adds it in Settings → Actions → General before the PR's CI can start. A session opens with a note when the file and the setting differ (`scripts/allowed-actions-drift.sh`, a SessionStart hook). A `startup_failure` gives its reason on the run's web page, under Annotations, while `gh run view` only guesses at "a workflow file issue": #309's PR gate run was refused for its trigger, `pull_request_target`, not for an action (#310).

`.github/workflows/nightly.yml` runs the Playwright suite on Firefox every night, audits `.github` with zizmor online, and checks the Email Routing prerequisites with a read-only Cloudflare token (`npm run email-routing-check`; `docs/deploy.md`, Account prerequisites). It can be started by hand from the Actions tab. A pull request that changes its failure report previews it against the newest failed run, and one that changes the Email Routing check's files (`scripts/email-routing-check.ts`, `src/lib/email-routing-check.ts`, `src/lib/email-destination.ts`) or `wrangler.jsonc` runs the check. One that changes anything under `.github` runs the online zizmor audit, so a vulnerable action shows red before it merges, though Nightly isn't a required check.

Two more run on every push to `main`:

- **Merge audit** (`merge-audit.yml`, `scripts/audit-merge.sh`) fails when the commit came from a PR with neither a `Code review: passed at <head>` comment nor the `ready-for-human` label. It is the backstop behind the required `PR gate` status (Merging, below), making a merge without a review loud after the fact. Before that status existed, merges went through GitHub's button and skipped the old `npm run merge`'s review check, and every one from #222 to #269 failed this audit unread; each session opens with the streak (`scripts/merge-audit-streak.sh`, a SessionStart hook).
- **Conflict watch** (`conflict-watch.yml`, `scripts/flag-conflicts.sh`) comments on each open `ready-for-human` PR that no longer merges cleanly with main, and removes the comment once a push to that PR resolves it. GitHub skips pull-request runs while a PR conflicts, so only pushes to `main` can add the comment.

**Where CI's time goes**: `npm run ci-times` prints recent runs newest first, each with its total, its wait for a runner, each job's minutes, and every step over 60 s (`--limit`, `--branch`, `--job`, `--slow <seconds>`, `--workflow nightly.yml`). Measure with it before and after a change meant to speed CI up. For where Playwright's own time goes, `npm run test-times -- [--slow <seconds>] <spec or Playwright args>` runs the tests (Chromium and WebKit at CI's 2 workers unless the args name projects or workers) and prints each project's run and skipped tests and worker-seconds, then every test over 5 s with its time in each project. Size a speed-up from it, not from one project's time: #210 expected the phone projects' hover scans to take the desktop's 9 s, and they took 3 s. A re-run's total spans the wait before it, so it says how many attempts it took; compare first attempts. #158 asked for a 20-minute build that #162 had already removed, and only the measurement showed it.

**A private repo's runner** (#145): `ubuntu-24.04` has 4 CPUs and 16 GB in a public repo, but 2 CPUs and 8 GB in a private one (GitHub's runner reference). Playwright runs half the CPUs as workers by default. To see how a test fares on the smaller runner, pin it to two CPUs in a throwaway CI job (macOS has no `taskset`): `taskset -c 0,1 npx playwright test --project='chromium-*' --project='webkit-*' --workers=2`. #208 ran it so, and #209's Motion test failed every try, as it did with 4 workers on 4 CPUs. Rewritten to read the panel's position as it enters the page (above), it passed 40 of 40, and the whole suite passed on 2 CPUs in 14.0 minutes (#215, run 43307680563), so #145 needn't run it again. A loaded laptop is no stand-in: with all 18 cores of a Mac busy, the old test passed 10 of 10 (#217), so only this CI job is evidence. Run it on any test that still waits for a frame partway through an animation.

## Workflow changes

A workflow's steps are tested like any script: `tests/unit/scripts/workflows.test.ts` runs a step's `run:` block under bash with stubs and checks a step's `if:`. CODING_STANDARDS.md, Workflows, holds the rest, and two of its rules are steps to take before review, not only checks for it: a path the PR's own run can't reach (a schedule, the **Run workflow** button, a step skipped on pull requests) is shown on a throwaway run, and so is a write made with the workflow's token; the first real run after merge is read too. #298's Start Deploy step is both, and its review had to ask: a throwaway workflow added to its PR (#303) and removed before merge started Deploy with that token on the PR's branch, where every job skips (run 45708748133), and docs/deploy.md (Transcripts) says how to read the first real run.

## Merging

`mark-ready` and `pr-status` wait about 15 minutes for CI (11 to 16 in the 52 runs after #162 cached the images; #158 measured them), nearly all of it Playwright on Chromium and WebKit, so run them in the background, unpiped, so the exit code is theirs. A slow apt mirror once held Playwright's system-package install (`install-deps`) for up to an hour; each job now stops at its `timeout-minutes` (`tests/unit/scripts/workflows.test.ts` holds every job to one), and a job that times out fails like any other. A docs-only PR (In CI, above) merges after about 2 minutes.

**Every PR** is reviewed before it merges, on committed work only: by `/code-review`, or, for a docs-only PR under 20 changed lines and any fix round on one, or a fix round on any PR that changes only docs, under 20 lines, or that only adds lines to files in `tests/`, at most 20 and none removed (`git diff --numstat <reviewed> <head>`; an edited line counts as removed), inline, without subagents, against the same standards and its ticket, each figure checked against its source. A round that removes test lines keeps its subagents: #323's second round dropped the only unit test that the Episodes page shows no Finished mark before the player loads, and its review caught it; its third restored it in 7 added lines, which still took two subagents. Take the row that fits the commits since the last review, passed or with its serious findings fixed: a fix round is reviewed from the review it answers, not from `origin/main` again. #270's fix rounds of 23, 31 and 1 lines each had a full review of the whole PR, because every row below read "after a passed review" and none had passed. A figure in a PR body (a test count, a suite total, a timing) is copied from its command's output on the PR's head: #264's body gave its new test file 25 cases from memory, and it had 23. A merge of main that leaves the PR's changes as they were needs none (`sinceReview` in `scripts/pr-gate-git.ts`, under Logic and infra PRs).

| Commits to review                                                                                                                                                                                           | Fixed point                                                                          | What it checks                                                                                                                                                                    |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The PR's first                                                                                                                                                                                              | `origin/main`                                                                        | Standards against `CODING_STANDARDS.md`, Spec against the ticket                                                                                                                  |
| After a review, a small fix round: one commit of the PR's own and nothing else (no merge, no rebase), under 50 changed lines, however many files (#255's `5bf0b7b`, 10 lines in 3 files, had a full review) | The last reviewed SHA                                                                | Lighter: Standards reads only the `CODING_STANDARDS.md` sections the diff touches; Spec rechecks the ticket's acceptance criteria (or "Done when") and any figure the fix changed |
| After a review, a merge of main that changes the PR's files, with no commit of the PR's own                                                                                                                 | None: review main's change to them, `git diff <reviewed> <head> -- <the PR's files>` | Lighter, as a small fix round: does the PR's change still hold beside main's?                                                                                                     |
| After a review, any other commits of the PR's own, review fixes included                                                                                                                                    | The last reviewed SHA (`origin/main` after a rebase)                                 | As the first review                                                                                                                                                               |

A merge of main that changes the PR's files gets its own row because #198's pin of `runs-on` reached the job #114's new step runs in, harmless there, and a merge like it can just as easily change what the PR relies on.

Fix every serious finding from a round, plus anything noticed while verifying them, before reviewing again. A wording judgement call is not serious, so it never starts a round of its own: fold it into the fix for a serious finding, reviewed with it, or leave it. Any other finding that is cheap to fix (a loose type, a gap in a test, repeated setup) is fixed before the PR opens, all in one round. Hand over the `review-passed` command once no fix is left to make, since each push makes the SHA in it stale: #323 opened with four such findings unfixed, and fixing them afterwards took two more rounds and a command that refused. A fix round that puts a file back as main has it leaves that file out of the follow-up review: `scripts/restored-to-main.sh <reviewed> <head> origin/main` lists them. Standards skips them, Spec gets the list and rechecks the ticket's acceptance criteria (or "Done when") without them, since restoring a file can silently drop part of the ticket, and they don't count toward a small fix round. #223's fix `70d0f80` restored `src/lib/nightly-report.ts` and its test, 45 of its 56 changed lines.

Before the first review of a change to how the system behaves, add the claims it retires to `tests/unit/retired-claims.test.ts` (CODING_STANDARDS.md, A doc that says how the system behaves), and search the open issues for them too, which no test reads: `gh issue list --state open --search "<phrase> in:body"`. #302's reviews found its stale wording in #301 and #304.

When a review finds nothing serious (no documented standard broken, nothing missing or wrong against the spec, a wrong figure included), record it on the reviewed head with `npm run review-passed -- <n> <reviewed full SHA>`. An agent doesn't run that itself: auto mode refuses it as self-approval (#218, #219), and refused the project allow rule that would have let it through (#226). Instead the agent hands Michael, in its reply, the commands to run next in a terminal outside the session: `npm run review-passed -- <n> <full SHA>`, then, for a visual PR, `npm run mark-ready -- <n>`. Write them bare, with no leading `!`: on #314 the pasted `! npm run review-passed …` arrived as a chat message. A `review-passed` command that arrives in chat is still Michael's to run, so the agent answers with the bare command again. The `PR gate` status (below) and `mark-ready` refuse a head without that comment, counting it only from an account with write access (author association `OWNER`, `MEMBER` or `COLLABORATOR`), since anyone can comment on a public repo whenever its interaction limit lapses (until 2027-05-23 only collaborators can, #282). They also refuse a PR that would close an issue its title doesn't name and its body's first line doesn't close ("Closes #181, closes #200."): GitHub closes any issue that follows "fix", "close" or "resolve" anywhere in the body or in a commit message, which the squash merge carries. #211's "Fix #209 before #145." closed #209, and #213's commit quoting it closed #209 again (`src/lib/pr-gate/closing-issues.ts`). And they refuse a PR that changes the header, the footer or the root layout unless its body carries `npm run lighthouse:compare` output (CODING_STANDARDS.md, Performance; `src/lib/pr-gate/first-screen-cost.ts`), so run it before review and add its figures to the body: #233 reached review without it. The pre-commit hook says so when a commit touches one of those files (`scripts/first-screen-reminder.sh`; `scripts/first-screen-files.sh` lists them).

**The `PR gate` status** holds those three rules on every PR's head, and the `Protect main` ruleset requires it beside CI's checks, so GitHub's merge button stays shut until it is green. The PR gate workflow (`.github/workflows/pr-gate.yml`) sets it whenever the PR changes (a push, an edit to its title or body, a label) or a comment is added, edited or deleted, running main's code, never the PR's: `scripts/pr-gate-check.ts`, its logic in `src/lib/pr-gate/check.ts`. The status says the first refusal line, cut to 140 characters, and links the run, whose log has the whole refusal. A new PR's status is red ("the last passed review is at no commit") until `review-passed` posts, and that comment sets it again. A read that failed sets it to `failure` naming the read, and fails the run too; the step tries once more after 20 seconds (#276's gate went red on one dropped `gh pr view`), and if that read fails as well, rerun the run once GitHub is back. Its job is named "Set the PR gate status", never "PR gate", since a check run of that name would count for the required status, and the job passes when it refuses. GitHub already blocks a PR that conflicts with main, and CI's own checks are required, so the gate repeats neither. Nor does it refuse, as `npm run merge` did until #262, a PR whose files main has meanwhile changed: CI runs on the merged code, and the review covers the PR's own files. It runs on `pull_request_target`, not `pull_request`, so main's copy of `pr-gate.yml` runs: on `pull_request` GitHub runs the PR's own copy, and a PR could rewrite its gate to pass. So a change to the gate takes effect only once it merges.

**The gate's Actions policy.** Since 2026-12-02 GitHub blocks `pull_request_target` on a public repo unless an Actions event policy allows it ([GitHub docs](https://docs.github.com/en/actions/reference/security/securely-using-pull_request_target#default-policy-for-pull_request_target), read 2026-12-07), so the gate depends on one: "PR gate may use pull_request_target" (Settings → Actions → Policies, #310). It covers only `.github/workflows/pr-gate.yml` and allows only that file's two events, `pull_request_target` and `issue_comment`. A policy is an allowlist: a workflow it covers starts on no other event, so an event added to `pr-gate.yml` needs adding to the policy too, and a policy over every workflow would stop CI, Deploy and Nightly on any event it left out. It is a repo security setting, so Michael changes it, not an agent. To read it, take its `id` from the list, which leaves out the files and events:

```bash
gh api 'repos/{owner}/{repo}/actions/policies'        # each policy's id, name and enforcement
gh api 'repos/{owner}/{repo}/actions/policies/<id>'   # the files it covers and the events it allows
```

Without it, opening, pushing to, editing or labelling a PR leaves a PR gate run that ended in `startup_failure`, with no jobs, and a new head has no `PR gate` status, so it can't merge. A comment still starts the gate, as `review-passed` did on #309, but a PR that is already green stays green through an edit that should turn it red.

**Logic and infra PRs** merge with GitHub's merge button once reviewed and every required check, `PR gate` included, is green:

```bash
npm run review-passed -- <pr-number> <reviewed full SHA>   # after review finds nothing serious
npm run pr-status -- <pr-number>                           # optional: wait for CI from the terminal
```

`pr-status` waits for checks to appear after a push and for pending ones to finish, reading them through a dropped connection for up to half an hour, and for a failed job prints its log from its first error and whether main's head fails the same check, which points at CI rather than the PR (`src/lib/pr-gate/failed-checks.ts`). It names each browser test that passed only on a retry, without failing for it (`src/lib/pr-gate/flaky-checks.ts`). A push during the wait stops it (`refuseMoved` in `src/lib/pr-gate/snapshot.ts`), so run it again for the new head: `gh` reads the checks of whatever head the PR has now, and #323's report once gave a commit the next one's. It fails a head with no `PR gate` status two minutes after the other checks finish, linking the gate's run (`src/lib/pr-gate/gate-status.ts`): GitHub refused to start #309's gate, and `pr-status`, reading only the checks there were, passed it. `gh` alone counts a cancelled check as passing, so rerun one from the link printed. Each push after a review needs its own review first, except clean merges of main that leave the PR's changes as they were (`sinceReview` in `scripts/pr-gate-git.ts`; the review rule is `src/lib/pr-gate/review.ts`): the `PR gate` check and `mark-ready` record those as a passed review of the new head, once. `review-passed` (`scripts/review-passed.ts`, its logic in `src/lib/pr-gate/review-passed.ts`) accepts a reviewed commit that only such merges follow, as when the pre-push hook makes a branch merge main before its first push (#193).

**Visual PRs** (anything a visitor sees that the diff changes; content that arrives later through the Feed or a workflow, such as a machine Transcript, doesn't count), once reviewed: check the built page with `npm run screenshots -- <path>` (phone and desktop, light and dark, kept local: the PR names each command and what it showed, as #244 did; `--click "<button>"` and the other steps in `scripts/screenshots.ts`'s header for a state reached by interaction, `--storage <key>=<json>` for one from this device's history, `--element <selector>` for just the header or footer; for a change that should leave the rest of the page as it was, shoot the same commands at `origin/main` before changing anything, and `npm run screenshots:compare -- <before> <after>` names each shot that changed and the rectangle that did, as #249's label was 165×21 on the phone), comment on the PR what the Jester should look at on the preview (CI posts its URL; it reads the live feed, so name addresses the preview has), apply the `ready-for-human` label with `npm run mark-ready -- <n>` (`scripts/mark-ready.ts`, which reads the first-screen files through `scripts/pr-gate-first-screen.ts`; it refuses an unreviewed head, waits for the head's checks and preview, and refuses unless all pass and it merges cleanly), and wait for a Jester to approve. Do not merge them yourself. `npm run pr-status -- <n>` runs the same wait without labelling (`src/lib/pr-gate/`, the PR gate that `pr-status`, `mark-ready` (`src/lib/pr-gate/mark-ready.ts`), `review-passed` and the `PR gate` status run on, #250; it decides "merges cleanly" with `git merge-tree` against a fresh fetch of main, and says `unknown (couldn't fetch)` and fails when that fetch fails); a "Conflicts with main" comment means merge `origin/main` in before the Jester looks. A font file counts as visual when it renders differently at any weight the site sets, even by a sub-pixel, as #94's did at 600 and 700.
