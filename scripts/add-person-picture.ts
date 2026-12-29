// Adds someone's picture to their Person card from Wikimedia Commons: refuses a
// file the card can't credit, or one whose page leads to a file under another
// licence, public domain aside, which it may have been cut from (#432 nearly
// shipped such a crop), saves the head and shoulders to
// public/people/<slug>.webp at the card's one size, and prints the `picture`
// for src/content/people.ts.
//
// Run it first without --head: it checks the rights and writes a copy ruled in
// tenths, to read the crop off. Then again with it.
// Usage: npm run add-person-picture -- "<File:… or its Commons page address>" <slug> [--head x,y,height]
import { access, mkdir } from "node:fs/promises";
import sharp from "sharp";
import {
  assertSlug,
  commonsTitle,
  parseCommonsPages,
  type CommonsFile,
  type CommonsPage,
} from "@/lib/commons";
import { PICTURE } from "@/lib/people";
import {
  filesNamed,
  headCrop,
  parseHead,
  personPictureEntry,
  pictureRights,
  sameTerms,
} from "@/lib/person-picture";
import { askCommons, fetchBytes, writeGrid } from "./commons-files";

const USAGE =
  'Usage: npm run add-person-picture -- "<File:… or its Commons page address>" <slug> [--head x,y,height]';
// Big enough that a small head in a wide photo still fills the card.
const DOWNLOAD_SIDE = 3000;
// Twice the width the card shows it at: softer than this on most phones.
const SHARP_WIDTH = 224;
// More than nearly any page leads to; the rest are listed as not checked.
const MOST_NAMED = 50;

async function main() {
  const [input, slug, flag, headArg] = process.argv.slice(2);
  if (
    !input ||
    slug === undefined ||
    (flag !== undefined && (flag !== "--head" || headArg === undefined))
  ) {
    throw new Error(USAGE);
  }
  assertSlug(slug);
  const head = headArg === undefined ? undefined : parseHead(headArg);
  const out = `public/people/${slug}.webp`;
  if (head && (await exists(out))) {
    throw new Error(`${out} already exists; delete it to make it again`);
  }

  const title = commonsTitle(input);
  const { pages, unread } = await readPages([title]);
  const [page] = pages;
  if (page === undefined) throw new Error(unread[0]?.reason);
  const { file } = page;
  const rights = pictureRights(file);
  const others = await named(page);
  sameTerms(file, others.files);

  // Upright, and on a plain ground where the file has none.
  const { data, info } = await sharp(await fetchBytes(file.downloadUrl))
    .rotate()
    .flatten({ background: "#e8e6e1" })
    .toBuffer({ resolveWithObject: true });
  const about = [
    `${file.fileTitle}: ${rights}, from ${file.pageUrl}`,
    others.files.length > 0
      ? `Checked against the other files its page leads to: ${others.files.map((one) => one.fileTitle).join(", ")}.`
      : "Checked against no other file.",
    "If it looks cropped, or its page says so, and what it was cut from isn't here, find it and compare.",
    ...(others.crops.length > 0
      ? [
          `Its page says these were cut from it, so they weren't checked: ${others.crops.join(", ")}.`,
        ]
      : []),
    ...(others.unread.length > 0
      ? [`NOT CHECKED, so look at them yourself: ${others.unread.join("; ")}.`]
      : []),
  ];
  if (!head) {
    const grid = await writeGrid("add-person-picture", slug, data);
    console.log(
      [
        ...about,
        "",
        `Open ${grid}, ruled in tenths, and run this again with --head x,y,height:`,
        "the centre of the head and shoulders, and how tall they are, as fractions.",
      ].join("\n")
    );
    return;
  }

  const crop = headCrop(info, head);
  await mkdir("public/people", { recursive: true });
  await sharp(data)
    .extract(crop)
    .resize(PICTURE.width, PICTURE.height)
    .webp({ quality: 82 })
    .toFile(out);
  console.log(
    [
      ...about,
      `Saved ${out}`,
      ...(crop.width < SHARP_WIDTH
        ? [
            `Only ${crop.width} pixels of the file are in it, so it will look soft; look for a larger one.`,
          ]
        : []),
      "",
      "Add this to the person in src/content/people.ts:",
      "",
      personPictureEntry(slug, file),
      "",
      "Then:",
      `  - open ${out} and the Commons page: is it them, and well cropped?`,
      "  - read the page for a condition, or a credit it asks for",
      "  - alt: who it shows, and how; the build fails until it's there",
      "  - credit: check the name and date, and say what a bust or window is",
    ].join("\n")
  );
}

// The files of these titles, each with its page's text and files, following a
// renamed file to its new name. Ten at a time, as fifty long names make an
// address Commons refuses.
async function readPages(titles: readonly string[]): Promise<Read> {
  const read: Read = { pages: [], unread: [] };
  for (let at = 0; at < titles.length; at += 10) {
    const { pages, unread } = parseCommonsPages(
      await askCommons({
        titles: titles.slice(at, at + 10).join("|"),
        redirects: "1",
        prop: "imageinfo|revisions|links|images",
        iiprop: "url|size|extmetadata",
        iiurlwidth: String(DOWNLOAD_SIDE),
        iiurlheight: String(DOWNLOAD_SIDE),
        iiextmetadatafilter:
          "LicenseShortName|Artist|DateTimeOriginal|ObjectName",
        rvprop: "content",
        rvslots: "main",
        plnamespace: "6",
        pllimit: "500",
        imlimit: "500",
      })
    );
    read.pages.push(...pages);
    read.unread.push(...unread);
  }
  return read;
}
type Read = ReturnType<typeof parseCommonsPages>;

// Every other file its page names, and what their pages name in turn, up to
// MOST_NAMED, with the crops its own page says were made from it. `unread` says
// each it couldn't read, or didn't get to, and why.
async function named(page: CommonsPage): Promise<{
  files: CommonsFile[];
  crops: string[];
  unread: string[];
}> {
  const { files: written, crops, unlinked } = filesNamed(page);
  const seen = new Set([page.file.fileTitle]);
  const files: CommonsFile[] = [];
  const unread = unlinked.map(asUnlinked);
  let next = written;
  while (next.length > 0) {
    const fresh = [...new Set(next)].filter((title) => !seen.has(title));
    fresh.forEach((title) => seen.add(title));
    const asked = fresh.slice(0, MOST_NAMED - files.length);
    unread.push(
      ...fresh
        .slice(asked.length)
        .map((title) => `${title} (too many to check)`)
    );
    if (asked.length === 0) break;
    const read = await readPages(asked);
    unread.push(
      ...read.unread.map(({ title, reason }) => `${title} (${reason})`)
    );
    const others = read.pages.filter(
      ({ file }) => file.fileTitle !== page.file.fileTitle
    );
    others.forEach(({ file }) => seen.add(file.fileTitle));
    files.push(...others.map(({ file }) => file));
    const theirs = others.map(filesNamed);
    unread.push(...theirs.flatMap((one) => one.unlinked.map(asUnlinked)));
    next = theirs.flatMap((one) => one.files);
  }
  return { files, crops, unread };
}

const asUnlinked = (name: string) =>
  `"${name}" (from a page's words, so it may be one above)`;

const exists = (file: string) =>
  access(file).then(
    () => true,
    () => false
  );

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
