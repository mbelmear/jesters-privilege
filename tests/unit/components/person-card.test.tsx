import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { axe } from "jest-axe";
import { content } from "@/content";
import { MarginNoteView } from "@/components/margin-note-view";
import type { ShownPersonNote } from "@/lib/margin-notes";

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
    link: { href: "https://example.com/luther", site: "Example" },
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
  it("says who they are, their dates and where to learn more", async () => {
    const card = await open(setup());
    expect(within(card).getByText("1483–1546")).toBeVisible();
    expect(card).toHaveTextContent("Wrote Table Talk, or his guests did.");
    expect(within(card).getByText("Table Talk").tagName).toBe("EM");
    expect(
      within(card).getByRole("link", {
        name: `${copy.personCard.more.text} Example`,
      })
    ).toHaveAttribute("href", "https://example.com/luther");
    // jsdom puts a space after an `<em>`; a browser doesn't.
    expect(card).toHaveAccessibleDescription(
      /^Wrote Table Talk ?, or his guests did\.$/
    );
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
