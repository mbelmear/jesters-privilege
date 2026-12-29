import { joined } from "@/lib/joined";

describe("joined", () => {
  it.each([
    [[], ""],
    [["Recap"], "Recap"],
    [["Recap", "Chapters"], "Recap or Chapters"],
    [["Recap", "Show notes", "Chapters"], "Recap, Show notes or Chapters"],
  ])("reads %j as %j", (words, text) => {
    expect(joined(words, "or")).toBe(text);
  });
});
