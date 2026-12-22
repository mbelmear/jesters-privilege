// Screenshots of a page of the built site in out/, for checking a visual
// change: phone and desktop, light and dark, each the full page after
// scrolling through it (so reveals and lazy images have run), plus each
// size's first screen at full size: the phone's is where most visitors land
// from Instagram, and a full desktop page shrinks past reading (#243's had to
// be cropped). It also prints the page's tab title, which no screenshot shows.
// It refuses a missing or stale build in out/; run `npm run build` first.
// Usage:
//   npm run screenshots -- <page path> [folder] [--click <name>]... [--fill <label>=<text>]... [--drop-audio] [--submit <status>=<json>] [--grant clipboard] [--storage <key>=<json>]... [--element <selector>]... [--missing]
// A path the site doesn't have answers with the 404 page, so it fails unless
// --missing says the 404 page is the one to shoot: #123's prompt named
// /fools-gallery for the Gallery, which lives at /gallery.
//   npm run screenshots -- /styleguide/home .screenshots/home
// The steps reach a state that shows only after interaction, then the
// screen is shot as it stands (<size>-<scheme>-clicked.png). They run in the
// order given: --click presses the button or ticks the checkbox of that name,
// --fill types into the field of that label, and --drop-audio fires the
// playing Episode's audio error, as a lost connection does. Episode audio is
// served as silence (tests/e2e/player.ts), so Play really plays.
//   npm run screenshots -- /episodes/2 --click "Play Episode 2" --click "Show player controls"
//   npm run screenshots -- /episodes/1 --click "Play Episode 1" --drop-audio
// Since that silence never fails, only --drop-audio reaches the player's
// failure. The static server has no Worker: --submit answers POST /api/submit
// as it would and waits for Turnstile's test key to pass before the steps
// (tests/e2e/speak-freely.ts). Without it a send can't succeed or fail on
// purpose.
//   npm run screenshots -- /speak-freely --submit '200={"ok":true}' --fill "Message=Why skinny jeans?" --click "You can mention this on the show." --click Send
//   npm run screenshots -- /speak-freely --submit '502={"ok":false,"error":"delivery"}' --fill …
// --grant clipboard lets Share copy the link; without it the copy fails.
//   npm run screenshots -- /episodes/1 --grant clipboard --click Share
// Each --storage puts a value in localStorage before the page loads, for a
// state that comes from this device's history: an Episode heard to the end
// (its check in the archive), one partly heard (the offer to resume).
//   npm run screenshots -- /episodes --storage 'player={"positions":{},"finished":["https://api.spreaker.com/episode/70000003"],"lastPlayed":null}'
// These shoot the fixture's Episodes, as a PR's "Preview with test Episodes"
// does. Its other preview reads the live feed (deploy.yml), so its Episodes
// differ from these, and it plays their real audio.
// Each --element also shoots just the part a CSS selector names, cut from the
// full page (<size>-<scheme>-<selector>.png), for a change to the header or
// footer that a full phone page, thousands of pixels tall, shrinks past
// reading. Cut from the full page, a sticky header or player stays put.
//   npm run screenshots -- /episodes/1 --element footer
// With steps, the whole page is shot again once they've run
// (<size>-<scheme>-clicked-page.png), and each --element cut from it
// (<size>-<scheme>-clicked-<selector>.png), for what a step opens past the
// screen:
//   npm run screenshots -- /episodes/4 --click "Read the full transcript" --element "section:last-of-type"
// To see what changed between two folders of these, before and after:
//   npm run screenshots:compare -- <before folder> <after folder>
import { spawn } from "node:child_process";
import { mkdir, readdir, stat } from "node:fs/promises";
import { createServer } from "node:net";
import { join } from "node:path";
import { chromium, type Page } from "@playwright/test";
import { serveEpisodeAudio } from "../tests/e2e/player";
import { answerSubmit, passTurnstile } from "../tests/e2e/speak-freely";
import { buildFreshness, type SourceFile } from "../src/lib/build-freshness";
import {
  parseScreenshotArgs,
  SCREENSHOT_SIZES,
  type ScreenshotStep,
} from "../src/lib/screenshot-args";
import { waitForServer } from "../src/lib/wait-for-server";

const SCHEMES = ["light", "dark"] as const;

// The site's source, which a build turns into out/: its folders, and the
// config at the root that changes what a build makes.
const SOURCE_FOLDERS = ["src", "public"];
const SOURCE_FILES = ["next.config.ts", "package.json"];

// Stops before serving when out/ has no build, or one older than the source:
// serve would answer every page with a 404, or the screenshots would show old
// code. #122's first run blamed the page's address for a missing build.
async function refuseUnbuiltSite(): Promise<void> {
  const built = await stat(join("out", "index.html")).then(
    ({ mtimeMs }) => mtimeMs,
    () => null
  );
  const sources: SourceFile[] = [];
  for (const path of SOURCE_FILES) {
    sources.push({ path, modifiedMs: (await stat(path)).mtimeMs });
  }
  for (const folder of SOURCE_FOLDERS) {
    for (const entry of await readdir(folder, {
      recursive: true,
      withFileTypes: true,
    })) {
      if (!entry.isFile()) continue;
      const path = join(entry.parentPath, entry.name);
      sources.push({ path, modifiedMs: (await stat(path)).mtimeMs });
    }
  }
  const freshness = buildFreshness(built, sources);
  switch (freshness.kind) {
    case "missing":
      throw new Error("out/ has no build: run `npm run build` first");
    case "stale":
      throw new Error(
        `out/ is older than ${freshness.newest}: run \`npm run build\` again`
      );
    case "fresh":
      return;
    default: {
      const unhandled: never = freshness;
      throw new Error(`Unknown build state ${JSON.stringify(unhandled)}`);
    }
  }
}

async function main() {
  const {
    positional,
    steps,
    storage,
    elements,
    missing,
    submit,
    grantClipboard,
  } = parseScreenshotArgs(process.argv.slice(2));
  const [page, folder = ".screenshots"] = positional;
  if (!page?.startsWith("/")) {
    throw new Error(
      "Usage: npm run screenshots -- <page path such as /about> [folder] [--click <name>]... [--fill <label>=<text>]... [--drop-audio] [--submit <status>=<json>] [--grant clipboard] [--storage <key>=<json>]... [--element <selector>]... [--missing]"
    );
  }
  await refuseUnbuiltSite();
  await mkdir(folder, { recursive: true });
  const port = await freePort();
  // serve itself, not through npx, so killing it stops the server. A port the
  // system just handed out is free; other sessions serve their own builds on
  // fixed ports, and serve would quietly move off a busy one.
  const server = spawn(
    join("node_modules", ".bin", "serve"),
    [
      "out",
      "--listen",
      String(port),
      "--no-port-switching",
      "--no-request-logging",
    ],
    { stdio: ["ignore", "ignore", "inherit"] }
  );
  const exited = new Promise<never>((_, reject) => {
    server.on("exit", (code, signal) =>
      reject(
        new Error(`serve stopped (${code ?? signal ?? "?"}) on port ${port}`)
      )
    );
  });
  const browser = await Promise.race([chromium.launch(), exited]).catch(
    (error: unknown) => {
      server.kill();
      throw error;
    }
  );
  try {
    const url = `http://localhost:${port}${page}`;
    await Promise.race([
      waitForServer(url, {
        fetch,
        sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
      }),
      exited,
    ]);
    const { status } = await fetch(url);
    if (status === 404 && !missing) {
      throw new Error(
        `${page} answers with the 404 page: check its address in src/content/shell.ts, or pass --missing to shoot the 404 page`
      );
    }
    for (const [size, options] of Object.entries(SCREENSHOT_SIZES)) {
      for (const colorScheme of SCHEMES) {
        const tab = await browser.newPage({ ...options, colorScheme });
        if (grantClipboard) {
          await tab
            .context()
            .grantPermissions(["clipboard-read", "clipboard-write"]);
        }
        await serveEpisodeAudio(tab);
        if (submit) await answerSubmit(tab, submit.status, submit.body);
        await tab.addInitScript((entries) => {
          for (const [key, value] of entries) localStorage.setItem(key, value);
        }, storage);
        await tab.goto(url);
        // Lazily loaded code (Motion, for an on-scroll reveal) arrives
        // before the scroll that should trigger it.
        await tab.waitForLoadState("networkidle");
        if (colorScheme === "light") {
          if (size === "phone") console.log(`Tab title: ${await tab.title()}`);
          // The first screen's own reveal takes most of a second to rise.
          await tab.waitForTimeout(1200);
          await tab.screenshot({
            path: join(folder, `${size}-first-screen.png`),
          });
        }
        await scrollThrough(tab);
        const path = join(folder, `${size}-${colorScheme}.png`);
        await tab.screenshot({ path, fullPage: true });
        console.log(path);
        const shot = (name: string) =>
          join(folder, `${size}-${colorScheme}${name}.png`);
        await shootElements(tab, page, elements, (selector) =>
          shot(`-${selector.replace(/[^a-z0-9]+/gi, "-")}`)
        );
        if (steps.length > 0) {
          if (submit) await passTurnstile(tab);
          for (const step of steps) await take(tab, step);
          const clicked = shot("-clicked");
          await tab.screenshot({ path: clicked });
          console.log(clicked);
          // What the steps opened, whole: #365's opened Transcript ran past
          // the screen, and its --element cut showed it still shut.
          await scrollThrough(tab);
          const clickedPage = shot("-clicked-page");
          await tab.screenshot({ path: clickedPage, fullPage: true });
          console.log(clickedPage);
          await shootElements(tab, page, elements, (selector) =>
            shot(`-clicked-${selector.replace(/[^a-z0-9]+/gi, "-")}`)
          );
        }
        await tab.close();
      }
    }
  } finally {
    server.removeAllListeners("exit");
    server.kill();
    await browser.close();
  }
}

// Does one step, then lets lazily loaded UI (the player bar) arrive and
// settle.
async function take(tab: Page, step: ScreenshotStep) {
  switch (step.kind) {
    case "click": {
      const { name } = step;
      await tab
        .getByRole("button", { name, exact: true })
        .or(tab.getByRole("checkbox", { name, exact: true }))
        .click();
      return tab.waitForTimeout(1500);
    }
    case "fill":
      return tab
        .getByRole("textbox", { name: step.label, exact: true })
        .fill(step.text);
    case "drop-audio":
      await tab
        .locator("audio")
        .evaluate((audio) => audio.dispatchEvent(new Event("error")));
      return tab.waitForTimeout(800);
    default: {
      const unhandled: never = step;
      throw new Error(`Unknown step ${JSON.stringify(unhandled)}`);
    }
  }
}

// Each step pauses long enough for an on-scroll reveal to start.
// Cuts each element a selector names out of the full page, saving it where
// `path` says.
async function shootElements(
  tab: Page,
  page: string,
  selectors: readonly string[],
  path: (selector: string) => string
) {
  for (const selector of selectors) {
    // At the top of the page, as scrollThrough leaves it, the box is where
    // the element sits on the full page.
    const box = await tab.locator(selector).first().boundingBox();
    if (!box) throw new Error(`${page} shows nothing matching ${selector}`);
    const part = path(selector);
    await tab.screenshot({ path: part, fullPage: true, clip: box });
    console.log(part);
  }
}

async function scrollThrough(tab: Page) {
  const height = await tab.evaluate(() => document.body.scrollHeight);
  for (let top = 0; top <= height; top += 400) {
    await tab.evaluate((y) => window.scrollTo(0, y), top);
    await tab.waitForTimeout(200);
  }
  await tab.evaluate(() => window.scrollTo(0, 0));
  await tab.waitForTimeout(1200);
}

// A port nothing is listening on, from the system.
function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const probe = createServer();
    probe.once("error", reject);
    probe.listen(0, () => {
      const address = probe.address();
      probe.close(() =>
        typeof address === "object" && address
          ? resolve(address.port)
          : reject(new Error("The system gave no free port"))
      );
    });
  });
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
