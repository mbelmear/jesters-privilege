import {
  createEvent,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { axe } from "jest-axe";
import { content } from "@/content";
import { FakeAudio } from "@/lib/fake-audio";
import type { PlayableEpisode } from "@/lib/feed";
import { createPlayer, type Player } from "@/lib/player";
import { EpisodeChapters } from "@/components/episode-chapters";
import { PlayerContext } from "@/components/player-provider";

const episode: PlayableEpisode = {
  type: "full",
  number: 1,
  guid: "https://api.spreaker.com/episode/1",
  title: "Celebrity Pastors",
  durationSeconds: 4580,
  audioUrl: "https://example.com/ep-1.mp3",
  artworkUrl: "https://example.com/art.jpg",
};

const chapters = [
  { startSeconds: 8.457, title: "Can Dan become one?" },
  { startSeconds: 245, title: "Who gets to call himself a pastor" },
  { startSeconds: 1200.9, title: "The private jet question" },
  { startSeconds: 3725, title: "What Paul did for a living" },
];

function setup(player: Player | null) {
  return render(
    <PlayerContext value={player}>
      <EpisodeChapters
        episode={episode}
        path="/episodes/1"
        chapters={chapters}
        copy={content.episodePage}
      />
    </PlayerContext>
  );
}

function withPlayer() {
  const audio = new FakeAudio();
  return { audio, ...setup(createPlayer({ audio })) };
}

describe("EpisodeChapters", () => {
  it("lists each Chapter, in order, as a Moment link to where it starts", () => {
    setup(null);
    const section = screen.getByRole("region", { name: "Chapters" });
    expect(
      within(section).getByRole("heading", { level: 2, name: "Chapters" })
    ).toBeInTheDocument();
    const links = within(within(section).getByRole("list")).getAllByRole(
      "link"
    );
    expect(links.map((link) => link.getAttribute("href"))).toEqual([
      "/episodes/1?t=8",
      "/episodes/1?t=245",
      "/episodes/1?t=1200",
      "/episodes/1?t=3725",
    ]);
    expect(links[1]).toHaveAccessibleName(
      "Play from 4:05 Who gets to call himself a pastor"
    );
  });

  it("plays the Episode from the Chapter tapped, staying on the page", async () => {
    const { audio } = withPlayer();
    const link = screen.getByRole("link", { name: /The private jet/ });
    const click = createEvent.click(link);
    fireEvent(link, click);
    expect(click.defaultPrevented).toBe(true);
    await Promise.resolve();
    expect(audio.src).toBe("https://example.com/ep-1.mp3");
    expect(audio.position).toBeCloseTo(1200.9);
    expect(audio.playing).toBe(true);
  });

  it("plays from the keyboard too", async () => {
    const { audio } = withPlayer();
    const user = userEvent.setup();
    await user.tab();
    await user.keyboard("{Enter}");
    expect(audio.position).toBeCloseTo(8.457);
    expect(audio.playing).toBe(true);
  });

  it.each([{ metaKey: true }, { ctrlKey: true }, { shiftKey: true }])(
    "leaves a click that opens a new tab or window to the browser: %j",
    (held) => {
      const { audio } = withPlayer();
      const link = screen.getByRole("link", { name: /The private jet/ });
      const click = createEvent.click(link, held);
      // jsdom can't follow a link, so the test stops it after the component.
      document.addEventListener("click", (e) => e.preventDefault(), {
        once: true,
      });
      const prevented: boolean[] = [];
      link.parentElement?.addEventListener(
        "click",
        (e) => prevented.push(e.defaultPrevented),
        { once: true }
      );
      fireEvent(link, click);
      expect(prevented).toEqual([false]);
      expect(audio.playing).toBe(false);
    }
  );

  it("says AI wrote them, with no accessibility violations", async () => {
    const { container } = setup(null);
    expect(screen.getByRole("region")).toHaveTextContent(
      content.episodePage.aiNote.text
    );
    expect(await axe(container)).toHaveNoViolations();
  });
});
