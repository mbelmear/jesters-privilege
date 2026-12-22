import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { axe } from "jest-axe";
import { content } from "@/content";
import { FakeAudio } from "@/lib/fake-audio";
import type { PlayableEpisode } from "@/lib/feed";
import { createPlayer } from "@/lib/player";
import type { Chapter } from "@/lib/chapters";
import type { ShownNote } from "@/lib/margin-notes";
import type { Transcript } from "@/lib/transcript";
import { EpisodeTranscript } from "@/components/episode-transcript";
import { PlayerContext } from "@/components/player-provider";

const episode: PlayableEpisode = {
  type: "full",
  number: 1,
  guid: "https://api.spreaker.com/episode/1",
  title: "Celebrity Pastors",
  durationSeconds: 2580,
  audioUrl: "https://example.com/ep-1.mp3",
  artworkUrl: "https://example.com/art.jpg",
};

const another: PlayableEpisode = {
  ...episode,
  number: 2,
  guid: "https://api.spreaker.com/episode/2",
  title: "The Holy Fool",
  audioUrl: "https://example.com/ep-2.mp3",
};

const transcript: Transcript = [
  { startSeconds: 8.457, text: "Welcome to Jester's Privilege." },
  { startSeconds: 20.949, text: "Celebrity pastors." },
  { startSeconds: 245, text: "So who gets to call himself a pastor?" },
  { startSeconds: 3725, text: "That's the Episode. Go in peace." },
];

const chapters: Chapter[] = [
  { startSeconds: 8.457, title: "A warm welcome" },
  { startSeconds: 245, title: "Who gets the title" },
  { startSeconds: 3725, title: "Go in peace" },
];

function setup({
  cleaned = false,
  chapters = [],
  notes = [],
}: { cleaned?: boolean; chapters?: Chapter[]; notes?: ShownNote[] } = {}) {
  const audio = new FakeAudio();
  const player = createPlayer({ audio });
  const result = render(
    <PlayerContext value={player}>
      <EpisodeTranscript
        episode={episode}
        transcript={transcript}
        cleaned={cleaned}
        chapters={chapters}
        notes={notes}
        copy={content.episodePage.transcript}
      />
    </PlayerContext>
  );
  return { audio, player, user: userEvent.setup(), ...result };
}

describe("EpisodeTranscript", () => {
  it("starts the Episode from a paragraph's timestamp", async () => {
    const { audio, user } = setup();
    await user.click(screen.getByRole("button", { name: "Play from 0:20" }));
    expect(audio.src).toBe("https://example.com/ep-1.mp3");
    expect(audio.position).toBeCloseTo(20.949);
    expect(audio.playing).toBe(true);
  });

  it("switches to this Episode from one that's playing", async () => {
    const { audio, player, user } = setup();
    await act(() => player.play(another));
    await user.click(screen.getByRole("button", { name: "Play from 0:20" }));
    expect(audio.src).toBe("https://example.com/ep-1.mp3");
    expect(audio.position).toBeCloseTo(20.949);
    expect(audio.playing).toBe(true);
  });

  it("marks the paragraph being spoken as the Episode plays", async () => {
    const { audio, user } = setup();
    expect(paragraph("Celebrity pastors.")).not.toHaveAttribute("aria-current");
    await user.click(screen.getByRole("button", { name: "Play from 0:20" }));
    expect(paragraph("Celebrity pastors.")).toHaveAttribute(
      "aria-current",
      "true"
    );
    act(() => audio.seek(250));
    expect(paragraph("Celebrity pastors.")).not.toHaveAttribute("aria-current");
    expect(paragraph("So who gets to call himself a pastor?")).toHaveAttribute(
      "aria-current",
      "true"
    );
  });

  it("marks no paragraph while another Episode plays", async () => {
    const { audio, player } = setup();
    await act(() => player.play(another));
    act(() => audio.seek(250));
    for (const { text } of transcript) {
      expect(paragraph(text)).not.toHaveAttribute("aria-current");
    }
  });

  it("opens collapsed to a preview, though every paragraph is on the page", () => {
    setup();
    for (const { text } of transcript) {
      expect(screen.getByText(text)).toBeInTheDocument();
    }
    // Past the preview, nothing shows or takes focus until the reader opens it.
    expect(paragraph("Celebrity pastors.")).toBeVisible();
    expect(
      paragraph("So who gets to call himself a pastor?")
    ).not.toBeVisible();
    expect(
      screen.queryByRole("button", { name: "Play from 4:05" })
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Read the full transcript" })
    ).toBeInTheDocument();
  });

  it("opens in full, taking the reader to where the preview ended", async () => {
    const { user } = setup();
    await user.click(
      screen.getByRole("button", { name: "Read the full transcript" })
    );
    for (const { text } of transcript) {
      expect(paragraph(text)).toBeVisible();
    }
    expect(
      screen.queryByRole("button", { name: "Read the full transcript" })
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Play from 4:05" })
    ).toHaveFocus();
  });

  it("shows a Transcript no longer than the preview in full", () => {
    render(
      <PlayerContext value={null}>
        <EpisodeTranscript
          episode={episode}
          transcript={transcript.slice(0, 2)}
          cleaned={false}
          chapters={[]}
          notes={[]}
          copy={content.episodePage.transcript}
        />
      </PlayerContext>
    );
    expect(paragraph("Celebrity pastors.")).toBeVisible();
    expect(
      screen.queryByRole("button", { name: "Read the full transcript" })
    ).not.toBeInTheDocument();
  });

  it("heads the paragraph each Chapter starts with its title, only in the open part while collapsed", async () => {
    const { container, user } = setup({ chapters });
    const section = screen.getByRole("region", { name: "Transcript" });
    const titles = () =>
      within(section)
        .queryAllByRole("heading", { level: 3 })
        .map((heading) => heading.textContent);
    expect(titles()).toEqual(["A warm welcome"]);
    expect(screen.getByText("Who gets the title")).not.toBeVisible();
    expect(await axe(container)).toHaveNoViolations();

    await user.click(
      screen.getByRole("button", { name: "Read the full transcript" })
    );
    expect(titles()).toEqual([
      "A warm welcome",
      "Who gets the title",
      "Go in peace",
    ]);
    for (const [title, words] of [
      ["A warm welcome", "Welcome to Jester's Privilege."],
      ["Who gets the title", "So who gets to call himself a pastor?"],
      ["Go in peace", "That's the Episode. Go in peace."],
    ]) {
      expect(
        screen.getByRole("heading", { name: title }).nextElementSibling
      ).toBe(paragraph(words));
    }
    expect(await axe(container)).toHaveNoViolations();
  });

  it("sets a book or person Margin note beside its line, apart from what was said, linked where the Feed notes give a link", async () => {
    const { book, person } = content.episodePage.transcript;
    const { container } = setup({
      notes: [
        { kind: "person", startSeconds: 8.457, name: "Van Til", url: null },
        {
          kind: "book",
          startSeconds: 20.949,
          name: "Christian Apologetics",
          url: "https://example.com/apologetics",
        },
      ],
    });
    const named = screen.getByText("Van Til").closest("[data-note]");
    expect(named).toHaveTextContent(`${person} Van Til`);
    expect(named).toHaveClass("font-ui");
    expect(paragraph("Welcome to Jester's Privilege.")).toContainElement(
      named as HTMLElement
    );
    expect(
      screen.getByText("Welcome to Jester's Privilege.")
    ).not.toContainElement(named as HTMLElement);
    expect(screen.queryByRole("link", { name: /Van Til/ })).toBeNull();
    const link = screen.getByRole("link", {
      name: `${book} Christian Apologetics`,
    });
    expect(link).toHaveAttribute("href", "https://example.com/apologetics");
    expect(paragraph("Celebrity pastors.")).toContainElement(link);
    expect(await axe(container)).toHaveNoViolations();
  });

  it("has no headings of its own without Chapters", () => {
    setup();
    expect(screen.getAllByRole("heading")).toHaveLength(1);
  });

  it("is headed Transcript, with a note that a machine wrote it", async () => {
    const { container } = setup();
    const section = screen.getByRole("region", { name: "Transcript" });
    expect(section).toHaveTextContent(/A machine wrote this down/);
    expect(await axe(container)).toHaveNoViolations();
  });

  it("says AI cleaned it when it did, in place of the note on a raw one", async () => {
    const { container } = setup({ cleaned: true });
    const { machineNote, cleanedNote } = content.episodePage.transcript;
    expect(cleanedNote.text).toMatch(/\bAI\b/);
    expect(screen.getByText(cleanedNote.text)).toBeInTheDocument();
    expect(screen.queryByText(machineNote.text)).not.toBeInTheDocument();
    expect(await axe(container)).toHaveNoViolations();
  });
});

// The paragraph holding these words, timestamp and all.
const paragraph = (text: string) =>
  screen.getByText(text).closest("[data-paragraph]");
