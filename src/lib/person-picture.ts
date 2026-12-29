import { field, first, type CommonsFile } from "./commons";
import type { Rect, Size } from "./images";
import { isCcLicence, PICTURE, type PersonPicture } from "./people";

// What scripts/add-person-picture.ts works out: whether a Commons file's rights
// let a Person card use it, where to cut it, and its entry for
// src/content/people.ts.

// The file page's wikitext, from the API (prop=revisions, rvprop=content,
// rvslots=main, formatversion=2).
export function parsePageText(response: unknown): string {
  const page = first(field(field(response, "query"), "pages"));
  const revision = first(field(page, "revisions"));
  const text = field(field(field(revision, "slots"), "main"), "content");
  if (typeof text !== "string") {
    throw new Error("Commons answered without the file page's text");
  }
  return text;
}

// The files a file page says its own was cut from, as titles. "Image extracted"
// is the other way round, a crop made from this one, so it isn't read.
export function originalsNamed(pageText: string): string[] {
  const named = [
    ...pageText.matchAll(
      /\{\{\s*(?:extracted from|cropped|derived from)\s*\|\s*(?:1\s*=\s*)?([^|}]+)/gi
    ),
    ...pageText.matchAll(/\|\s*source\s*=[^\n]*?\[\[:?(File:[^|\]]+)/gi),
  ].map(([, name = ""]) => {
    const title = name
      .replace(/^File:/i, "")
      .replace(/_/g, " ")
      .trim();
    return `File:${title}`;
  });
  return [...new Set(named)];
}

// Throws when a file is under another licence than one it was cut from: whoever
// cropped it can't loosen the terms its maker set, whatever its page says.
export function sameTerms(
  file: CommonsFile,
  originals: readonly CommonsFile[]
): void {
  for (const original of originals) {
    if (original.license !== file.license) {
      throw new Error(
        `${file.fileTitle} says "${file.license}", but it was cut from ${original.fileTitle}, which says "${original.license}". A crop can't change its original's licence, so use the original.`
      );
    }
  }
}

// The file's licence as a Person card's `rights`, or throws when the card has
// no way to credit it.
export function pictureRights({
  fileTitle,
  license,
}: CommonsFile): PersonPicture["rights"] {
  if (/^public domain$/i.test(license)) return "Public domain";
  if (/^cc0$/i.test(license)) return "CC0";
  if (/^copyrighted free use$/i.test(license)) return "Free use";
  if (isCcLicence(license)) return license;
  throw new Error(
    `${fileTitle} is under "${license}", which a Person card can't credit; src/lib/people.ts lists what it can (CC_LICENCES)`
  );
}

// Where the head and shoulders are: the centre of the crop and its height, as
// fractions of the file.
export type Head = { x: number; y: number; height: number };

// A crop from the --head argument, "x,y,height".
export function parseHead(arg: string): Head {
  const parts = arg
    .split(",")
    .map((part) => (part === "" ? NaN : Number(part)));
  const [x = NaN, y = NaN, height = NaN] = parts;
  const fraction = (value: number) => value >= 0 && value <= 1;
  if (parts.length !== 3 || ![x, y, height].every(fraction) || height === 0) {
    throw new Error(
      `--head is x,y,height as fractions of the file, the centre of the head and shoulders and how tall they are, such as 0.5,0.35,0.6, not "${arg}"`
    );
  }
  return { x, y, height };
}

// The crop in whole pixels, in PICTURE's shape, inside the file.
export function headCrop(file: Size, head: Head): Rect {
  const shape = PICTURE.width / PICTURE.height;
  const height = Math.round(file.height * head.height);
  const width = Math.round(height * shape);
  if (width > file.width) {
    const most = Math.floor((file.width / shape / file.height) * 100) / 100;
    throw new Error(
      `a ${file.width}×${file.height} file is too narrow for that height; use at most ${most}`
    );
  }
  const inside = (centre: number, length: number, cut: number) =>
    Math.min(length - cut, Math.max(0, Math.round(length * centre - cut / 2)));
  return {
    left: inside(head.x, file.width, width),
    top: inside(head.y, file.height, height),
    width,
    height,
  };
}

/**
 * The `picture` of a person in src/content/people.ts. The alt text is left
 * empty, which content validation refuses, for a person to write. So is the
 * credit when Commons names nobody.
 */
export function personPictureEntry(slug: string, file: CommonsFile): string {
  const rights = pictureRights(file);
  // A photo's time of day says nothing on a card; a painting's date is words.
  const date = file.date?.replace(/^(\d{4})-\d\d-\d\d.*$/, "$1");
  const made = [file.artist, date].filter(Boolean).join(", ");
  const credit =
    file.artist === undefined
      ? ""
      : isCcLicence(rights)
        ? `Photo: ${made}`
        : made;
  return [
    `    picture: {`,
    `      src: ${JSON.stringify(`/people/${slug}.webp`)},`,
    `      alt: "",`,
    `      credit: ${JSON.stringify(credit)},`,
    `      source: ${JSON.stringify(file.pageUrl)},`,
    `      rights: ${JSON.stringify(rights)},`,
    `    },`,
  ].join("\n");
}
