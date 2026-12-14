import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { listen } from "@/content/listen";
import { microcopy } from "@/content/microcopy";
import { shell } from "@/content/shell";
import { site } from "@/content/site";
import { motionPresets } from "@/lib/motion";
import { UNCHECKED } from "@/lib/unchecked-tests";
import { isPhone } from "./breakpoints";

// Axe samples colors as rendered, so let an opening animation finish first.
const settled = (locator: Locator) =>
  locator.evaluate((el) =>
    Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished))
  );

const header = (page: Page) => page.getByRole("banner");

test.describe("Header", () => {
  test("is transparent at the top and solid once the page scrolls", async ({
    page,
  }) => {
    await page.goto("/styleguide");
    const background = () =>
      header(page).evaluate((el) => getComputedStyle(el).backgroundColor);
    expect(await background()).toBe("rgba(0, 0, 0, 0)");

    const height = () =>
      header(page).evaluate((el) => el.getBoundingClientRect().height);
    const fullHeight = await height();

    await page.evaluate(() => window.scrollTo(0, 600));
    await expect(header(page)).toHaveAttribute("data-scrolled", "true");
    await expect.poll(background).not.toBe("rgba(0, 0, 0, 0)");
    // Compact once scrolled.
    await expect.poll(height).toBeLessThan(fullHeight);

    await page.evaluate(() => window.scrollTo(0, 0));
    await expect(header(page)).not.toHaveAttribute("data-scrolled");
  });

  test("never covers the start of the page", async ({ page }) => {
    for (const path of ["/", "/styleguide", "/no-such-page"]) {
      await page.goto(path);
      const headerBottom = await header(page).evaluate(
        (el) => el.getBoundingClientRect().bottom
      );
      const headingTop = await page
        .getByRole("heading", { level: 1 })
        .evaluate((el) => el.getBoundingClientRect().top);
      expect(headingTop, path).toBeGreaterThanOrEqual(headerBottom);
    }
  });

  test("the skip link moves focus past the header to the content", async ({
    page,
    browserName,
  }) => {
    // WebKit only tabs to links with the "press Tab to highlight each item"
    // setting, which Playwright can't turn on.
    test.skip(browserName === "webkit", "WebKit doesn't tab to links");
    await page.goto("/");
    await page.keyboard.press("Tab");
    const skip = page.getByRole("link", { name: "Skip to content" });
    await expect(skip).toBeFocused();
    await expect(skip).toBeInViewport();
    await skip.press("Enter");
    await expect(page.getByRole("main")).toBeFocused();
  });
});

test.describe("Mobile menu", () => {
  // On phones the header's links give way to the menu.
  test.beforeEach(({ viewport }) => {
    test.skip(
      !isPhone(viewport),
      "The menu replaces the header links on phones"
    );
  });

  test("opens and closes from the keyboard, keeping focus inside", async ({
    page,
  }) => {
    await page.goto("/");
    const open = page.getByRole("button", { name: "Open menu" });
    await open.focus();
    await page.keyboard.press("Enter");

    const menu = page.getByRole("dialog", { name: "Menu" });
    await expect(menu).toBeVisible();
    await settled(menu);
    for (let step = 0; step < 8; step++) {
      await page.keyboard.press("Tab");
      expect(
        await menu.evaluate((el) => el.contains(document.activeElement))
      ).toBe(true);
    }

    await page.keyboard.press("Escape");
    await expect(menu).toBeHidden();
    await expect(open).toBeFocused();
  });

  test("passes an accessibility scan while open", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Open menu" }).click();
    const menu = page.getByRole("dialog", { name: "Menu" });
    await settled(menu);
    const results = await new AxeBuilder({ page })
      .include("[role=dialog]")
      .analyze();
    expect(results.violations).toEqual([]);
  });

  test("closes once a section is chosen", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Open menu" }).click();
    const menu = page.getByRole("dialog", { name: "Menu" });
    await menu.getByRole("link", { name: "About" }).click();
    await expect(menu).toBeHidden();
  });

  test("slides in with Motion", async ({ page }) => {
    await page.goto("/");
    const open = page.getByRole("button", { name: "Open menu" });
    const menu = page.getByRole("dialog", { name: "Menu" });
    // The first open loads the panel and Motion; time the second.
    await open.click();
    await settled(menu);
    await page.keyboard.press("Escape");
    await expect(menu).toBeHidden();

    // How far the panel sits from its resting place as it enters the page,
    // read before any frame is drawn. Sampling frames instead failed on a busy
    // WebKit, which can draw none until the 200 ms slide is over (#209).
    const start = await page.evaluate(
      () =>
        new Promise<number>((resolve) => {
          const observer = new MutationObserver(() => {
            const panel = document.querySelector('[role="dialog"]');
            if (!panel) return;
            observer.disconnect();
            resolve(new DOMMatrix(getComputedStyle(panel).transform).m41);
          });
          observer.observe(document.body, { childList: true, subtree: true });
          document
            .querySelector<HTMLButtonElement>('button[aria-haspopup="dialog"]')
            ?.click();
        })
    );
    expect(start).toBeGreaterThan(0);
    await expect
      .poll(() =>
        menu.evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).m41)
      )
      .toBe(0);
  });

  test("slides with Motion, and appears at once under reduced motion", async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    const open = page.getByRole("button", { name: "Open menu" });
    const menu = page.getByRole("dialog", { name: "Menu" });
    // The first open loads the panel and Motion; check the second.
    await open.click();
    await settled(menu);
    await page.keyboard.press("Escape");
    await expect(menu).toBeHidden();

    // Opening mounts the panel at its slide's start. Reduced, Motion jumps it
    // into place, though under load it can take a few frames to apply that
    // value (#322); with motion, it slides across the courtly preset's 200 ms.
    // So read the panel as it mounts, then every frame until its transform
    // first changes, which must be to rest; any offset is a slide. Returns
    // that transform, and the milliseconds since the reading before. Fails,
    // naming why, if opening mounts no panel or it hasn't moved five seconds
    // after it mounts.
    const openAndWatch = () =>
      page.evaluate(
        () =>
          new Promise<{ transform: string; gap: number }>((resolve, reject) => {
            const unmounted = setTimeout(() => {
              observer.disconnect();
              reject(new Error("Open menu mounted no panel within 5 s"));
            }, 5000);
            const observer = new MutationObserver(async () => {
              const panel = document.querySelector('[role="dialog"]');
              if (!panel) return;
              observer.disconnect();
              clearTimeout(unmounted);
              const mounted = performance.now();
              const start = getComputedStyle(panel).transform;
              let previous = mounted;
              for (;;) {
                const now = performance.now();
                const transform = getComputedStyle(panel).transform;
                if (transform !== start)
                  return resolve({ transform, gap: now - previous });
                if (now - mounted > 5000)
                  return reject(
                    new Error(
                      `The panel still read ${start} 5 s after it mounted`
                    )
                  );
                previous = now;
                await new Promise(requestAnimationFrame);
              }
            });
            observer.observe(document.body, {
              childList: true,
              subtree: true,
            });
            document
              .querySelector<HTMLButtonElement>(
                'button[aria-haspopup="dialog"]'
              )
              ?.click();
          })
      );

    // Only a frame gap near the slide's length could hide a slide, and CI's
    // WebKit sometimes renders no frame for most of a second (#60), so a move
    // seen across a gap of half the slide or more proves nothing: close,
    // reopen and read again. CI's WebKit can draw about one frame per slide
    // while the menu opens, failing all three tries in both runs on #351, so
    // a run with no try under that gap passes with a note, not a failure:
    // Chromium, Firefox and a local WebKit still check the slide, and
    // tests/e2e/unchecked-reporter.ts names each run that didn't.
    const slideMs = motionPresets.courtly.duration * 1000;
    const gaps: number[] = [];
    for (let attempt = 1; attempt <= 3; attempt++) {
      const move = await openAndWatch();
      if (move.gap < slideMs / 2) {
        expect(
          move.transform,
          "the panel's transform when it first moved after mounting"
        ).toMatch(/^(none|matrix\(1, 0, 0, 1, 0, 0\))$/);
        return;
      }
      gaps.push(Math.round(move.gap));
      await page.keyboard.press("Escape");
      await expect(menu).toBeHidden();
    }
    test.info().annotations.push({
      type: UNCHECKED,
      description: `The panel moved only across frame gaps of ${gaps.join(", ")} ms, too long to show a slide.`,
    });
  });
});

test.describe("Footer", () => {
  test("gives the contact email", async ({ page }) => {
    await page.goto("/");
    await expect(
      page
        .getByRole("contentinfo")
        .getByRole("link", { name: "hello@jestersprivilegepodcast.com" })
    ).toHaveAttribute("href", "mailto:hello@jestersprivilegepodcast.com");
  });

  test("maps the site's sections", async ({ page }) => {
    await page.goto("/");
    const explore = page
      .getByRole("contentinfo")
      .getByRole("navigation", { name: "Explore" });
    await explore.getByRole("link", { name: "Fools' Gallery" }).click();
    await expect(page).toHaveURL("/gallery");
  });

  test("links each filled-in Listen app and social network", async ({
    page,
  }) => {
    await page.goto("/");
    const footer = page.getByRole("contentinfo");
    const links = [
      ...Object.entries(site.listen).map(([platform, href]) => ({
        section: shell.footer.listen,
        name: listen.platforms[platform as keyof typeof listen.platforms],
        href,
      })),
      ...Object.entries(site.social).map(([network, href]) => ({
        section: shell.footer.follow,
        name: shell.footer.social[network as keyof typeof shell.footer.social],
        href,
      })),
    ];
    expect(links.length).toBeGreaterThan(0);
    for (const { section, name, href } of links) {
      await expect(
        footer
          .getByRole("navigation", { name: section })
          .getByRole("link", { name, exact: true })
      ).toHaveAttribute("href", href);
    }
  });

  // Its mark is drawn from a file of its own, public/icons/amazon-music.svg.
  test("draws the Amazon Music mark", async ({ page }) => {
    await page.goto("/");
    const mark = page
      .getByRole("contentinfo")
      .getByRole("link", { name: "Amazon Music" })
      .locator("use");
    await mark.scrollIntoViewIfNeeded();
    await expect
      .poll(() => mark.evaluate((el: SVGUseElement) => el.getBBox().width), {
        timeout: 5000,
      })
      .toBeGreaterThan(0);
  });

  test("fits a phone's width", async ({ page }) => {
    await page.goto("/");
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
      await page.goto("/");
      const results = await new AxeBuilder({ page })
        .include("footer")
        .analyze();
      expect(results.violations).toEqual([]);
    });
  }
});

test.describe("Not found", () => {
  test("an unknown address gets the themed 404 with a way home", async ({
    page,
  }) => {
    const response = await page.goto("/no-such-page");
    expect(response?.status()).toBe(404);
    await expect(page).toHaveTitle(
      `${microcopy.notFoundTitle.text} | Jester's Privilege`
    );
    await expect(
      page.getByRole("heading", {
        level: 1,
        name: microcopy.notFoundTitle.text,
      })
    ).toBeVisible();
    await page.getByRole("link", { name: microcopy.notFoundLink.text }).click();
    await expect(page).toHaveURL("/");
  });

  test("has no horizontal scroll", async ({ page }) => {
    await page.goto("/no-such-page");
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
      await page.goto("/no-such-page");
      const results = await new AxeBuilder({ page }).analyze();
      expect(results.violations).toEqual([]);
    });
  }
});
