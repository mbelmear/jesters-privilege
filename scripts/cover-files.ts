// The Book cards' covers as files (src/lib/book-covers.ts): a Jester's own are
// read from COVER_OVERRIDES, and each cover a build uses is made into one WebP
// in public/covers/ (gitignored), which the page asks for as it is. Every
// build starts that folder afresh.
import { mkdir, readdir, readFile, rm } from "node:fs/promises";
import { join } from "node:path";
import sharp from "sharp";
import { COVER_OVERRIDES, type CoverFiles } from "@/lib/book-covers";

const COVERS = "covers";

// Three times the width a card shows its cover at (7rem), for the sharpest
// phones, and no taller than a card can use.
const MAX = { width: 336, height: 600 };

// Narrower than this is a blank or a scrap, not a cover.
const MIN_WIDTH = 50;

export async function coverFiles({
  overrides = COVER_OVERRIDES,
  publicDir = "public",
}: { overrides?: string; publicDir?: string } = {}): Promise<CoverFiles> {
  const out = join(publicDir, COVERS);
  await rm(out, { recursive: true, force: true });
  await mkdir(out, { recursive: true });
  return {
    overrides: () => readdir(overrides),
    readOverride: (file) => readFile(join(overrides, file)),
    async save(name, image) {
      try {
        const { width } = await sharp(image).metadata();
        if (width < MIN_WIDTH) return null;
      } catch {
        return null;
      }
      const made = await sharp(image)
        .rotate()
        .resize({ ...MAX, fit: "inside", withoutEnlargement: true })
        .webp({ quality: 80 })
        .toBuffer({ resolveWithObject: true })
        .catch(() => null);
      if (made === null) return null;
      await sharp(made.data).toFile(join(out, `${name}.webp`));
      const { width, height } = made.info;
      return { src: `/${COVERS}/${name}.webp`, width, height };
    },
  };
}
