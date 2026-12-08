import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator, type Page } from "@playwright/test";
import {
  expectPlaying,
  playerBar,
  serveEpisodeAudio,
  startEpisode,
} from "./player";

// The Episodes archive, the hymnal index: the latest Episode featured, the
// rest in rows under their years, each playable in place.
const PAGE = "/episodes";

const row = (page: Page, title: string) =>
  page.getByRole("listitem").filter({
    has: page.getByRole("heading", { level: 3, name: title }),
  });

const latest = (page: Page) =>
  page.getByRole("region", { name: "Latest Episode" });

/**
 * Where a finished Episode's date, length, check and label sit, in pixels,
 * measured from the text itself so the markup around it doesn't matter.
 */
async function detailsLayout(episode: Locator) {
  await expect(episode.getByText("Finished")).toBeVisible();
  return episode.evaluate(async (element) => {
    await document.fonts.ready;
    const textRect = (pattern: RegExp) => {
      const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
      while (walker.nextNode()) {
        const node = walker.currentNode;
        const match = pattern.exec(node.textContent ?? "");
        if (!match) continue;
        const range = document.createRange();
        range.setStart(node, match.index);
        range.setEnd(node, match.index + match[0].length);
        return range.getBoundingClientRect();
      }
      throw new Error(`No text matches ${pattern}`);
    };
    const date = textRect(/[A-Z][a-z]{2} \d{1,2}, \d{4}/);
    const length = textRect(/(\d+ hr )?\d+ min/);
    const label = textRect(/Finished/);
    const check = element
      .querySelector("svg.lucide-check")
      ?.getBoundingClientRect();
    if (!check) throw new Error("No check beside the label");
    return {
      dateToLength: length.left - date.right,
      lengthToLabel: label.left - length.right,
      labelDrop: label.top - length.top,
      checkToLabel: label.left - check.right,
      checkOffCenter:
        check.top + check.height / 2 - (label.top + label.height / 2),
    };
  });
}

test.describe("Episodes", () => {
  test("is reached from the navigation", async ({ page }) => {
    await page.goto("/");
    // At phone width the menu holds the navigation.
    const menu = page.getByRole("button", { name: "Open menu" });
    if (await menu.isVisible()) await menu.click();
    await page
      .getByRole("navigation", { name: "Main" })
      .getByRole("link", { name: "Episodes" })
      .click();
    await expect(
      page.getByRole("heading", { level: 1, name: "Episodes" })
    ).toBeVisible();
  });

  // Episode Listen links show only on the home page's latest Episode and on
  // Episode pages; home.spec.ts finds them on the home page's card.
  test("offers no podcast apps on its featured card or rows", async ({
    page,
  }) => {
    await page.goto(PAGE);
    await expect(
      page.getByRole("heading", { level: 3, name: "Is Humor a Virtue?" })
    ).toBeVisible();
    await expect(page.getByRole("list", { name: "or listen on" })).toHaveCount(
      0
    );
  });

  test("plays a row's Episode in place, without leaving the archive", async ({
    page,
  }) => {
    await serveEpisodeAudio(page);
    await page.goto(PAGE);
    await startEpisode(page, "Play Episode 2");
    await expect(playerBar(page)).toContainText("The Holy Fool");
    await expectPlaying(page);
    await expect(page).toHaveURL(/\/episodes$/);
  });

  test("leads from a row to its Episode page", async ({ page }) => {
    await page.goto(PAGE);
    await row(page, "The Holy Fool")
      .getByRole("link", { name: "The Holy Fool" })
      .click();
    await expect(page).toHaveURL(/\/episodes\/2$/);
    await expect(
      page.getByRole("heading", { level: 1, name: "The Holy Fool" })
    ).toBeVisible();
  });

  test("marks an Episode heard to the end on this device", async ({ page }) => {
    // This device heard Episode 2 to the end on an earlier visit.
    await page.addInitScript(() => {
      const guid = "https://api.spreaker.com/episode/70000003";
      localStorage.setItem(
        "player",
        JSON.stringify({ positions: {}, finished: [guid], lastPlayed: null })
      );
    });
    await page.goto(PAGE);
    await expect(row(page, "The Holy Fool")).toContainText("Finished");
    // Episode 3 wasn't heard, so the same check finds no mark there.
    await expect(row(page, "Mockery and the Prophets")).not.toContainText(
      "Finished"
    );
  });

  test.describe("with the latest Episode and Episode 3 finished", () => {
    test.beforeEach(async ({ page }) => {
      await page.addInitScript(() => {
        const finished = ["70000006", "70000004"].map(
          (id) => `https://api.spreaker.com/episode/${id}`
        );
        localStorage.setItem(
          "player",
          JSON.stringify({ positions: {}, finished, lastPlayed: null })
        );
      });
    });

    test("spaces and aligns the featured card's details as a row's", async ({
      page,
    }) => {
      await page.goto(PAGE);
      const card = await detailsLayout(latest(page));
      const inRow = await detailsLayout(row(page, "Mockery and the Prophets"));
      for (const key of ["dateToLength", "lengthToLabel", "labelDrop"] as const)
        expect(card[key], key).toBeCloseTo(inRow[key], 0);
    });

    test("keeps the check beside its label when the details wrap", async ({
      page,
    }) => {
      // The fixture's details still fit on one line at 300 px.
      await page.setViewportSize({ width: 240, height: 800 });
      await page.goto(PAGE);
      const { labelDrop, checkToLabel, checkOffCenter } = await detailsLayout(
        latest(page)
      );
      // The label is on a later line than the length, so the details did wrap.
      expect(labelDrop).toBeGreaterThan(10);
      expect(checkToLabel).toBeCloseTo(4, 0);
      expect(Math.abs(checkOffCenter)).toBeLessThan(2);
    });
  });

  test("has no horizontal scroll", async ({ page }) => {
    await page.goto(PAGE);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });

  for (const colorScheme of ["light", "dark"] as const) {
    test(`has no detectable accessibility violations (${colorScheme})`, async ({
      page,
    }) => {
      await page.emulateMedia({ colorScheme });
      await page.goto(PAGE);
      const results = await new AxeBuilder({ page }).analyze();
      expect(results.violations).toEqual([]);
    });
  }
});
