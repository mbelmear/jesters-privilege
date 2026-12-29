import type { CommonsFile, CommonsPage } from "./commons";
import type { Rect, Size } from "./images";
import { isCcLicence, PICTURE, type PersonPicture } from "./people";

// What scripts/add-person-picture.ts works out: whether a Commons file's rights
// let a Person card use it, where to cut it, and its entry for
// src/content/people.ts.

// Templates that name a crop made from this file, with their other names on
// Commons (read 2026-12-29). The first letter's case doesn't matter there, but
// the rest does: "Extracted Image" means the other way round.
const CROPS_OF_THIS =
  /\{\{\s*(?:[Ii]mage extracted|[Ii]mageExtracted|[Ee]xtracted|[Ee]xtracted image|[Cc]ropped version|[Ee]xtracted file|[Ii]E|[Ee]xtracted images|[Ee]xtracted to)\s*\|[^{}]*\}\}/g;

// The usual addresses of a file on Commons: its page, by either prefix or
// through index.php, and the file itself or a smaller copy of it.
const ADDRESSES = [
  /commons\.(?:m\.)?wikimedia\.org\/wiki\/(?:File|Image):([^\s\]|<>"#?]+)/g,
  /commons\.(?:m\.)?wikimedia\.org\/w\/index\.php\?title=(?:File|Image):([^\s\]|<>"#&]+)/g,
  /upload\.wikimedia\.org\/wikipedia\/commons\/(?:thumb\/)?\w\/\w\w\/([^\s\]|<>"#?/]+)/g,
];

// A name with a picture's, a video's or a document's ending, in plain words.
const A_FILE =
  /[^[\]{}|=<>"/:;]+\.(?:jpe?g|png|gif|tiff?|webp|webm|og[gv]|mp4|mpe?g|pdf|djvu|xcf|svg)\b/gi;

// The files a page itself writes the names of, which its own may have been cut
// from. Commons lists what each page links and shows, and an address is read
// here; a listed name not written there came from a template: an icon, or a
// museum's photo. `crops` are those the page says were cut from it, and
// `unlinked` what else on the page looks like a file's name.
export function filesNamed({
  file,
  text,
  linked,
}: Pick<CommonsPage, "text" | "linked"> & {
  file: Pick<CommonsFile, "fileTitle">;
}): { files: string[]; crops: string[]; unlinked: string[] } {
  const addresses = ADDRESSES.flatMap((address) => [
    ...text.matchAll(address),
  ]).map(([, name = ""]) => `File:${plain(upToEnding(name))}`);
  const all = plain(text);
  const uncropped = text.replace(CROPS_OF_THIS, "");
  const others = plain(uncropped);
  const written = linked.filter((title) => all.includes(nameOf(title)));
  const isCrop = (title: string) => !others.includes(nameOf(title));
  const files = [...written.filter((title) => !isCrop(title)), ...addresses];
  const unread = ADDRESSES.reduce(
    (left, address) =>
      left.replace(new RegExp(`${address.source}[^\\s\\]|<]*`, "g"), ""),
    uncropped
  );
  const rest = [...files, file.fileTitle].reduce(
    withoutName,
    plain(`|${unread}`.replace(/\n/g, "|"))
  );
  const unlinked = [...rest.matchAll(A_FILE)].map(([name]) => name.trim());
  return {
    files: [...new Set(files)].filter((title) => title !== file.fileTitle),
    crops: written.filter(isCrop),
    unlinked: [...new Set(unlinked)],
  };
}

// A page's text without a file's name where it stands alone, as in a link or a
// template. In a sentence it stays: "from Charlie Kirk.jpg" may not be
// Kirk.jpg.
function withoutName(text: string, title: string): string {
  const [first = "", ...rest] = plain(title).replace(/^File:/, "");
  const name = [first.toLowerCase(), first.toUpperCase()]
    .map((letter) =>
      (letter + rest.join("")).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
    )
    .join("|");
  return text.replace(new RegExp(`([[|=:])\\s*(?:${name})`, "g"), "$1");
}

// An address's name up to its ending, without the bracket or full stop a
// sentence puts after it.
const upToEnding = (name: string) =>
  /^.*\.(?:jpe?g|png|gif|tiff?|webp|webm|og[gv]|mp4|mpe?g|pdf|djvu|xcf|svg)/i.exec(
    name
  )?.[0] ?? name;

// A title without "File:" and its first letter, whose case a page may change.
const nameOf = (title: string) => plain(title).replace(/^File:./u, "");

// Text as Commons writes a title: no underscores, escapes or entities.
function plain(text: string): string {
  return text
    .replace(/(?:%[0-9a-f]{2})+/gi, (escaped) => {
      try {
        return decodeURIComponent(escaped);
      } catch {
        return escaped;
      }
    })
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/[_\s]+/g, " ")
    .normalize("NFC");
}

// Throws when a file's page leads to one under another licence, which it may
// have been cut from: whoever cropped it can't loosen the terms its maker set,
// whatever its page says. One in the public domain sets none.
export function sameTerms(
  file: CommonsFile,
  others: readonly CommonsFile[]
): void {
  for (const other of others) {
    const free = /^(?:cc0|public domain)$/i.test(other.license);
    if (!free && other.license !== file.license) {
      throw new Error(
        `${file.fileTitle} says "${file.license}", but its page leads to ${other.fileTitle}, which says "${other.license}". A crop can't change its original's licence, so if it was cut from that, use that; if not, use another picture.`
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
    .map((part) => (/^[\d.]+$/.test(part) ? Number(part) : NaN));
  const [x = NaN, y = NaN, height = NaN] = parts;
  const fraction = (value: number) => value >= 0 && value <= 1;
  if (parts.length !== 3 || ![x, y, height].every(fraction) || height === 0) {
    throw new Error(
      `--head is x,y,height as fractions of the file, the centre of the head and shoulders and how tall they are, such as 0.5,0.35,0.6, not "${arg}"`
    );
  }
  return { x, y, height };
}

// A quarter of the width saved: less than this is a blur, or a slip.
const SMALLEST_CROP = PICTURE.width / 4;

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
  if (width < SMALLEST_CROP) {
    throw new Error(
      `--head keeps only ${width} pixels across, too few for a picture saved at ${PICTURE.width}`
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
