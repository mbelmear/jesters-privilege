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
  // Left out when nobody has one that's free to use.
  readonly picture?: PersonPicture;
};

// A picture of someone, or an artist's idea of them, cropped to the head and
// shoulders: a WebP of PICTURE's size in public/people/, made from a file on
// Wikimedia Commons.
export type PersonPicture = {
  readonly src: string;
  readonly alt: string;
  // Who made it and when, or what it is: "Photo: Micah Chiang, 2010", "Lucas
  // Cranach the Elder, 1528".
  readonly credit: string;
  // Its Commons page, which records its rights.
  readonly source: string;
  readonly rights: "Public domain" | "CC0" | "Free use" | CcLicence;
};

// Every picture's size: three times the width the card shows it at (7rem), for
// the sharpest phones.
export const PICTURE = { width: 336, height: 420 } as const;

// The Creative Commons licences a picture may have. Each asks for its
// photographer's name, a link to the photo and the licence, and word that it
// was changed, which the card gives.
export const CC_LICENCES = {
  "CC BY 2.0": "https://creativecommons.org/licenses/by/2.0/",
  "CC BY 4.0": "https://creativecommons.org/licenses/by/4.0/",
  "CC BY-SA 2.0": "https://creativecommons.org/licenses/by-sa/2.0/",
  "CC BY-SA 3.0": "https://creativecommons.org/licenses/by-sa/3.0/",
  "CC BY-SA 4.0": "https://creativecommons.org/licenses/by-sa/4.0/",
} as const;
type CcLicence = keyof typeof CC_LICENCES;

// Whether rights, as a picture or a Commons page gives them, are one of those
// licences.
export const isCcLicence = (rights: string): rights is CcLicence =>
  Object.hasOwn(CC_LICENCES, rights);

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
export const cardOf = ({
  name,
  years,
  about,
  picture,
}: Person): PersonCard => ({
  name,
  years,
  about,
  ...(picture && { picture }),
});

const keysOf = ({ name, aliases }: Person) =>
  new Set([name, ...aliases].map(nameKey));

// A name however it's cased, punctuated or possessive: "Luther's" is Luther.
const nameKey = (name: string) =>
  words(name)
    .map((word) => word.replace(/'s$/, ""))
    .join(" ");
