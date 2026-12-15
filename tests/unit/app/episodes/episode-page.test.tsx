import { render } from "@testing-library/react";
import EpisodePage, {
  generateMetadata,
} from "@/app/episodes/[...address]/page";

const at = (...address: string[]) => ({
  params: Promise.resolve({ address }),
  searchParams: Promise.resolve({}),
});
const BONUS = ["bonus", "listener-confessions-christmas-edition"];

// The same words wherever the Episode is described: search results, link
// previews and structured data.
async function descriptions(...address: string[]): Promise<unknown[]> {
  const { description, openGraph } = await generateMetadata(at(...address));
  const { container } = render(await EpisodePage(at(...address)));
  const jsonLd = container.querySelector('script[type="application/ld+json"]');
  const data = JSON.parse(jsonLd?.textContent ?? "{}") as {
    description?: unknown;
  };
  return [description, openGraph?.description, data.description];
}

describe("the Episode page's description", () => {
  // The fixture's Apple lookup may not list an Episode, which the build logs.
  beforeEach(() => {
    jest.spyOn(console, "warn").mockImplementation(() => {});
  });
  afterEach(() => jest.restoreAllMocks());

  it("is the Episode's Recap", async () => {
    const recap: unknown = expect.stringMatching(
      /^Paul called himself a fool for Christ, and the holy fools/
    );
    expect(await descriptions("2")).toEqual([recap, recap, recap]);
  });

  it("is the Feed notes' excerpt without a Recap", async () => {
    const excerpt: unknown = expect.stringMatching(
      /^A short bonus for the season\..*…$/
    );
    expect(await descriptions(...BONUS)).toEqual([excerpt, excerpt, excerpt]);
  });
});
