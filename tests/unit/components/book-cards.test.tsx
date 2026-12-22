import { render, screen, within } from "@testing-library/react";
import { axe } from "jest-axe";
import { BookCards } from "@/components/book-cards";
import { content } from "@/content";
import type { ShownBook } from "@/lib/book-covers";

const summa: ShownBook = {
  title: "Summa Theologiae",
  author: "Thomas Aquinas",
  url: "https://www.newadvent.org/summa/3168.htm?ref=dan&tag=none",
  cover: {
    src: "/covers/summa.webp",
    width: 336,
    height: 504,
    fromOpenLibrary: true,
  },
};
const orthodoxy: ShownBook = {
  title: "Orthodoxy",
  author: null,
  url: "https://www.gutenberg.org/ebooks/130",
  cover: null,
};
const copy = content.episodePage;
const { noCover, openLibrary } = copy.bookCards;

const show = (books: readonly ShownBook[]) =>
  render(<BookCards books={books} copy={copy} />);

describe("BookCards", () => {
  it("shows a book's cover, title and author", () => {
    show([summa]);
    const card = screen.getByRole("listitem");
    const cover = within(card).getByRole("img", {
      name: "Cover of Summa Theologiae",
    });
    // As the build saved it, on the site's own address.
    expect(cover).toHaveAttribute("src", "/covers/summa.webp");
    expect(cover).not.toHaveAttribute("srcset");
    expect(cover).toHaveAttribute("loading", "lazy");
    expect(card).toHaveTextContent("Thomas Aquinas");
    expect(card).not.toHaveTextContent(noCover.text);
  });

  it("opens the Jesters' link, unchanged, in a new tab", () => {
    show([summa]);
    const link = screen.getByRole("link", { name: "Summa Theologiae" });
    expect(link).toHaveAttribute("href", summa.url);
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
  });

  it("shows a designed card for a book without a cover", () => {
    show([orthodoxy]);
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
    expect(screen.getByRole("listitem")).toHaveTextContent(noCover.text);
    expect(screen.getByRole("link", { name: "Orthodoxy" })).toHaveAttribute(
      "href",
      orthodoxy.url
    );
  });

  it("credits Open Library only where a cover came from it", () => {
    const { rerender } = show([summa, orthodoxy]);
    expect(
      screen.getByRole("link", { name: openLibrary.label.text })
    ).toHaveAttribute("href", "https://openlibrary.org");
    const ours = {
      ...summa,
      cover: summa.cover && { ...summa.cover, fromOpenLibrary: false },
    };
    rerender(<BookCards books={[ours, orthodoxy]} copy={copy} />);
    expect(
      screen.queryByRole("link", { name: openLibrary.label.text })
    ).not.toBeInTheDocument();
  });

  it("says AI wrote them", () => {
    show([summa]);
    expect(screen.getByText(copy.aiNote.text)).toBeInTheDocument();
  });

  it("has no accessibility violations", async () => {
    const { container } = show([summa, orthodoxy]);
    expect(await axe(container)).toHaveNoViolations();
  });
});
