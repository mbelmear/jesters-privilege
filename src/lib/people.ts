// The people behind the Person cards (GLOSSARY.md), curated in
// src/content/people.ts: who a person Margin note names. The lookup starts only
// from a note, never from the Transcript's words, where "Calvin" may be
// anyone, and a name it can't be sure of finds no one, so its note stays plain.
import type { Draftable, Paragraph } from "./content";
import { words } from "./margin-notes";

// What a Person card shows.
export type PersonCard = {
  // In full, which the note shows too: "Martin Luther".
  readonly name: string;
  // As they read beside the name: "1483–1546", "born 1970"; null when unknown.
  readonly years: string | null;
  // Who they are and what they're known for, titles in italics.
  readonly about: { readonly text: Paragraph } & Draftable;
  // Where to learn more, and the site's name.
  readonly link: { readonly href: string; readonly site: string };
};

export type Person = PersonCard & {
  // The other names a note may use for them: "Luther". A note's name must
  // match one, or the full name, whole.
  readonly aliases: readonly string[];
  // The Episodes, by feed GUID, where one of their names is someone else's.
  readonly meansSomeoneElse?: readonly {
    readonly name: string;
    readonly episode: string;
  }[];
  // Where the card's facts come from, and which facts each gives.
  readonly sources: readonly [Source, ...Source[]];
};

type Source = { readonly url: string; readonly supports: string };

// Whoever a note's name means in an Episode, or null with why there's no one.
// Where the file says the Episode uses the name for someone else, it finds no
// one and there's no problem to report: that is a choice, and it doesn't say
// who else is meant, so it doesn't settle a name two people share either.
export function personNamed(
  people: readonly Person[],
  name: string,
  episode: string
):
  { person: Person; problem: null } | { person: null; problem: string | null } {
  const key = nameKey(name);
  const fitting = people.filter((person) => keysOf(person).has(key));
  const isSomeoneElse = fitting.some(({ meansSomeoneElse = [] }) =>
    meansSomeoneElse.some(
      (other) => other.episode === episode && nameKey(other.name) === key
    )
  );
  if (isSomeoneElse) return { person: null, problem: null };
  const [person, another] = fitting;
  if (person === undefined) {
    return { person: null, problem: "no entry in src/content/people.ts" };
  }
  if (another !== undefined) {
    return {
      person: null,
      problem: `it fits both ${person.name} and ${another.name}`,
    };
  }
  return { person, problem: null };
}

// Each name that fits more than one person, whose notes stay plain.
export function sharedNames(
  people: readonly Person[]
): { name: string; people: string[] }[] {
  const holders = new Map<string, string[]>();
  for (const person of people) {
    for (const key of keysOf(person)) {
      holders.set(key, [...(holders.get(key) ?? []), person.name]);
    }
  }
  return [...holders]
    .filter(([, names]) => names.length > 1)
    .map(([name, names]) => ({ name, people: names }));
}

// The card alone, without what only the build reads.
export const cardOf = ({ name, years, about, link }: Person): PersonCard => ({
  name,
  years,
  about,
  link,
});

const keysOf = ({ name, aliases }: Person) =>
  new Set([name, ...aliases].map(nameKey));

// A name however it's cased, punctuated or possessive: "Luther's" is Luther.
const nameKey = (name: string) =>
  words(name)
    .map((word) => word.replace(/'s$/, ""))
    .join(" ");
