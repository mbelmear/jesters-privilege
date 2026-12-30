import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { axe } from "jest-axe";
import { content } from "@/content";
import {
  getBookCards,
  getEpisodes,
  getShowNotes,
  getTranscript,
} from "@/content/feed";
import type { ShownBook } from "@/lib/book-covers";
import { findEpisode, type Episode } from "@/lib/feed";
import type { EpisodeListenLink } from "@/lib/episode-listen-links";
import type { ShowNotes } from "@/lib/show-notes";
import type { ShownTranscript } from "@/lib/transcript";
import { EpisodeDetails } from "@/components/episode-details";

// The fixture's Episodes, read through the feed's snapshot
// (tests/fixture-feed.ts).
let episodes: Episode[];
let showNotes: Map<string, ShowNotes>;
beforeAll(async () => {
  episodes = await getEpisodes();
  showNotes = new Map(
    await Promise.all(
      episodes.map(async (e) => [e.guid, await getShowNotes(e)] as const)
    )
  );
});

const appleLink = {
  app: "apple-podcasts",
  href: "https://podcasts.apple.com/us/podcast/the-holy-fool/id6830338936?i=1000799664730",
} as const;

function renderEpisode(
  address: string[],
  {
    transcript = null,
    listenLinks = [appleLink],
    notes = undefined,
    books = [],
  }: {
    books?: readonly ShownBook[];
    notes?: ShowNotes;
    transcript?: ShownTranscript | null;
    listenLinks?: readonly EpisodeListenLink[];
  } = {}
) {
  const sequence = findEpisode(episodes, address);
  const shown = notes ?? showNotes.get(sequence?.episode.guid ?? "");
  if (!sequence || !shown)
    throw new Error(`The fixture has no Episode at ${address}`);
  return render(
    <EpisodeDetails
      sequence={sequence}
      showNotes={shown}
      books={books}
      transcript={transcript}
      listenLinks={listenLinks}
      copy={content.episodePage}
      listenCopy={content.listen}
      playerCopy={content.shell.player}
    />
  );
}

const sequenceNav = () =>
  screen.getByRole("navigation", { name: "More Episodes" });

describe("EpisodeDetails", () => {
  it("heads the page with the Episode's number, title, date, and length", () => {
    renderEpisode(["2"]);
    expect(
      screen.getByRole("heading", { level: 1, name: "The Holy Fool" })
    ).toBeInTheDocument();
    expect(screen.getByText("2")).toBeInTheDocument();
    expect(screen.getByText("Nov 19, 2026")).toHaveAttribute(
      "datetime",
      "2026-11-19"
    );
    expect(screen.getByText("38 min")).toBeInTheDocument();
  });

  const aiNote = content.episodePage.aiNote.text;
  const aiNoteAgain = content.episodePage.aiNoteAgain.text;

  it("opens with the Episode's Recap, saying beside it that AI wrote it", () => {
    renderEpisode(["2"]);
    const recap = screen.getByText(
      /^Paul called himself a fool for Christ, and the holy/
    );
    expect(recap).toHaveTextContent("barefoot in winter with stones to throw");
    expect(recap.nextElementSibling).toHaveTextContent(aiNote);
  });

  it("opens with the Feed notes' excerpt, and no word of AI, without a Recap", () => {
    renderEpisode(["bonus", "listener-confessions-christmas-edition"]);
    const header = screen.getByRole("article").querySelector("header");
    expect(header).toHaveTextContent(/A short bonus for the season\..*…/);
    expect(screen.queryByText(aiNote)).not.toBeInTheDocument();
  });

  it("labels a bonus Episode in place of a number", () => {
    renderEpisode(["bonus", "listener-confessions-christmas-edition"]);
    expect(screen.getByRole("article")).toHaveTextContent(
      /^BonusListener Confessions: Christmas Edition/
    );
  });

  it("offers to play the Episode and to share it", () => {
    renderEpisode(["2"]);
    expect(
      screen.getByRole("button", { name: "Play Episode 2" })
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Share" })).toBeInTheDocument();
  });

  it("offers the Episode in each podcast app, under its Play button", () => {
    renderEpisode(["2"]);
    const apps = screen.getByRole("list", { name: "or listen on" });
    expect(
      within(apps).getByRole("link", { name: "Apple Podcasts" })
    ).toHaveAttribute("href", appleLink.href);
    expect(
      screen
        .getByRole("button", { name: "Play Episode 2" })
        .compareDocumentPosition(apps) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
  });

  it("offers no podcast apps before the show is on any", () => {
    renderEpisode(["2"], { listenLinks: [] });
    expect(
      screen.queryByRole("list", { name: "or listen on" })
    ).not.toBeInTheDocument();
  });

  it("shows the Show notes AI wrote, with their links, saying so after them", () => {
    renderEpisode(["4"]);
    const notes = screen.getByRole("region", { name: "Show notes" });
    expect(notes).toHaveTextContent(/^Show notesA medieval friar/);
    expect(
      within(notes).getByRole("link", { name: /Summa Theologiae$/ })
    ).toHaveAttribute("href", "https://www.newadvent.org/summa/3168.htm");
    expect(notes.querySelectorAll("a[target=_blank]")).toHaveLength(3);
    expect(notes.lastElementChild).toHaveTextContent(aiNoteAgain);
  });

  it("says in full that AI wrote the Recap, and in fewer words the rest", async () => {
    const humor = findEpisode(episodes, ["4"])?.episode;
    if (!humor) throw new Error("The fixture has no Episode 4");
    renderEpisode(["4"], {
      books: await getBookCards(humor),
      transcript: await getTranscript(humor),
    });
    expect(screen.getAllByText(aiNote)).toHaveLength(1);
    for (const name of ["Chapters", "Show notes", "Books"])
      expect(screen.getByRole("region", { name })).toHaveTextContent(
        aiNoteAgain
      );
  });

  it("says in full that AI wrote the rest when there's no Recap to say it first", async () => {
    const humor = findEpisode(episodes, ["4"])?.episode;
    const notes = showNotes.get(humor?.guid ?? "");
    if (!humor || !notes) throw new Error("The fixture has no Episode 4");
    renderEpisode(["bonus", "listener-confessions-christmas-edition"], {
      notes,
      books: await getBookCards(humor),
      transcript: await getTranscript(humor),
    });
    for (const name of ["Chapters", "Show notes", "Books"])
      expect(screen.getByRole("region", { name })).toHaveTextContent(aiNote);
    expect(screen.queryByText(aiNoteAgain)).not.toBeInTheDocument();
  });

  it("shows the Episode's Book cards under its Show notes, and no section without any", async () => {
    const [episode] = episodes.filter((e) => e.title === "Is Humor a Virtue?");
    const { unmount } = renderEpisode(["4"], {
      books: await getBookCards(episode),
    });
    const books = screen.getByRole("region", { name: "Books" });
    expect(within(books).getAllByRole("listitem")).toHaveLength(2);
    expect(
      screen
        .getByRole("region", { name: "Show notes" })
        .compareDocumentPosition(books) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
    unmount();
    renderEpisode(["4"]);
    expect(
      screen.queryByRole("region", { name: "Books" })
    ).not.toBeInTheDocument();
  });

  it("shows the Feed notes, with their line breaks and no word of AI, until AI has written Show notes", () => {
    renderEpisode(["1"]);
    const notes = screen.getByRole("region", { name: "Show notes" });
    expect(notes).toHaveTextContent(/^Show notesEvery court needs a Fool/);
    expect(
      within(notes).getByRole("link", { name: /^Send us a Question/ })
    ).toHaveAttribute(
      "href",
      "https://jestersprivilegepodcast.com/speak-freely"
    );
    expect(notes).not.toHaveTextContent("Instagram");
    expect(notes.querySelectorAll("br")).toHaveLength(2);
    expect(notes).not.toHaveTextContent(aiNote);
    expect(notes).not.toHaveTextContent(aiNoteAgain);
  });

  describe("Margin notes in the Show notes", () => {
    const NOTED: ShowNotes = {
      html: '<p>Grace <span data-shown-note="0"></span> meets a Dutchman <span data-shown-note="1"></span>, who wrote <a href="https://example.com/apologetics">a book</a> <span data-shown-note="2"></span>.</p>',
      byAi: true,
      notes: [
        {
          kind: "scripture",
          startSeconds: 12,
          reference: "Ephesians 2:8",
          url: "https://www.esv.org/Ephesians+2:8/",
        },
        { kind: "person", startSeconds: 20, name: "Van Til", url: null },
        {
          kind: "book",
          startSeconds: 30,
          name: "Christian Apologetics",
          url: "https://example.com/apologetics",
        },
      ],
    };
    const { scripture, book, person } = content.episodePage.transcript;

    it("sit in parentheses beside their line, in the interface's face, apart from the Jesters' words", async () => {
      const { container } = renderEpisode(["2"], { notes: NOTED });
      const notes = screen.getByRole("region", { name: "Show notes" });
      expect(notes).toHaveTextContent(
        // Each kind's label is for screen readers only.
        `Grace (${scripture} Ephesians 2:8) meets a Dutchman (${person} Van Til), who wrote a book (${book} Christian Apologetics).`
      );
      const marked = notes.querySelectorAll("[data-note]");
      expect(marked).toHaveLength(3);
      for (const note of marked) expect(note).toHaveClass("font-ui");
      expect(within(notes).getByText(person)).toHaveClass("sr-only");
      expect(await axe(container)).toHaveNoViolations();
    });

    it("open the passage panel from a Scripture note, and link a book or person where they have a link", async () => {
      renderEpisode(["2"], { notes: NOTED });
      const notes = screen.getByRole("region", { name: "Show notes" });
      const passage = within(notes).getByRole("button", {
        name: `${scripture} Ephesians 2:8`,
      });
      expect(
        within(notes).getByRole("link", {
          name: `${book} Christian Apologetics`,
        })
      ).toHaveAttribute("href", "https://example.com/apologetics");
      expect(
        within(notes).queryByRole("link", { name: /Van Til/ })
      ).not.toBeInTheDocument();
      expect(passage).toHaveAttribute("aria-haspopup", "dialog");
      // Made up: a fetch that never answers, so the panel shows it's waiting.
      global.fetch = jest.fn(() => new Promise<Response>(() => {}));
      await userEvent.setup().click(passage);
      expect(
        await screen.findByRole("dialog", { name: "Ephesians 2:8" })
      ).toBeInTheDocument();
    });
  });

  it("has no Show notes section when nothing is left to show in it", () => {
    renderEpisode(["1"], { notes: { html: "", byAi: false, notes: [] } });
    expect(
      screen.queryByRole("region", { name: "Show notes" })
    ).not.toBeInTheDocument();
  });

  it("links to the Episodes published before and after", () => {
    renderEpisode(["2"]);
    expect(
      within(sequenceNav()).getByRole("link", {
        name: "Previous Episode Celebrity Pastors",
      })
    ).toHaveAttribute("href", "/episodes/1");
    expect(
      within(sequenceNav()).getByRole("link", {
        name: "Next Episode Mockery and the Prophets",
      })
    ).toHaveAttribute("href", "/episodes/3");
  });

  it("links only forward from the first Episode and only back from the latest", () => {
    const first = renderEpisode([
      "bonus",
      "introducing-jesters-privilege-trailer",
    ]);
    expect(within(sequenceNav()).getAllByRole("link")).toHaveLength(1);
    expect(within(sequenceNav()).getByRole("link")).toHaveAccessibleName(
      "Next Episode Celebrity Pastors"
    );
    first.unmount();

    renderEpisode(["4"]);
    expect(within(sequenceNav()).getAllByRole("link")).toHaveLength(1);
    expect(within(sequenceNav()).getByRole("link")).toHaveAccessibleName(
      "Previous Episode Listener Confessions: Christmas Edition"
    );
  });

  it("follows the Show notes with the Episode's Transcript", () => {
    renderEpisode(["1"], {
      transcript: {
        cleaned: false,
        chapters: [],
        notes: [],
        paragraphs: [
          { startSeconds: 8.457, text: "Welcome to Jester's Privilege." },
        ],
      },
    });
    const transcript = screen.getByRole("region", { name: "Transcript" });
    expect(transcript).toHaveTextContent(/Welcome to Jester's Privilege\.$/);
    expect(
      screen
        .getByRole("region", { name: "Show notes" })
        .compareDocumentPosition(transcript)
    ).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  it("lists its Chapters before the Show notes, and heads the Transcript with them", async () => {
    const humor = findEpisode(episodes, ["4"])?.episode;
    if (!humor) throw new Error("The fixture has no Episode 4");
    const { container } = renderEpisode(["4"], {
      transcript: await getTranscript(humor),
    });
    const chapters = screen.getByRole("region", { name: "Chapters" });
    expect(chapters).toHaveTextContent(aiNoteAgain);
    const [first, ...rest] = within(chapters).getAllByRole("link");
    expect(first).toHaveAttribute("href", "/episodes/4?t=0");
    expect(rest.length).toBeGreaterThan(2);
    expect(
      chapters.compareDocumentPosition(
        screen.getByRole("region", { name: "Show notes" })
      )
    ).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    const transcript = screen.getByRole("region", { name: "Transcript" });
    const headings = [...transcript.querySelectorAll("h3")];
    expect(headings).toHaveLength(rest.length + 1);
    expect(first).toHaveTextContent(headings[0].textContent ?? "missing");
    expect(await axe(container)).toHaveNoViolations();
  });

  it("has no Chapters section for an Episode without any", () => {
    renderEpisode(["1"], {
      transcript: {
        cleaned: false,
        chapters: [],
        notes: [],
        paragraphs: [{ startSeconds: 0, text: "Welcome." }],
      },
    });
    expect(
      screen.queryByRole("region", { name: "Chapters" })
    ).not.toBeInTheDocument();
  });

  it("doesn't list a single Chapter, which repeats Play, but heads the Transcript with it", () => {
    renderEpisode(["1"], {
      transcript: {
        cleaned: false,
        chapters: [{ startSeconds: 0, title: "One long thought" }],
        notes: [],
        paragraphs: [{ startSeconds: 0, text: "Welcome." }],
      },
    });
    expect(
      screen.queryByRole("region", { name: "Chapters" })
    ).not.toBeInTheDocument();
    expect(
      within(screen.getByRole("region", { name: "Transcript" })).getByRole(
        "heading",
        { name: "One long thought" }
      )
    ).toBeInTheDocument();
  });

  it("has no Transcript section for an Episode without one", () => {
    renderEpisode(["1"]);
    expect(
      screen.queryByRole("region", { name: "Transcript" })
    ).not.toBeInTheDocument();
  });

  it.each([
    ["a full Episode", ["4"]],
    ["a trailer", ["bonus", "introducing-jesters-privilege-trailer"]],
  ])(
    "has no detectable accessibility violations for %s",
    async (_, address) => {
      const { container } = renderEpisode(address);
      expect(await axe(container)).toHaveNoViolations();
    }
  );
});
