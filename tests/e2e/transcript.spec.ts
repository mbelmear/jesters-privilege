import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { content } from "@/content";
import { PICTURE, type Person } from "@/lib/people";
import {
  audioState,
  expectPlaying,
  playerBar,
  serveEpisodeAudio,
  startEpisode,
} from "./player";

test.beforeEach(async ({ page }) => {
  await serveEpisodeAudio(page);
});

const transcript = (page: Page) =>
  page.getByRole("region", { name: "Transcript" });

// Words from late in Episode 1's fixture Transcript, past the preview.
const lateWords = "every court needs a Fool";

test.describe("Interactive Transcript", () => {
  test("holds the full Transcript in the page's HTML, opening it on request", async ({
    page,
    request,
  }) => {
    const html = await (await request.get("/episodes/1")).text();
    expect(html).toContain(lateWords);

    await page.goto("/episodes/1");
    await expect(transcript(page)).toContainText("machine");
    const late = transcript(page).getByText(lateWords);
    await expect(late).toBeHidden();
    const expand = page.getByRole("button", {
      name: "Read the full transcript",
    });
    // A press before the page has hydrated does nothing, so press until open.
    await expect(async () => {
      if (await expand.count()) await expand.click();
      await expect(late).toBeVisible({ timeout: 1000 });
    }).toPass({ timeout: 10000 });
  });

  test("plays the Episode from a timestamp, highlighting what's being said", async ({
    page,
  }) => {
    await page.goto("/episodes/1");
    await startEpisode(page, "Play from 0:20");
    await expect
      .poll(async () => (await audioState(page)).time, { timeout: 5000 })
      .toBeGreaterThanOrEqual(20);
    await expectPlaying(page);
    await expect(transcript(page).locator("[aria-current=true]")).toContainText(
      "So the reason"
    );
  });

  test("switches the player over from another Episode", async ({ page }) => {
    await page.goto("/episodes/2");
    await startEpisode(page, "Play Episode 2");
    await expectPlaying(page);
    // A client-side navigation, so Episode 2 keeps playing on arrival.
    await page
      .getByRole("navigation", { name: "More Episodes" })
      .getByRole("link", { name: /^Previous Episode/ })
      .click();
    await expect(page).toHaveURL(/\/episodes\/1$/);
    await page.getByRole("button", { name: "Play from 0:20" }).click();
    await expect(playerBar(page)).toContainText("Celebrity Pastors");
    await expect
      .poll(async () => (await audioState(page)).time, { timeout: 5000 })
      .toBeGreaterThanOrEqual(20);
    await expectPlaying(page);
  });

  test("leaves an Episode without a Transcript without the section", async ({
    page,
  }) => {
    // The sibling tests find the section on Episode 1 by the same locator.
    await page.goto("/episodes/bonus/listener-confessions-christmas-edition");
    await expect(
      page.getByRole("heading", { level: 1, name: /Christmas Edition/ })
    ).toBeVisible();
    await expect(transcript(page)).toHaveCount(0);
  });

  test("shows the site's own Transcript of an Episode the feed links none for", async ({
    request,
  }) => {
    // The fixture's Episode 4 has only a Transcript saved on the branch.
    const html = await (await request.get("/episodes/4")).text();
    expect(html).toContain("start with a pun");
  });

  test("shows the cleaned Transcript, whose timestamps play the same moments", async ({
    page,
  }) => {
    // The fixture's Episode 4 has one, whose raw words mishear "eutrapelia".
    await page.goto("/episodes/4");
    await expect(transcript(page)).toContainText("AI");
    await expect(transcript(page)).toContainText("the virtue eutrapelia");
    await expect(transcript(page)).not.toContainText("you trapelia");
    await startEpisode(page, "Play from 0:10");
    await expect
      .poll(async () => (await audioState(page)).time, { timeout: 5000 })
      .toBeGreaterThanOrEqual(10);
    await expect(transcript(page).locator("[aria-current=true]")).toContainText(
      "the virtue eutrapelia"
    );
  });

  test("plays the Episode from a Chapter, which heads the Transcript there", async ({
    page,
  }) => {
    await page.goto("/episodes/4");
    const chapters = page.getByRole("region", { name: "Chapters" });
    const chapter = chapters.getByRole("link", {
      name: "Play from 0:29 In defense of the Puritans",
    });
    await expect(chapter).toHaveAttribute("href", "/episodes/4?t=29");
    // Once the player has started, a tap plays here; before, it follows the
    // link, so wait for Play to work.
    await startEpisode(page, "Play Episode 4");
    await chapter.click();
    await expect
      .poll(async () => (await audioState(page)).time, { timeout: 5000 })
      .toBeGreaterThanOrEqual(29);
    await expectPlaying(page);
    await expect(page).toHaveURL(/\/episodes\/4$/);
    await expect(transcript(page).locator("[aria-current=true]")).toContainText(
      "defend the Puritans"
    );

    // Past the preview, its heading waits for the Transcript to open.
    const heading = transcript(page).getByRole("heading", {
      level: 3,
      name: "In defense of the Puritans",
    });
    await expect(heading).toBeHidden();
    await page
      .getByRole("button", { name: "Read the full transcript" })
      .click();
    await expect(heading).toBeVisible();
  });

  test("opens a Chapter's link ready to play from its moment", async ({
    page,
  }) => {
    await page.goto("/episodes/4");
    const href = await page
      .getByRole("link", { name: /In defense of the Puritans$/ })
      .getAttribute("href");
    await page.goto(href ?? "no link");
    await expect(
      page.getByRole("button", { name: /^Play from 0:29/ }).first()
    ).toBeVisible();
    await expect
      .poll(async () => (await audioState(page)).paused, { timeout: 5000 })
      .toBe(true);
  });

  test("has no Chapters where an Episode has none", async ({ page }) => {
    await page.goto("/episodes/1");
    await expect(transcript(page)).toBeVisible();
    await expect(page.getByRole("region", { name: "Chapters" })).toHaveCount(0);
    await expect(transcript(page).getByRole("heading")).toHaveCount(1);
  });

  test("shows the Transcript the feed links over the site's own", async ({
    request,
  }) => {
    // The fixture saves a Transcript of Episode 1 too; the feed's wins.
    const html = await (await request.get("/episodes/1")).text();
    expect(html).toContain(lateWords);
    expect(html).not.toContain("This saved Transcript loses");
  });

  test("has no detectable accessibility violations, opened in full", async ({
    page,
  }) => {
    await page.goto("/episodes/1");
    const expand = page.getByRole("button", {
      name: "Read the full transcript",
    });
    await expect(async () => {
      if (await expand.count()) await expand.click();
      await expect(expand).toHaveCount(0, { timeout: 1000 });
    }).toPass({ timeout: 10000 });
    const results = await new AxeBuilder({ page }).analyze();
    expect(results.violations).toEqual([]);
  });
});

// Opens Episode 4's Transcript in full, pressing until the page has hydrated.
async function openInFull(page: Page) {
  await page.goto("/episodes/4");
  const expand = page.getByRole("button", { name: "Read the full transcript" });
  await expect(async () => {
    if (await expand.count()) await expand.click();
    await expect(expand).toHaveCount(0, { timeout: 1000 });
  }).toPass({ timeout: 10000 });
}

// Stubs the Worker's Passage endpoint, which out/ doesn't serve. The passage
// is made up in its answer's shape (docs/deploy.md, Passage endpoint): no ESV
// text is kept in the repo (ADR 0006).
async function stubPassage(page: Page, status: number, body: unknown) {
  await page.route("**/api/passage?*", (route) =>
    route.fulfill({ status, json: body })
  );
}

const PASSAGE = {
  ok: true,
  reference: "Ecclesiastes 3:4",
  html: '<p><b>4</b>Made-up words standing in for the passage. (<a href="http://www.esv.org">ESV</a>)</p>',
  url: "https://www.esv.org/Ecclesiastes+3:4/",
};

const { passage } = content.episodePage.transcript;

// Axe samples colors as rendered, so let the panel and its scrim finish
// fading in first, as tests/e2e/shell.spec.ts does for the menu: WebKit's
// first try caught them halfway (PR #385's CI).
const settled = (page: Page) =>
  page
    .locator('[data-slot="dialog-overlay"], [data-slot="dialog-content"]')
    .evaluateAll((els) =>
      Promise.all(
        els.flatMap((el) =>
          el.getAnimations({ subtree: true }).map((a) => a.finished)
        )
      )
    );

const scriptureNote = (page: Page) =>
  transcript(page).getByRole("button", { name: "Scripture Ecclesiastes 3:4" });

test.describe("Scripture Margin notes", () => {
  test("open the passage in a panel, with ESV on it and its link to esv.org", async ({
    page,
  }) => {
    await stubPassage(page, 200, PASSAGE);
    await openInFull(page);
    const note = scriptureNote(page);
    await expect(note).toBeVisible();
    await note.click();
    const panel = page.getByRole("dialog", { name: "Ecclesiastes 3:4" });
    await expect(panel).toContainText("Made-up words standing in");
    await expect(
      panel.getByRole("link", { name: "ESV", exact: true })
    ).toBeVisible();
    await expect(
      panel.getByRole("link", { name: passage.link.text })
    ).toHaveAttribute("href", PASSAGE.url);
    await settled(page);
    const results = await new AxeBuilder({ page }).analyze();
    expect(results.violations).toEqual([]);

    await page.keyboard.press("Escape");
    await expect(panel).toBeHidden();
    await expect(note).toBeFocused();
  });

  test("open the same panel from the Show notes, where they sit in parentheses beside a person's", async ({
    page,
  }) => {
    await stubPassage(page, 200, PASSAGE);
    // Opening the Transcript in full waits for the page to hydrate.
    await openInFull(page);
    const notes = page.getByRole("region", { name: "Show notes" });
    await expect(notes).toContainText("(Person Thomas Aquinas)");
    await notes
      .getByRole("button", { name: "Scripture Ecclesiastes 3:4" })
      .click();
    const panel = page.getByRole("dialog", { name: "Ecclesiastes 3:4" });
    await expect(panel).toContainText("Made-up words standing in");
    await page.keyboard.press("Escape");
    await expect(panel).toBeHidden();
  });

  test("offer only the esv.org link when the Worker has no key, as on a preview", async ({
    page,
  }) => {
    await stubPassage(page, 503, { ok: false, error: "no-key" });
    await openInFull(page);
    await scriptureNote(page).click();
    const panel = page.getByRole("dialog", { name: "Ecclesiastes 3:4" });
    await expect(panel).toContainText(passage.failed.text);
    await expect(
      panel.getByRole("link", { name: passage.link.text })
    ).toHaveAttribute("href", "https://www.esv.org/Ecclesiastes+3:4/");
  });
});

// The fixture's one person note, whose card is src/content/people.ts's.
const everyone: readonly Person[] = content.people;
const aquinas = everyone.find(({ name }) => name === "Thomas Aquinas");
if (!aquinas) throw new Error("src/content/people.ts has no Thomas Aquinas");
const aboutAquinas = aquinas.about.text
  .map((run) => (typeof run === "string" ? run : run.em))
  .join("");
const personNote = (page: Page, section: string) =>
  page
    .getByRole("region", { name: section })
    .getByRole("button", { name: "Person Thomas Aquinas" });
const personCard = (page: Page) =>
  page.getByRole("dialog", { name: "Thomas Aquinas" });

test.describe("Person cards", () => {
  for (const section of ["Transcript", "Show notes"]) {
    test(`open from the ${section} and close, handing focus back`, async ({
      page,
    }) => {
      // Opening the Transcript in full waits for the page to hydrate.
      await openInFull(page);
      const note = personNote(page, section);
      await note.click();
      const card = personCard(page);
      await expect(card).toContainText(aquinas.years ?? "");
      await expect(card).toContainText(aboutAquinas);
      await expect(card.getByRole("link")).toHaveCount(0);
      await settled(page);
      const results = await new AxeBuilder({ page }).analyze();
      expect(results.violations).toEqual([]);

      await page.keyboard.press("Escape");
      await expect(card).toBeHidden();
      await expect(note).toBeFocused();

      await page.keyboard.press("Enter");
      await card
        .getByRole("button", {
          name: content.episodePage.transcript.personCard.close,
        })
        .click();
      await expect(card).toBeHidden();
      await expect(note).toBeFocused();
    });
  }

  test("fetch their picture on opening, and not before", async ({ page }) => {
    const { picture } = aquinas;
    if (!picture) throw new Error("Thomas Aquinas has no picture");
    const asked: string[] = [];
    page.on("request", (request) => {
      const { pathname } = new URL(request.url());
      if (pathname.startsWith("/people/")) asked.push(pathname);
    });
    await openInFull(page);
    expect(asked).toEqual([]);
    await personNote(page, "Transcript").click();
    const shown = personCard(page).getByRole("img", { name: picture.alt });
    await expect(shown).toBeVisible();
    await expect
      .poll(() =>
        shown.evaluate((img) => (img as HTMLImageElement).naturalWidth)
      )
      .toBe(PICTURE.width);
    expect(asked).toEqual([picture.src]);
  });

  test("fit the screen", async ({ page }) => {
    await openInFull(page);
    await personNote(page, "Transcript").click();
    await settled(page);
    const box = await personCard(page).boundingBox();
    const screen = page.viewportSize();
    if (!box || !screen) throw new Error("The card has no box");
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(screen.width);
    expect(box.y + box.height).toBeLessThanOrEqual(screen.height);
  });
});

// A panel fades in by CSS, which globals.css ends at once under reduced motion.
// Read from its computed style rather than timed, so a slow frame can't decide
// it; the sibling case finds the fade.
for (const [name, note, panelOf] of [
  [
    "The passage panel",
    scriptureNote,
    (page: Page) => page.getByRole("dialog", { name: "Ecclesiastes 3:4" }),
  ],
  [
    "The Person card",
    (page: Page) => personNote(page, "Transcript"),
    personCard,
  ],
] as const) {
  for (const [reducedMotion, still] of [
    ["reduce", true],
    ["no-preference", false],
  ] as const) {
    test(`${name} opens ${still ? "without" : "with"} its fade under reducedMotion: ${reducedMotion}`, async ({
      browser,
    }) => {
      const context = await browser.newContext({
        reducedMotion,
        baseURL: test.info().project.use.baseURL,
      });
      const page = await context.newPage();
      await stubPassage(page, 200, PASSAGE);
      await openInFull(page);
      await note(page).click();
      const panel = panelOf(page);
      await expect(panel).toBeVisible();
      const seconds = await panel.evaluate((element) =>
        parseFloat(getComputedStyle(element).animationDuration)
      );
      if (still) expect(seconds).toBeLessThan(0.001);
      else expect(seconds).toBeGreaterThan(0.1);
      await context.close();
    });
  }
}
