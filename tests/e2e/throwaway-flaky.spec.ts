import { expect, test } from "@playwright/test";

// Throwaway (#324 retro): fails on its first attempt only, so CI's run stays
// green with a flaky test. Never merged.
test("passes only on a retry", () => {
  expect(test.info().retry).toBeGreaterThan(0);
});

test("passes only on a retry, empty feed @empty-feed", () => {
  expect(test.info().retry).toBeGreaterThan(0);
});
