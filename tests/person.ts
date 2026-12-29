import type { Person } from "@/lib/people";

// Someone made up for a test, with a Person card.
export const madeUpPerson = (
  name: string,
  aliases: string[] = [],
  meansSomeoneElse?: Person["meansSomeoneElse"]
): Person => ({
  name,
  aliases,
  years: null,
  about: { text: [`About ${name}.`], draft: true },
  link: { href: "https://example.com/more", site: "Example" },
  sources: [{ url: "https://example.com/more", supports: "all of it" }],
  ...(meansSomeoneElse && { meansSomeoneElse }),
});
