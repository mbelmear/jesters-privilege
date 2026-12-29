// Adds someone's picture to their Person card from Wikimedia Commons: refuses a
// file the card can't credit, or one cut from an original under another licence
// (#432 nearly shipped one), saves the head and shoulders to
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
  parseCommonsFile,
  type CommonsFile,
} from "@/lib/commons";
import { PICTURE } from "@/lib/people";
import {
  headCrop,
  originalsNamed,
  parseHead,
  parsePageText,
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
  const file = await commonsFile(title);
  const rights = pictureRights(file);
  const originals = await originalsOf(title);
  sameTerms(file, originals);

  // Upright, and on a plain ground where the file has none.
  const { data, info } = await sharp(await fetchBytes(file.downloadUrl))
    .rotate()
    .flatten({ background: "#e8e6e1" })
    .toBuffer({ resolveWithObject: true });
  const about = [
    `${file.fileTitle}: ${rights}, from ${file.pageUrl}`,
    originals.length > 0
      ? `Cut from ${originals.map((one) => one.fileTitle).join(", ")}, under the same terms.`
      : "Its page names no original it was cut from.",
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

async function commonsFile(title: string): Promise<CommonsFile> {
  return parseCommonsFile(
    await askCommons({
      titles: title,
      prop: "imageinfo",
      iiprop: "url|size|extmetadata",
      iiurlwidth: String(DOWNLOAD_SIDE),
      iiurlheight: String(DOWNLOAD_SIDE),
      iiextmetadatafilter:
        "LicenseShortName|Artist|DateTimeOriginal|ObjectName",
    })
  );
}

// Every file this one was cut from, and what those were cut from in turn.
async function originalsOf(title: string): Promise<CommonsFile[]> {
  const seen = new Set([title]);
  const originals: CommonsFile[] = [];
  const queue = [title];
  for (let next = queue.shift(); next !== undefined; next = queue.shift()) {
    const text = parsePageText(
      await askCommons({
        titles: next,
        prop: "revisions",
        rvprop: "content",
        rvslots: "main",
      })
    );
    for (const original of originalsNamed(text)) {
      if (seen.has(original)) continue;
      seen.add(original);
      originals.push(await commonsFile(original));
      queue.push(original);
    }
  }
  return originals;
}

const exists = (file: string) =>
  access(file).then(
    () => true,
    () => false
  );

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
