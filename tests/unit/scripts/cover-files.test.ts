/**
 * @jest-environment node
 */
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { coverFiles } from "../../../scripts/cover-files";

const png = (width: number, height: number) =>
  sharp({
    create: { width, height, channels: 3, background: "maroon" },
  })
    .png()
    .toBuffer();

describe("coverFiles", () => {
  let dir: string;
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "covers-"));
    mkdirSync(join(dir, "public/covers"), { recursive: true });
    mkdirSync(join(dir, "ours"));
    writeFileSync(join(dir, "public/covers/gone.webp"), "last build's");
  });
  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });
  const files = () =>
    coverFiles({
      overrides: join(dir, "ours"),
      publicDir: join(dir, "public"),
    });

  it("saves a cover as a WebP the site serves, no larger than a card needs", async () => {
    const { save } = await files();
    expect(await save("a-book", await png(1000, 1500))).toEqual({
      src: "/covers/a-book.webp",
      width: 336,
      height: 504,
    });
    const made = readFileSync(join(dir, "public/covers/a-book.webp"));
    expect(await sharp(made).metadata()).toMatchObject({
      format: "webp",
      width: 336,
      height: 504,
    });
  });

  it("leaves a small cover its size", async () => {
    const { save } = await files();
    expect(await save("small", await png(128, 198))).toMatchObject({
      width: 128,
      height: 198,
    });
  });

  it("saves nothing that isn't an image, or is a blank dot", async () => {
    const { save } = await files();
    expect(await save("words", Buffer.from("<html>"))).toBeNull();
    expect(await save("dot", await png(1, 1))).toBeNull();
    expect(existsSync(join(dir, "public/covers/words.webp"))).toBe(false);
  });

  it("starts afresh, and reads a Jester's own covers", async () => {
    writeFileSync(join(dir, "ours/a-book.jpg"), "ours");
    const { overrides, readOverride } = await files();
    expect(existsSync(join(dir, "public/covers/gone.webp"))).toBe(false);
    expect(await overrides()).toEqual(["a-book.jpg"]);
    expect(Buffer.from(await readOverride("a-book.jpg")).toString()).toBe(
      "ours"
    );
  });
});
