import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { axe } from "jest-axe";
import { content } from "@/content";
import { MarginNoteView } from "@/components/margin-note-view";
import type { ShownPersonNote } from "@/lib/margin-notes";
import type { PersonPicture } from "@/lib/people";

const copy = content.episodePage.transcript;

const LUTHER: ShownPersonNote = {
  kind: "person",
  startSeconds: 24,
  name: "Luther",
  url: null,
  card: {
    name: "Martin Luther",
    years: "1483–1546",
    about: { text: ["Wrote ", { em: "Table Talk" }, ", or his guests did."] },
  },
};

const setup = (note: ShownPersonNote = LUTHER, inline = false) => {
  render(<MarginNoteView note={note} copy={copy} inline={inline} />);
  return userEvent.setup();
};

const note = () =>
  screen.getByRole("button", { name: `${copy.person} Martin Luther` });
const open = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.click(note());
  return screen.findByRole("dialog", { name: "Martin Luther" });
};

describe("A person Margin note with a Person card", () => {
  it.each([
    ["the Transcript's margin", false],
    ["the Show notes", true],
  ])("shows the full name in %s, as a button for its card", (_, inline) => {
    setup(LUTHER, inline);
    expect(note()).toHaveAttribute("aria-haspopup", "dialog");
    expect(note().closest("[data-note]")).toHaveAttribute(
      "data-note",
      "person"
    );
  });

  it("stays a plain name without one", () => {
    setup({ ...LUTHER, card: undefined });
    expect(screen.getByText("Luther")).toBeInTheDocument();
    expect(screen.queryByRole("button")).toBeNull();
  });
});

describe("The Person card", () => {
  it("says who they are, and their dates", async () => {
    const card = await open(setup());
    expect(within(card).getByText("1483–1546")).toBeVisible();
    expect(card).toHaveTextContent("Wrote Table Talk, or his guests did.");
    expect(within(card).getByText("Table Talk").tagName).toBe("EM");
    // Someone can look them up; the card sends them nowhere.
    expect(within(card).queryByRole("link")).toBeNull();
    expect(within(card).queryByRole("img")).toBeNull();
    // jsdom puts a space after an `<em>`; a browser doesn't.
    expect(card).toHaveAccessibleDescription(
      /^Wrote Table Talk ?, or his guests did\.$/
    );
    expect(await axe(document.body)).toHaveNoViolations();
  });

  const withPicture = (picture: PersonPicture): ShownPersonNote => {
    if (!LUTHER.card) throw new Error("LUTHER has a card");
    return { ...LUTHER, card: { ...LUTHER.card, picture } };
  };

  it("shows a public-domain picture with its credit in plain words", async () => {
    const card = await open(
      setup(
        withPicture({
          src: "/people/martin-luther.webp",
          alt: "Luther in a black cap",
          credit: "Lucas Cranach the Elder, 1528",
          source: "https://commons.wikimedia.org/wiki/File:Luther.jpg",
          rights: "Public domain",
        })
      )
    );
    expect(
      within(card).getByRole("img", { name: "Luther in a black cap" })
    ).toHaveAttribute("src", "/people/martin-luther.webp");
    expect(
      within(card).getByText("Lucas Cranach the Elder, 1528")
    ).toBeVisible();
    expect(within(card).queryByRole("link")).toBeNull();
    expect(await axe(document.body)).toHaveNoViolations();
  });

  it("credits a Creative Commons photo as its licence asks: who, which licence, and that it's cropped", async () => {
    const card = await open(
      setup(
        withPicture({
          src: "/people/martin-luther.webp",
          alt: "Someone preaching",
          credit: "Photo: A. Photographer, 2010",
          source: "https://commons.wikimedia.org/wiki/File:Someone.jpg",
          rights: "CC BY-SA 4.0",
        })
      )
    );
    expect(
      within(card).getByRole("link", { name: "Photo: A. Photographer, 2010" })
    ).toHaveAttribute(
      "href",
      "https://commons.wikimedia.org/wiki/File:Someone.jpg"
    );
    expect(
      within(card).getByRole("link", { name: "CC BY-SA 4.0" })
    ).toHaveAttribute(
      "href",
      "https://creativecommons.org/licenses/by-sa/4.0/"
    );
    expect(card).toHaveTextContent(copy.personCard.cropped);
    // The card opens on itself, not on a credit.
    expect(card).toHaveFocus();
    expect(await axe(document.body)).toHaveNoViolations();
  });

  it("leaves the dates out when they aren't known", async () => {
    const { card } = LUTHER;
    if (!card) throw new Error("LUTHER has a card");
    const shown = await open(
      setup({ ...LUTHER, card: { ...card, years: null } })
    );
    expect(shown).toHaveTextContent(/^Martin LutherWrote Table Talk/);
    expect(await axe(document.body)).toHaveNoViolations();
  });

  it("opens from the keyboard and closes on Escape, handing focus back to its note", async () => {
    const user = setup();
    await user.tab();
    expect(note()).toHaveFocus();
    await user.keyboard("{Enter}");
    const card = await screen.findByRole("dialog");
    expect(card).toContainElement(document.activeElement as HTMLElement);
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(note()).toHaveFocus();
  });

  it("closes from its close button", async () => {
    const user = setup();
    const card = await open(user);
    await user.click(
      within(card).getByRole("button", { name: copy.personCard.close })
    );
    await waitFor(() => expect(note()).toHaveFocus());
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
