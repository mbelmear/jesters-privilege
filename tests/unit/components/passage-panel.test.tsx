import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { axe } from "jest-axe";
import { content } from "@/content";
import { EpisodeTranscript } from "@/components/episode-transcript";
import { PlayerContext } from "@/components/player-provider";
import { FakeAudio } from "@/lib/fake-audio";
import type { PlayableEpisode } from "@/lib/feed";
import type { ShownNote } from "@/lib/margin-notes";
import { createPlayer } from "@/lib/player";
import type { Transcript } from "@/lib/transcript";

const copy = content.episodePage.transcript;

const episode: PlayableEpisode = {
  type: "full",
  number: 1,
  guid: "https://api.spreaker.com/episode/1",
  title: "Celebrity Pastors",
  durationSeconds: 2580,
  audioUrl: "https://example.com/ep-1.mp3",
  artworkUrl: "https://example.com/art.jpg",
};

const transcript: Transcript = [
  { startSeconds: 8.457, text: "Welcome to Jester's Privilege." },
  { startSeconds: 20.949, text: "Turn with me to Ephesians 2:8." },
  { startSeconds: 245, text: "So who gets to call himself a pastor?" },
  { startSeconds: 3725, text: "That's the Episode. Go in peace." },
];

const EPHESIANS: ShownNote = {
  kind: "scripture",
  startSeconds: 24,
  reference: "Ephesians 2:8",
  url: "https://www.esv.org/Ephesians+2:8/",
};
const LATE: ShownNote = {
  kind: "scripture",
  startSeconds: 3730,
  reference: "Jude 3",
  url: "https://www.esv.org/Jude+3/",
};

// Made up in the shape the Passage endpoint answers (src/lib/passage.ts,
// docs/deploy.md, Passage endpoint). The words are invented: no ESV text is
// kept in the repo (ADR 0006).
const PASSAGE = {
  ok: true,
  reference: "Ephesians 2:8",
  html: '<p><b>8</b>Made-up words standing in for the passage. (<a href="http://www.esv.org">ESV</a>)</p>',
  url: "https://www.esv.org/Ephesians+2:8/",
};

type Answer = { status: number; body: unknown } | "unreachable" | "pending";

// Stubs the Worker's /api/passage, recording each address asked. By hand, as
// tests/unit/components/submit-form.test.tsx stubs /api/submit: fakeFetch
// needs Node's fetch, which jsdom lacks. Each answer below is one the endpoint
// gives (docs/deploy.md, Passage endpoint), or one it never would, to show the
// panel falls back.
function stubEndpoint(answer: Answer) {
  const asked: string[] = [];
  global.fetch = jest.fn(async (url: RequestInfo | URL) => {
    asked.push(String(url));
    if (answer === "unreachable") throw new TypeError("Failed to fetch");
    if (answer === "pending") return new Promise<Response>(() => {});
    // jsdom has no Response; the panel reads only its JSON.
    const { status, body } = answer;
    return { ok: status < 400, status, json: async () => body } as Response;
  });
  return asked;
}

function setup(notes: ShownNote[] = [EPHESIANS]) {
  const player = createPlayer({ audio: new FakeAudio() });
  render(
    <PlayerContext value={player}>
      <EpisodeTranscript
        episode={episode}
        transcript={transcript}
        cleaned
        chapters={[]}
        notes={notes}
        copy={copy}
      />
    </PlayerContext>
  );
  return userEvent.setup();
}

const note = (reference = "Ephesians 2:8") =>
  screen.getByRole("button", { name: `${copy.scripture} ${reference}` });

const focused = () => document.activeElement;

describe("A Scripture Margin note", () => {
  it("sits beside its line, set apart from what was said, and names its passage", () => {
    setup();
    const button = note();
    expect(button).toHaveAttribute("aria-haspopup", "dialog");
    const paragraph = button.closest("[data-paragraph]");
    expect(paragraph).toHaveTextContent("Turn with me to Ephesians 2:8.");
    // Never inside the words said, and never in their typeface.
    const said = within(paragraph as HTMLElement).getByText(
      "Turn with me to Ephesians 2:8."
    );
    expect(said).not.toContainElement(button);
    expect(button).toHaveClass("font-ui");
  });

  it("stays hidden with its line while the Transcript is collapsed", async () => {
    const user = setup([EPHESIANS, LATE]);
    expect(
      screen.queryByRole("button", { name: `${copy.scripture} Jude 3` })
    ).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: copy.expand }));
    expect(note("Jude 3")).toBeVisible();
  });

  it("has no detectable accessibility violations", async () => {
    setup();
    expect(await axe(document.body)).toHaveNoViolations();
  });
});

describe("The passage panel", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("opens on a tap, named for the passage, and shows it from the Worker with ESV on it and its link", async () => {
    const asked = stubEndpoint({ status: 200, body: PASSAGE });
    const user = setup();
    await user.click(note());
    const panel = await screen.findByRole("dialog", { name: "Ephesians 2:8" });
    expect(
      await within(panel).findByText(/Made-up words standing in/)
    ).toBeInTheDocument();
    expect(within(panel).getByRole("link", { name: "ESV" })).toHaveAttribute(
      "href",
      "http://www.esv.org"
    );
    expect(
      within(panel).getByRole("link", { name: copy.passage.link.text })
    ).toHaveAttribute("href", PASSAGE.url);
    expect(asked).toEqual(["/api/passage?reference=Ephesians+2%3A8"]);
  });

  it("says it's fetching the passage until it comes", async () => {
    stubEndpoint("pending");
    const user = setup();
    await user.click(note());
    const panel = await screen.findByRole("dialog");
    expect(within(panel).getByText(copy.passage.loading.text)).toBeVisible();
    expect(
      within(panel).getByRole("link", { name: copy.passage.link.text })
    ).toHaveAttribute("href", EPHESIANS.url);
  });

  it("closes on Escape, handing focus back to its note", async () => {
    stubEndpoint({ status: 200, body: PASSAGE });
    const user = setup();
    await user.click(note());
    const panel = await screen.findByRole("dialog");
    expect(panel).toContainElement(focused() as HTMLElement);
    await user.keyboard("{Escape}");
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
    );
    expect(focused()).toBe(note());
  });

  it("closes from its close button, and asks the Worker once however often it opens", async () => {
    const asked = stubEndpoint({ status: 200, body: PASSAGE });
    const user = setup();
    await user.click(note());
    const panel = await screen.findByRole("dialog");
    await within(panel).findByText(/Made-up words/);
    await user.click(
      within(panel).getByRole("button", { name: copy.passage.close })
    );
    await waitFor(() => expect(focused()).toBe(note()));
    await user.click(note());
    expect(
      await within(await screen.findByRole("dialog")).findByText(
        /Made-up words/
      )
    ).toBeInTheDocument();
    expect(asked).toHaveLength(1);
  });

  it.each<[string, Answer]>([
    [
      "has no key, as on a preview",
      { status: 503, body: { ok: false, error: "no-key" } },
    ],
    [
      "can't reach the ESV API",
      { status: 502, body: { ok: false, error: "unavailable" } },
    ],
    [
      "has no such passage",
      { status: 404, body: { ok: false, error: "not-found" } },
    ],
    ["can't be reached", "unreachable"],
    ["answers something else", { status: 200, body: { ok: true } }],
  ])("offers only the esv.org link when the Worker %s", async (_, answer) => {
    stubEndpoint(answer);
    const user = setup();
    await user.click(note());
    const panel = await screen.findByRole("dialog", { name: "Ephesians 2:8" });
    expect(
      await within(panel).findByText(copy.passage.failed.text)
    ).toBeVisible();
    expect(within(panel).queryByText(copy.passage.loading.text)).toBeNull();
    expect(
      within(panel).getByRole("link", { name: copy.passage.link.text })
    ).toHaveAttribute("href", EPHESIANS.url);
  });

  it("shows only the passage's own markup, never a script or a link elsewhere", async () => {
    stubEndpoint({
      status: 200,
      body: {
        ...PASSAGE,
        html: '<p onclick="steal()">Made-up words<script>steal()</script><img src="x" onerror="steal()"><a href="https://evil.example">here</a> (<a href="http://www.esv.org">ESV</a>)</p>',
      },
    });
    const user = setup();
    await user.click(note());
    const panel = await screen.findByRole("dialog");
    await within(panel).findByText(/Made-up words/);
    expect(panel.querySelector("script, img, [onclick]")).toBeNull();
    expect(within(panel).queryByRole("link", { name: "here" })).toBeNull();
    // The link elsewhere keeps its words.
    expect(panel).toHaveTextContent(/Made-up words\s*here \(ESV\)/);
    expect(within(panel).getByRole("link", { name: "ESV" })).toBeVisible();
  });

  it("has no detectable accessibility violations while open", async () => {
    stubEndpoint({ status: 200, body: PASSAGE });
    const user = setup();
    await user.click(note());
    const panel = await screen.findByRole("dialog");
    await within(panel).findByText(/Made-up words/);
    expect(await axe(document.body)).toHaveNoViolations();
  });
});
