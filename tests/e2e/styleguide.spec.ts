import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator } from "@playwright/test";
import { styleguide } from "@/content/styleguide";
import { motionPresets } from "@/lib/motion";

// Axe samples colors as rendered, so let an opening fade finish first.
const settled = (locator: Locator) =>
  locator.evaluate((el) =>
    Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished))
  );

test.describe("Style guide", () => {
  for (const [path, title] of [
    ["/styleguide", "Style guide | Jester's Privilege"],
    ["/styleguide/home", "Home page preview | Jester's Privilege"],
    ["/styleguide/home/simple", "Home page preview | Jester's Privilege"],
    ["/styleguide/paintings", "Paintings · Style guide | Jester's Privilege"],
  ]) {
    test(`${path} names the site once in its tab title`, async ({ page }) => {
      await page.goto(path);
      await expect(page).toHaveTitle(title);
    });
  }

  test("is kept out of search engines", async ({ page }) => {
    await page.goto("/styleguide");
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
      "content",
      /noindex/
    );
  });

  // next.config.ts once sent *.module.css through Tailwind's loader as global
  // CSS, so a module's import gave no class names (#92, #26). Jest can't see
  // that, since next/jest maps every module to an identity proxy.
  test("builds its CSS module specimen as a module", async ({ page }) => {
    await page.goto("/styleguide");
    const specimen = page.getByText(styleguide.cssModule.proclamation);
    // A hashed class name, not the bare source name or none.
    await expect(specimen).toHaveAttribute(
      "class",
      /^(?!proclamation$)\S+proclamation\S*$/
    );
    await expect(specimen).toHaveCSS("border-top-style", "double");
    await expect(specimen).toHaveCSS("font-variant-caps", "small-caps");
  });

  test("has no horizontal scroll", async ({ page }) => {
    await page.goto("/styleguide");
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });

  // Both panels show every token in both themes; scanning under each system
  // setting also checks the page chrome around them.
  for (const colorScheme of ["light", "dark"] as const) {
    test(`has no detectable accessibility violations (${colorScheme})`, async ({
      page,
    }) => {
      await page.emulateMedia({ colorScheme });
      await page.goto("/styleguide");
      const results = await new AxeBuilder({ page }).analyze();
      expect(results.violations).toEqual([]);
    });
  }

  test("the restyled menu and dialog open and pass an accessibility scan", async ({
    page,
  }) => {
    await page.goto("/styleguide");
    const light = page.getByRole("region", { name: "Light theme" });

    await light.getByRole("button", { name: "Open menu" }).click();
    await expect(page.getByRole("menu")).toBeVisible();
    await settled(page.getByRole("menu"));
    expect(
      (await new AxeBuilder({ page }).include("[role=menu]").analyze())
        .violations
    ).toEqual([]);
    await page.keyboard.press("Escape");

    await light.getByRole("button", { name: "Open dialog" }).click();
    const dialog = page.getByRole("dialog", {
      name: "Resume where you left off?",
    });
    await expect(dialog).toBeVisible();
    await settled(dialog);
    expect(
      (await new AxeBuilder({ page }).include("[role=dialog]").analyze())
        .violations
    ).toEqual([]);
    await dialog.getByRole("button", { name: "Close" }).click();
    await expect(dialog).toBeHidden();
  });
});

test.describe("Reduced motion", () => {
  test.use({ reducedMotion: "reduce" });

  test("CSS transitions finish at once", async ({ page }) => {
    await page.goto("/styleguide");
    const duration = await page
      .getByRole("button", { name: "Open menu" })
      .first()
      .evaluate((button) => getComputedStyle(button).transitionDuration);
    expect(parseFloat(duration)).toBeLessThan(0.001);
  });

  test("Motion animations finish at once", async ({ page }) => {
    await page.goto("/styleguide");
    const light = page.getByRole("region", { name: "Light theme" });
    const replay = light.getByRole("button", { name: "Replay processional" });

    // The first sweep finishing shows Motion's lazily loaded animation code
    // has arrived, so the timing below measures the animation, not the load.
    const first = replay.locator("xpath=..").locator("div > div").first();
    await expect
      .poll(() =>
        first.evaluate((bar) => {
          const track = bar.parentElement?.getBoundingClientRect().width ?? 0;
          return Math.round(bar.getBoundingClientRect().width - track);
        })
      )
      .toBe(0);

    // Replaying swaps in a new bar at zero width. Reduced, Motion jumps it to
    // full width, though under load it can take a few frames to apply that
    // value (#322); with motion, it sweeps across the processional preset's
    // near-second. So read the new bar as it mounts, then every frame until
    // it first has width, which must be the whole track; anything less is a
    // sweep. Returns how far it fell short then, and the milliseconds since
    // the reading before. Fails, naming why, if Replay mounts no bar or the
    // bar has no width five seconds after it mounts.
    const replayAndWatch = () =>
      replay.evaluate(
        (button) =>
          new Promise<{ shortfall: number; gap: number }>((resolve, reject) => {
            const track = button.previousElementSibling;
            if (!track)
              return reject(new Error("Replay has no track before it"));
            const unmounted = setTimeout(() => {
              observer.disconnect();
              reject(new Error("Replay mounted no new bar within 5 s"));
            }, 5000);
            const observer = new MutationObserver(async () => {
              const bar = track.firstElementChild;
              if (!bar) return;
              observer.disconnect();
              clearTimeout(unmounted);
              const mounted = performance.now();
              let previous = mounted;
              for (;;) {
                const now = performance.now();
                const full = track.getBoundingClientRect().width;
                const width = bar.getBoundingClientRect().width;
                const shortfall = Math.round(width - full);
                if (Math.round(width) > 0)
                  return resolve({ shortfall, gap: now - previous });
                if (now - mounted > 5000)
                  return reject(
                    new Error(
                      "The replayed bar had no width 5 s after it mounted"
                    )
                  );
                previous = now;
                await new Promise(requestAnimationFrame);
              }
            });
            observer.observe(track, { childList: true });
            (button as HTMLElement).click();
          })
      );

    // Only a frame gap near the sweep's length could hide a sweep, and CI's
    // WebKit sometimes renders no frame for most of a second (#60), so a move
    // seen across a gap of half the sweep or more proves nothing: replay and
    // read again.
    const sweepMs = motionPresets.processional.duration * 1000;
    for (let attempt = 1; ; attempt++) {
      const move = await replayAndWatch();
      if (move.gap < sweepMs / 2) {
        expect(
          move.shortfall,
          "how far the replayed bar fell short of its track when it first had width"
        ).toBe(0);
        return;
      }
      expect(
        attempt,
        `the replayed bar moved only across a ${Math.round(move.gap)} ms frame gap on every try`
      ).toBeLessThan(3);
    }
  });
});
